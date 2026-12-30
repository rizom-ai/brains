import { defineFormPackage, type formPluginConfigSchema } from "@brains/forms";
import { defineServicePlugin } from "@brains/sdk/services";
import {
  permissionToVisibilityScope,
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import {
  ANSWER_PATH,
  PaperstageAnswers,
  answerScreenSchema,
  type AnswerDeps,
  type AnswerSource,
  type Presenter,
} from "./answer";
import type { ServicePackageDefinition } from "@brains/sdk/services";
import {
  entityDeletedChannel,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { removePicturesOf, sweepUnusedDrawings } from "./drawings";
import {
  CLAIM_FORM,
  paperstageClaimEntity,
  paperstageClaimTarget,
  type PaperstageClaim,
} from "./claim";
import { PaperstageEditing } from "./edit";
import {
  PASTE_FORM,
  pastedPaperstageTarget,
  type PastedPaperstage,
} from "./paste";
import { PieceDrawing, drawRuntime } from "./draw";
import { PieceRedrawing, redrawRuntime } from "./redraw";
import { InkedPictures, inkedRuntime } from "./inked";
import {
  DrawAccess,
  clearingOldCookies,
  linkMail,
  type AccessRuntime,
  type ListChangeResult,
} from "./access";
import {
  newsletterSubscribersContract,
  notificationsSendContract,
} from "@brains/contracts";
import { newsletterConfirmedContract } from "@brains/contracts/newsletter-subscribers";
import { withinTime } from "@brains/utils/within-time";
import { ownOrigins } from "./origins";
import { insecurePage } from "./page";
import { busPaidCalls } from "./paid-calls";
import { OutlineWriting, outlineRuntime } from "./outline";
import { OutlineTidying, tidyRuntime } from "./tidy";
import { siteBuilderSlotsContract } from "@brains/site-composition";
import { barSlots } from "./bar-slots";
import { PaidWaitlist } from "./waitlist";
import { PaperstageUse } from "./use";
import { embedRoute, pastePageRoute, useTalkAt } from "./intake-pages";
import { runChores, type Chore } from "./maintenance";
import {
  applyClaim,
  applyClaims,
  editRuntime,
  galleryActions,
  removeExpired,
} from "./intake-claims";

/** How long a stopping brain waits for what no visitor waits for. */
const STOP_WAIT_MS = 10_000;

/**
 * The try-it page: a visitor pastes an outline and gets a pasted paperstage at
 * its own link. The paperstage type is the paperstage package's; this one writes it
 * and runs after it.
 */
export function createPaperstagePastePackage(): ServicePackageDefinition<
  typeof formPluginConfigSchema
> {
  return defineFormPackage<PastedPaperstage>({
    id: "paperstage-paste",
    label: "Paperstage",
    target: pastedPaperstageTarget,
    forms: [PASTE_FORM],
    // A pasted outline is long, and URL-encoding makes it longer.
    intake: { http: { maxBodyBytes: 262144 } },
    extend: (runtime) => {
      // The one bar, for the site's layout: site builds run in the worker,
      // which asks for slots as it renders.
      runtime.answer(
        siteBuilderSlotsContract,
        () => barSlots("paperstage-paste"),
        { everyProcess: true },
      );
      const use = new PaperstageUse({
        state: runtime.classRuntimeState,
        talkAt: useTalkAt(runtime),
      });
      const access = new DrawAccess(accessRuntime(runtime, use));
      const drawing = new PieceDrawing(drawRuntime(runtime), Date.now, access);
      const redrawing = new PieceRedrawing(
        redrawRuntime(runtime),
        Date.now,
        access,
      );
      const writing = new OutlineWriting(outlineRuntime(runtime), Date.now);
      const tidying = new OutlineTidying(tidyRuntime(runtime), Date.now);
      const inked = new InkedPictures(inkedRuntime(runtime));
      const editing = new PaperstageEditing(editRuntime(runtime, use), access);
      const waitlist = new PaidWaitlist({
        ...accessRuntime(runtime),
        logger: runtime.logger,
      });
      // Someone on it who followed the newsletter's link is not mailed another.
      runtime.answer(newsletterConfirmedContract, ({ request }) =>
        waitlist.confirmed(request.email),
      );
      // A deleted talk takes its pictures, drawn pieces and cover, whoever deleted it:
      // its expiry, its owner, or the brain's owner.
      runtime.listen(
        entityDeletedChannel,
        async ({ payload }): Promise<void> => {
          if (payload.entityType !== "paperstage" || !payload.entity) return;
          await removePicturesOf(runtime, payload.entity);
        },
        { mode: "observe" },
      );
      const chores: Chore[] = [
        {
          name: "removing expired talks",
          run: (signal) => removeExpired(runtime, signal),
        },
        // Drawn for no talk, or for one deleted before they went with it.
        {
          name: "removing unused drawings",
          run: (signal) => sweepUnusedDrawings(runtime, signal),
        },
        // Draws that failed after their visitor left are not counted.
        { name: "settling drawings", run: () => drawing.settleDraws() },
        // Additions to the newsletter that waited for one to be set up.
        { name: "adding to the newsletter", run: () => access.syncList() },
        {
          name: "adding the waitlist to the newsletter",
          run: () => waitlist.syncList(),
        },
        // Counting what happens begins once the page is served.
        { name: "starting to count use", run: () => use.start() },
      ];
      return {
        routes: [
          pastePageRoute(runtime, {
            drawing,
            writing,
            tidying,
            access,
            inked,
            redrawing,
            editing,
            waitlist,
          }),
          embedRoute(runtime, redrawing),
          drawing.startRoute(),
          redrawing.startRoute(),
          access.requestRoute(),
          access.codeRoute(),
          ...access.signInRoutes(),
          ...editing.routes(),
          writing.startRoute(),
          tidying.startRoute(),
          waitlist.joinRoute(),
          use.eventsRoute(),
        ].map(clearingOldCookies),
        // A talk made: counted once, and a count that fails is no failed make.
        stored: async (_form, id): Promise<void> => {
          await use.made(id).catch(() => undefined);
        },
        maintain: (signal) => runChores(chores, signal, runtime.logger),
        // A sign-up not over by then is made by the maintenance.
        shutdown: () => withinTime(STOP_WAIT_MS, () => waitlist.settled()),
      };
    },
  });
}

/** What drawing by email takes, from a service's runtime: its state, the
 * brain's own mail, and its newsletter, when one is set up. */
function accessRuntime(
  runtime: ServiceRuntime,
  use?: Pick<PaperstageUse, "count">,
): AccessRuntime {
  const origins = ownOrigins(runtime);
  return {
    signedIn: async (how): Promise<void> => {
      await use
        ?.count(how === "link" ? "signin-link" : "signin-code")
        .catch(() => undefined);
    },
    state: runtime.classRuntimeState,
    origins,
    insecurePage: (asked) =>
      insecurePage({
        themeCSS: runtime.themeCSS,
        asked,
        secure: origins.find((origin) => origin.startsWith("https:")),
      }),
    sendLink: async (
      email,
      link,
      purpose,
      code,
    ): Promise<"sent" | "unavailable"> => {
      const mail = linkMail(
        link,
        runtime.identity.getProfile().name,
        purpose,
        code,
      );
      const sent = await runtime.messaging.request(notificationsSendContract, {
        recipient: { type: "email", address: email },
        title: mail.title,
        body: mail.body,
        html: mail.html,
        sensitivity: "secret",
      });
      return sent.status === "answered" && sent.data.status === "sent"
        ? "sent"
        : "unavailable";
    },
    changeList: async (change): Promise<ListChangeResult> => {
      const changed = await runtime.messaging.request(
        newsletterSubscribersContract,
        change,
      );
      if (changed.status !== "answered") return "unavailable";
      return changed.data.status;
    },
  };
}

/** Claiming: a visitor leaves an email, and their paperstage no longer expires. */
export function createPaperstageClaimPackage(): ServicePackageDefinition<
  typeof formPluginConfigSchema
> {
  return defineFormPackage<PaperstageClaim>({
    id: "paperstage-claims",
    label: "Paperstage claims",
    entity: paperstageClaimEntity,
    target: paperstageClaimTarget,
    forms: [CLAIM_FORM],
    extend: (runtime) => ({
      stored: async (_form, id): Promise<void> => {
        await applyClaim(runtime, id);
      },
      maintain: (signal) =>
        runChores(
          [
            {
              name: "applying claims",
              run: (stop) => applyClaims(runtime, stop),
            },
          ],
          signal,
          runtime.logger,
        ),
      inbox: galleryActions(runtime),
    }),
  });
}

/** A record's title for a list of sources, from what its metadata says. */
function titleOf(entity: {
  id: string;
  metadata: Record<string, unknown>;
}): string {
  const title = entity.metadata["title"];
  return typeof title === "string" && title ? title : entity.id;
}

/** What answering takes, from a service's runtime. */
function answerDeps(runtime: ServiceRuntime): AnswerDeps {
  const scopeOf = (presenter: Presenter): ContentVisibility =>
    permissionToVisibilityScope(presenter.permissionLevel);
  return {
    state: runtime.classRuntimeState,
    paid: busPaidCalls(runtime.messaging),
    presenter: async (request): Promise<Presenter | undefined> => {
      const principal = await runtime.auth()?.resolveSession(request);
      return principal?.status === "active"
        ? {
            userId: principal.userId,
            permissionLevel: principal.permissionLevel,
          }
        : undefined;
    },
    paperstage: async (
      id,
      presenter,
    ): Promise<
      { content: string; visibility: string; status: string } | undefined
    > => {
      const entity = await runtime.entityReads.getEntity({
        entityType: "paperstage",
        id,
        visibilityScope: scopeOf(presenter),
      });
      if (!entity) return undefined;
      const status = entity.metadata["status"];
      return {
        content: entity.content,
        visibility: entity.visibility,
        status: typeof status === "string" ? status : "draft",
      };
    },
    search: async (query, scope, presenter): Promise<AnswerSource[]> => {
      const results = await runtime.entityReads.search({
        query,
        options: {
          limit: 6,
          excludeTypes: ["paperstage", "paperstage-claim", "image"],
          visibilityScope: scope === "public" ? "public" : scopeOf(presenter),
          ...(scope === "public" && { publishedOnly: true }),
        },
      });
      return results.map((result) => ({
        entityType: result.entity.entityType,
        id: result.entity.id,
        title: titleOf(result.entity),
        excerpt: result.excerpt,
      }));
    },
    write: async (prompt) =>
      (await runtime.ai.generateObject(prompt, answerScreenSchema)).object,
  };
}

/**
 * Answering on stage: one route where a signed-in presenter asks during a
 * showing and gets one detail screen back, written from the brain's notes
 * and stored nowhere.
 */
export function createPaperstageAnswerPackage(): ServicePackageDefinition<
  typeof answerConfigSchema
> {
  const service = defineServicePlugin({
    id: "paperstage-answer",
    config: answerConfigSchema,
    setup: (context): { answers: PaperstageAnswers } => ({
      answers: new PaperstageAnswers(answerDeps(serviceRuntime(context))),
    }),
  });
  return withWebRoutes<
    typeof answerConfigSchema,
    { answers: PaperstageAnswers }
  >(service, ({ state }) =>
    (["GET", "POST"] as const).map((method) => ({
      path: ANSWER_PATH,
      method,
      // Signed in is checked per request, so the page can ask whether it may.
      public: true,
      preview: true,
      handler: (request: Request): Promise<Response> =>
        state.answers.handle(request),
    })),
  );
}

const answerConfigSchema: z.ZodObject<
  Record<string, never>,
  z.core.$strict
> = z.strictObject({});
