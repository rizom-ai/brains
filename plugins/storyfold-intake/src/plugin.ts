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
  StoryfoldAnswers,
  answerScreenSchema,
  type AnswerDeps,
  type AnswerSource,
  type Presenter,
} from "./answer";
import type { ServicePackageDefinition } from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  CLAIM_FORM,
  claimedStoryfoldId,
  storyfoldClaimEntity,
  storyfoldClaimSchema,
  storyfoldClaimTarget,
  type StoryfoldClaim,
} from "./claim";
import {
  PAGE_HEADERS,
  SCRIPT_RESPONSE,
  THEME_RESPONSE,
  missingPage,
  pastedPage,
} from "./page";
import {
  PASTE_FORM,
  pastedStoryfoldSchema,
  pastedStoryfoldTarget,
  type PastedStoryfold,
} from "./paste";
import { PASTE_PAGE_PATH, idOf, keyOf } from "./state";

/** What reading pasted storyfold and claims takes. */
export interface IntakeReads {
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntity" | "listEntities"
  >;
}
/** What applying a claim or removing an expired storyfold takes. */
export interface IntakeWrites extends IntakeReads {
  entityWrites: Pick<
    ServiceRuntime["entityWrites"],
    "updateEntity" | "deleteEntity"
  >;
}
/** What serving a pasted storyfold's page takes. */
export type PageRuntime = IntakeReads &
  Pick<
    ServiceRuntime,
    "themeCSS" | "siteUrl" | "localSiteUrl" | "preferLocalUrls"
  >;

const SCOPE_REASON = "pasted storyfold are read by their unguessable link";

async function readPasted(
  runtime: IntakeReads,
  id: string,
): Promise<PastedStoryfold | null> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "storyfold",
    id,
    visibilityScope: internalFullScope(SCOPE_REASON),
  });
  const parsed = pastedStoryfoldSchema.safeParse(entity);
  return parsed.success ? parsed.data : null;
}

const expired = (storyfold: PastedStoryfold, now: number): boolean =>
  storyfold.metadata.expiresAt !== undefined &&
  Date.parse(storyfold.metadata.expiresAt) <= now;

function siteOrigin(
  runtime: Pick<ServiceRuntime, "siteUrl" | "localSiteUrl" | "preferLocalUrls">,
  request: Request,
): string {
  const configured =
    (runtime.preferLocalUrls ? runtime.localSiteUrl : runtime.siteUrl) ??
    runtime.localSiteUrl ??
    runtime.siteUrl;
  return new URL(configured ?? request.url).origin;
}

/** `/storyfold/<key>`: a pasted storyfold, read at request time; and its script. */
export function pastePageRoute(runtime: PageRuntime): WebRouteDefinition {
  return {
    path: PASTE_PAGE_PATH,
    match: "prefix",
    method: "GET",
    public: true,
    preview: true,
    handler: async (request: Request): Promise<Response> => {
      const url = new URL(request.url);
      const segment = url.pathname.slice(PASTE_PAGE_PATH.length + 1);
      if (segment === "storyfold.js") return SCRIPT_RESPONSE();
      if (segment === "theme.js") return THEME_RESPONSE();
      const id = idOf(segment);
      const storyfold = id ? await readPasted(runtime, id) : null;
      if (!storyfold || !id) {
        return new Response(missingPage(runtime.themeCSS, false), {
          status: 404,
          headers: PAGE_HEADERS,
        });
      }
      if (expired(storyfold, Date.now())) {
        return new Response(missingPage(runtime.themeCSS, true), {
          status: 410,
          headers: PAGE_HEADERS,
        });
      }
      return new Response(
        pastedPage({
          storyfold,
          key: segment,
          origin: siteOrigin(runtime, request),
          themeCSS: runtime.themeCSS,
          isNew: url.searchParams.get("new") === "1",
        }),
        { headers: PAGE_HEADERS },
      );
    },
  };
}

/** Removes pasted storyfold whose time ran out without a claim. */
export async function removeExpired(
  runtime: IntakeWrites,
  signal: AbortSignal,
  now: number = Date.now(),
): Promise<number> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "storyfold",
    options: {
      limit: 1000,
      filter: { visibilityScope: internalFullScope(SCOPE_REASON) },
    },
  });
  let removed = 0;
  for (const entity of entities) {
    signal.throwIfAborted();
    if (!keyOf(entity.id)) continue;
    const parsed = pastedStoryfoldSchema.safeParse(entity);
    if (!parsed.success || !expired(parsed.data, now)) continue;
    await runtime.entityWrites.deleteEntity({
      entityType: "storyfold",
      id: entity.id,
      options: { expectedContentHash: entity.contentHash },
    });
    removed++;
  }
  return removed;
}

/** A claim keeps its storyfold: the expiry goes. Safe to repeat. */
export async function applyClaim(
  runtime: IntakeWrites,
  claimId: string,
): Promise<boolean> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "storyfold-claim",
    id: claimId,
    visibilityScope: internalFullScope("a claim is applied by its package"),
  });
  const claim = storyfoldClaimSchema.safeParse(entity);
  if (!claim.success) return false;
  const storyfoldId = claimedStoryfoldId(claim.data);
  const storyfold = storyfoldId ? await readPasted(runtime, storyfoldId) : null;
  if (!storyfold) return false;
  if (storyfold.metadata.expiresAt === undefined) return true;
  const { expiresAt: _kept, ...metadata } = storyfold.metadata;
  const result = await runtime.entityWrites.updateEntity({
    entity: { ...storyfold, metadata },
    options: { expectedContentHash: storyfold.contentHash },
  });
  return !result.skipped;
}

/** Claims whose storyfold still expire, applied again: a claim stored while its
 * storyfold could not be written. */
async function applyClaims(
  runtime: IntakeWrites,
  signal: AbortSignal,
): Promise<void> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "storyfold-claim",
    options: {
      limit: 1000,
      filter: {
        visibilityScope: internalFullScope("a claim is applied by its package"),
      },
    },
  });
  for (const claim of claims) {
    signal.throwIfAborted();
    await applyClaim(runtime, claim.id);
  }
}

/**
 * The try-it page: a visitor pastes an outline and gets a pasted storyfold at
 * its own link. The storyfold type is the storyfold package's; this one writes it
 * and runs after it.
 */
export function createStoryfoldPastePackage(): ServicePackageDefinition<
  typeof formPluginConfigSchema
> {
  return defineFormPackage<PastedStoryfold>({
    id: "storyfold-paste",
    label: "Storyfold",
    target: pastedStoryfoldTarget,
    forms: [PASTE_FORM],
    // A pasted outline is long, and URL-encoding makes it longer.
    intake: { http: { maxBodyBytes: 262144 } },
    extend: (runtime) => ({
      routes: [pastePageRoute(runtime)],
      maintain: async (signal): Promise<void> => {
        await removeExpired(runtime, signal);
      },
    }),
  });
}

/** Claiming: a visitor leaves an email, and their storyfold no longer expires. */
export function createStoryfoldClaimPackage(): ServicePackageDefinition<
  typeof formPluginConfigSchema
> {
  return defineFormPackage<StoryfoldClaim>({
    id: "storyfold-claims",
    label: "Storyfold claims",
    entity: storyfoldClaimEntity,
    target: storyfoldClaimTarget,
    forms: [CLAIM_FORM],
    extend: (runtime) => ({
      stored: async (_form, id): Promise<void> => {
        await applyClaim(runtime, id);
      },
      maintain: (signal) => applyClaims(runtime, signal),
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
    presenter: async (request): Promise<Presenter | undefined> => {
      const principal = await runtime.auth()?.resolveSession(request);
      return principal?.status === "active"
        ? {
            userId: principal.userId,
            permissionLevel: principal.permissionLevel,
          }
        : undefined;
    },
    storyfold: async (
      id,
      presenter,
    ): Promise<
      { content: string; visibility: string; status: string } | undefined
    > => {
      const entity = await runtime.entityReads.getEntity({
        entityType: "storyfold",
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
          excludeTypes: ["storyfold", "storyfold-claim", "image"],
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
export function createStoryfoldAnswerPackage(): ServicePackageDefinition<
  typeof answerConfigSchema
> {
  const service = defineServicePlugin({
    id: "storyfold-answer",
    config: answerConfigSchema,
    setup: (context): { answers: StoryfoldAnswers } => ({
      answers: new StoryfoldAnswers(answerDeps(serviceRuntime(context))),
    }),
  });
  return withWebRoutes<
    typeof answerConfigSchema,
    { answers: StoryfoldAnswers }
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
