import {
  defineFormPackage,
  type FormInboxActions,
  type formPluginConfigSchema,
} from "@brains/forms";
import { slugify } from "@brains/utils/string-utils";
import { defineServicePlugin } from "@brains/sdk/services";
import {
  permissionToVisibilityScope,
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import {
  EMBED_PATH,
  PaperstagePoster,
  paperstageMetadataSchema,
  type FamilyDrawings,
} from "@brains/paperstage-format";
import { renderToStaticMarkup } from "react-dom/server";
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
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  entityDeletedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { removePicturesOf, sweepUnusedDrawings } from "./drawings";
import {
  CLAIM_FORM,
  claimAsksGallery,
  claimedPaperstageId,
  paperstageClaimEntity,
  paperstageClaimSchema,
  paperstageClaimTarget,
  claimEmail,
  reviewAgain,
  keptClaim,
  unclaimedReview,
  type PaperstageClaim,
} from "./claim";
import {
  PAGE_HEADERS,
  OPENING_HEADERS,
  CARD_RESPONSE,
  EDITOR_RESPONSE,
  NOTE_RESPONSE,
  FLAT_RESPONSE,
  USE_RESPONSE,
  cutoutResponse,
  LIVE_RESPONSE,
  SCRIPT_RESPONSE,
  THEME_RESPONSE,
  MINE_RESPONSE,
  minePage,
  missingPage,
  openingPage,
  pastedPage,
} from "./page";
import { workshopResponse } from "./workshop";
import { PaperstageEditing, type EditRuntime } from "./edit";
import {
  PASTE_FORM,
  pastedPaperstageSchema,
  pastedPaperstageTarget,
  type PastedPaperstage,
} from "./paste";
import {
  CLAIM_ID_PREFIX,
  EDITOR_PAGE_PATH,
  PASTE_PAGE_PATH,
  idOf,
  keyOf,
} from "./state";
import { servedImages, servedSets } from "./sets";
import { PieceDrawing, drawRuntime } from "./draw";
import { PieceRedrawing, redrawRuntime } from "./redraw";
import { InkedPictures, inkedRuntime } from "./inked";
import { DrawAccess, linkMail, personKey, type AccessRuntime } from "./access";
import {
  newsletterSubscribersContract,
  notificationsSendContract,
} from "@brains/contracts";
import { busPaidCalls } from "./paid-calls";
import { OutlineWriting, outlineRuntime } from "./outline";
import { OutlineTidying, tidyRuntime } from "./tidy";
import { siteBuilderSlotsContract } from "@brains/site-composition";
import {
  EMBED_MARKDOWN_HEADERS,
  EMBED_PAGE_HEADERS,
  embedMarkdown,
  embedMissing,
  embedPage,
  type EmbeddedPaperstage,
} from "./embed";
import { GALLERY_PATH } from "./paper";
import { importScriptResponse } from "./import";
import { barSlots } from "./bar-slots";
import { PaidWaitlist } from "./waitlist";
import { PaperstageUse } from "./use";

/** What reading pasted paperstage and claims takes. */
export interface IntakeReads {
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntity" | "listEntities"
  >;
}
/** What applying a claim or removing an expired paperstage takes. */
export interface IntakeWrites extends IntakeReads {
  entityWrites: Pick<
    ServiceRuntime["entityWrites"],
    "updateEntity" | "deleteEntity"
  >;
}
/** What serving a pasted paperstage's page takes. */
export type PageRuntime = IntakeReads &
  Pick<
    ServiceRuntime,
    "themeCSS" | "siteUrl" | "localSiteUrl" | "preferLocalUrls"
  >;

const SCOPE_REASON = "pasted paperstages are read by their unguessable link";

async function readPasted(
  runtime: IntakeReads,
  id: string,
): Promise<PastedPaperstage | null> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "paperstage",
    id,
    visibilityScope: internalFullScope(SCOPE_REASON),
  });
  const parsed = pastedPaperstageSchema.safeParse(entity);
  return parsed.success ? parsed.data : null;
}

const expired = (paperstage: PastedPaperstage, now: number): boolean =>
  paperstage.metadata.expiresAt !== undefined &&
  Date.parse(paperstage.metadata.expiresAt) <= now;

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

/** What the paperstage pages hand on to: each a service a brain may run. */
export interface PageServices {
  drawing?: PieceDrawing;
  writing?: OutlineWriting;
  tidying?: OutlineTidying;
  access?: DrawAccess;
  inked?: InkedPictures;
  redrawing?: PieceRedrawing;
  editing?: PaperstageEditing;
  waitlist?: PaidWaitlist;
}

/** `/paperstage/<key>`: a pasted paperstage, read at request time; and its script. */
export function pastePageRoute(
  runtime: PageRuntime,
  services: PageServices = {},
): WebRouteDefinition {
  const {
    drawing,
    writing,
    tidying,
    access,
    inked,
    redrawing,
    editing,
    waitlist,
  } = services;
  return {
    path: PASTE_PAGE_PATH,
    match: "prefix",
    method: "GET",
    public: true,
    preview: true,
    handler: async (request, transport): Promise<Response> => {
      const url = new URL(request.url);
      const segment = url.pathname.slice(PASTE_PAGE_PATH.length + 1);
      const peer = transport?.remoteAddress;
      // The editor moved to the top level; links to its old address follow it.
      if (segment === "new")
        return new Response(null, {
          status: 301,
          headers: { Location: `${EDITOR_PAGE_PATH}${url.search}` },
        });
      const workshop = workshopResponse(segment, request);
      if (workshop) return workshop;
      if (segment === "paperstage.js") return SCRIPT_RESPONSE(request);
      if (segment === "theme.js") return THEME_RESPONSE(request);
      if (segment === "live.js") return LIVE_RESPONSE(request);
      const importing = importScriptResponse(segment, request);
      if (importing) return importing;
      if (segment === "editor.js") return EDITOR_RESPONSE(request);
      if (segment === "note.js") return NOTE_RESPONSE(request);
      if (segment === "mine.js") return MINE_RESPONSE(request);
      if (segment === "flat.js") return FLAT_RESPONSE(request);
      if (segment === "use.js") return USE_RESPONSE(request);
      if (segment === "card.jpg") return CARD_RESPONSE();
      if (segment === "examples.json") return examplesResponse(runtime);
      if (segment === "tutorial") return tutorialResponse(runtime);
      if (segment === "sets.json") return setsResponse(runtime);
      if (redrawing && segment === "drawings") return redrawing.lookup(request);
      if (access && segment === "draw/access") return access.status(request);
      if (waitlist && segment === "waitlist") return waitlist.notice();
      if (access && segment === "draw/verify")
        return access.verify(request, "draw", peer);
      if (access && segment === "signin/verify")
        return access.verify(request, "sign-in", peer);
      if (editing && segment === "mine")
        return new Response(
          minePage({
            themeCSS: runtime.themeCSS,
            mine: await editing.mine(request),
            query: url.searchParams,
          }),
          { headers: PAGE_HEADERS },
        );
      if (drawing && segment.startsWith("draw/"))
        return drawing.progress(request);
      if (drawing && segment.startsWith("drawn/"))
        return drawing.piece(request);
      if (inked && segment.startsWith("inked/")) return inked.serve(request);
      if (writing && segment.startsWith("write/"))
        return writing.progress(request);
      if (tidying && segment.startsWith("tidy/"))
        return tidying.progress(request);
      if (segment.startsWith("source/"))
        return sourceResponse(runtime, segment);
      if (segment.startsWith("opening/"))
        return openingResponse(runtime, segment, redrawing);
      if (segment.startsWith("cutouts/"))
        return (
          cutoutResponse(segment) ?? new Response("Not found", { status: 404 })
        );
      const id = idOf(segment);
      const paperstage = id ? await readPasted(runtime, id) : null;
      if (!paperstage || !id) {
        return new Response(missingPage(runtime.themeCSS, false), {
          status: 404,
          headers: PAGE_HEADERS,
        });
      }
      if (expired(paperstage, Date.now())) {
        return new Response(missingPage(runtime.themeCSS, true), {
          status: 410,
          headers: PAGE_HEADERS,
        });
      }
      return new Response(
        pastedPage({
          paperstage,
          key: segment,
          origin: siteOrigin(runtime, request),
          themeCSS: runtime.themeCSS,
          isNew: url.searchParams.get("new") === "1",
          reviewing:
            url.searchParams.get("review") === "1" &&
            paperstage.metadata.status !== "published",
          served: servedImages(await servedSets(runtime)),
          drawings: await drawingsOf(redrawing, paperstage.content),
          signedIn: (await editing?.signedIn(request)) === true,
          owner: (await editing?.owns(request, id)) === true,
        }),
        { headers: PAGE_HEADERS },
      );
    },
  };
}

/**
 * The talk a page's path shows, for counting its plays: a pasted talk at
 * `/paperstage/<key>` while it lasts, or a published talk by the slug its
 * page ends in. Any other path under `/paperstage/` shows no talk.
 */
export function useTalkAt(
  runtime: IntakeReads,
): (path: string) => Promise<string | undefined> {
  return async (path): Promise<string | undefined> => {
    if (path.startsWith(`${PASTE_PAGE_PATH}/`)) {
      const id = idOf(path.slice(PASTE_PAGE_PATH.length + 1));
      const paperstage = id ? await readPasted(runtime, id) : null;
      return paperstage && !expired(paperstage, Date.now())
        ? paperstage.id
        : undefined;
    }
    const slug = /\/([a-z0-9-]{1,120})\/?$/.exec(path)?.[1];
    if (path !== "/" && !slug) return undefined;
    const [published] = await runtime.entityReads.listEntities({
      entityType: "paperstage",
      options: {
        limit: 1,
        filter: {
          visibilityScope: "public",
          metadata: slug
            ? { slug, status: "published" }
            : { home: true, status: "published" },
        },
      },
    });
    return published?.id;
  };
}

/** What `/embed/<name>` plays: an unlisted paperstage by its key, else a published one by its slug. */
async function embedded(
  runtime: IntakeReads,
  name: string,
): Promise<EmbeddedPaperstage | null> {
  const id = idOf(name);
  if (id) {
    const paperstage = await readPasted(runtime, id);
    if (!paperstage || expired(paperstage, Date.now())) return null;
    return embeddedFrom(paperstage, `${PASTE_PAGE_PATH}/${name}`);
  }
  const [entity] = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: {
      limit: 1,
      filter: {
        visibilityScope: "public",
        metadata: { slug: name, status: "published" },
      },
    },
  });
  const paperstage = pastedPaperstageSchema.safeParse(entity);
  return paperstage.success && paperstage.data.metadata.slug === name
    ? embeddedFrom(paperstage.data, `${GALLERY_PATH}/${name}`)
    : null;
}

function embeddedFrom(
  paperstage: PastedPaperstage,
  page: string,
): EmbeddedPaperstage {
  const { title, stage, paper, author } = paperstage.metadata;
  return {
    title,
    content: paperstage.content,
    stage,
    paper,
    author,
    served: undefined,
    page,
  };
}

/**
 * `/embed/<slug or key>`: a published or unlisted paperstage alone, for a
 * frame on any site; `/embed/<slug or key>.md`, its markdown for the
 * library's embed script.
 */
export function embedRoute(
  runtime: PageRuntime,
  redrawing?: PieceRedrawing,
): WebRouteDefinition {
  return {
    path: EMBED_PATH,
    match: "prefix",
    method: "GET",
    public: true,
    preview: true,
    handler: async (request): Promise<Response> => {
      const url = new URL(request.url);
      const found = /^([a-z0-9-]+?)(\.md)?$/.exec(
        url.pathname.slice(EMBED_PATH.length + 1),
      );
      const markdown = found?.[2] !== undefined;
      const paperstage = found?.[1] ? await embedded(runtime, found[1]) : null;
      if (!paperstage) return embedMissing(markdown);
      const shown: EmbeddedPaperstage = {
        ...paperstage,
        served: servedImages(await servedSets(runtime)),
        drawings: await drawingsOf(redrawing, paperstage.content),
      };
      const origin = siteOrigin(runtime, request);
      return markdown
        ? new Response(embedMarkdown(shown, origin), {
            headers: EMBED_MARKDOWN_HEADERS,
          })
        : new Response(embedPage(shown, origin, runtime.themeCSS), {
            headers: EMBED_PAGE_HEADERS,
          });
    },
  };
}

/** Every claim, read by this package for the reason given. */
async function allClaims(
  runtime: IntakeReads,
  reason: string,
): Promise<PaperstageClaim[]> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "paperstage-claim",
    options: {
      limit: 1000,
      filter: {
        visibilityScope: internalFullScope(reason),
      },
    },
  });
  return claims.flatMap((entity) => {
    const claim = paperstageClaimSchema.safeParse(entity);
    return claim.success ? [claim.data] : [];
  });
}

/**
 * The claim that brings an edited gallery paperstage back to the Inbox: its
 * newest gallery ask, else its newest claim.
 */
async function reviewedClaim(
  runtime: IntakeReads,
  paperstageId: string,
): Promise<PaperstageClaim | undefined> {
  const naming = (
    await allClaims(runtime, "an edited gallery paperstage is reviewed again")
  )
    .filter((claim) => claimedPaperstageId(claim) === paperstageId)
    .sort((a, b) => b.metadata.receivedAt.localeCompare(a.metadata.receivedAt));
  return naming.find(claimAsksGallery) ?? naming[0];
}

/**
 * What editing takes, through the entity service: pasted paperstages, and
 * the claims that name them with an address.
 */
export function editRuntime(
  runtime: IntakeWrites & {
    entityWrites: Pick<ServiceRuntime["entityWrites"], "createEntity">;
  } & Pick<ServiceRuntime, "classRuntimeState">,
  use?: Pick<PaperstageUse, "count">,
): EditRuntime {
  return {
    read: (id) => readPasted(runtime, id),
    write: async (next, expectedContentHash): Promise<boolean> => {
      const result = await runtime.entityWrites.updateEntity({
        entity: next,
        options: { expectedContentHash },
      });
      if (result.skipped) return false;
      // An edit saved: counted, and a count that fails is no failed save.
      await use?.count("edited").catch(() => undefined);
      return true;
    },
    reviewAgain: async (id): Promise<void> => {
      const claim = await reviewedClaim(runtime, id);
      const key = keyOf(id);
      if (!claim) {
        // No one claimed it: a to-do of its own, opened again on later edits.
        if (key)
          await runtime.entityWrites.createEntity({
            entity: {
              id: `${CLAIM_ID_PREFIX}-review-${key}`,
              entityType: "paperstage-claim",
              visibility: "restricted",
              ...unclaimedReview(
                id,
                `${PASTE_PAGE_PATH}/${key}`,
                new Date().toISOString(),
              ),
            },
          });
        return;
      }
      await runtime.entityWrites.updateEntity({
        entity: { ...claim, ...reviewAgain(claim) },
        options: { expectedContentHash: claim.contentHash },
      });
    },
    claimantsOf: async (id): Promise<string[]> =>
      (await allClaims(runtime, "a paperstage is kept by one address"))
        .filter((claim) => claimedPaperstageId(claim) === id)
        .flatMap((claim) => {
          const email = claimEmail(claim);
          return email === undefined ? [] : [personKey(email)];
        }),
    keep: async (id, email, receivedAt): Promise<void> => {
      const key = keyOf(id);
      if (!key) return;
      const claimId = `${CLAIM_ID_PREFIX}-kept-${key}`;
      try {
        await runtime.entityWrites.createEntity({
          entity: {
            id: claimId,
            entityType: "paperstage-claim",
            visibility: "restricted",
            ...keptClaim(email, id, `${PASTE_PAGE_PATH}/${key}`, receivedAt),
          },
          options: { conditionalWrite: { expectedRevision: null } },
        });
      } catch {
        // Already kept: a second request from the same browser wrote it first.
      }
      await applyClaim(runtime, claimId);
    },
    claimedBy: async (person): Promise<string[]> =>
      (
        await allClaims(runtime, "a visitor's own claims are listed for them")
      ).flatMap((claim) => {
        const email = claimEmail(claim);
        if (email === undefined || personKey(email) !== person) return [];
        const id = claimedPaperstageId(claim);
        return id ? [id] : [];
      }),
    state: runtime.classRuntimeState,
  };
}

/** Removes pasted paperstage whose time ran out without a claim. */
export async function removeExpired(
  runtime: IntakeWrites,
  signal: AbortSignal,
  now: number = Date.now(),
): Promise<number> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: {
      limit: 1000,
      filter: { visibilityScope: internalFullScope(SCOPE_REASON) },
    },
  });
  let removed = 0;
  for (const entity of entities) {
    signal.throwIfAborted();
    if (!keyOf(entity.id)) continue;
    const parsed = pastedPaperstageSchema.safeParse(entity);
    if (!parsed.success || !expired(parsed.data, now)) continue;
    await runtime.entityWrites.deleteEntity({
      entityType: "paperstage",
      id: entity.id,
      options: { expectedContentHash: entity.contentHash },
    });
    removed++;
  }
  return removed;
}

/** A claim keeps its paperstage: the expiry goes. Safe to repeat. */
export async function applyClaim(
  runtime: IntakeWrites,
  claimId: string,
): Promise<boolean> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "paperstage-claim",
    id: claimId,
    visibilityScope: internalFullScope("a claim is applied by its package"),
  });
  const claim = paperstageClaimSchema.safeParse(entity);
  if (!claim.success) return false;
  // A review to-do no one claimed keeps nothing.
  if (claimEmail(claim.data) === undefined) return false;
  const paperstageId = claimedPaperstageId(claim.data);
  const paperstage = paperstageId
    ? await readPasted(runtime, paperstageId)
    : null;
  if (!paperstage) return false;
  if (paperstage.metadata.expiresAt === undefined) return true;
  const { expiresAt: _kept, ...metadata } = paperstage.metadata;
  const result = await runtime.entityWrites.updateEntity({
    entity: { ...paperstage, metadata },
    options: { expectedContentHash: paperstage.contentHash },
  });
  return !result.skipped;
}

/** Claims whose paperstage still expire, applied again: a claim stored while its
 * paperstage could not be written. */
async function applyClaims(
  runtime: IntakeWrites,
  signal: AbortSignal,
): Promise<void> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "paperstage-claim",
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

/** The Inbox action that shows a claimed paperstage in the gallery. */
const SHOW_IN_GALLERY = { id: "show-in-gallery", label: "Show in the gallery" };

/** A slug no published paperstage has yet: the title's, numbered when taken. */
async function freeSlug(runtime: IntakeReads, title: string): Promise<string> {
  const published = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: { limit: 1000, filter: { visibilityScope: "public" } },
  });
  const taken = new Set(
    published.map((entity) => String(entity.metadata["slug"] ?? "")),
  );
  const base = slugify(title) || "paperstage";
  const numbered = (n: number): string => (n === 1 ? base : `${base}-${n}`);
  const first = Array.from({ length: taken.size + 1 }, (_, i) => i + 1).find(
    (n) => !taken.has(numbered(n)),
  );
  return numbered(first ?? taken.size + 1);
}

/** The claim's paperstage, while it still waits to be shown. */
async function waitingToShow(
  runtime: IntakeReads,
  claim: PaperstageClaim,
): Promise<PastedPaperstage | null> {
  if (!claimAsksGallery(claim)) return null;
  const id = claimedPaperstageId(claim);
  const paperstage = id ? await readPasted(runtime, id) : null;
  return paperstage && paperstage.metadata.status !== "published"
    ? paperstage
    : null;
}

/**
 * The owner's approval of a gallery ask: the claimed paperstage is published,
 * public under a slug of its own and kept for good, and the to-do is done.
 */
export function galleryActions(
  runtime: IntakeWrites,
): FormInboxActions<PaperstageClaim> {
  return {
    offered: async (
      claims,
    ): Promise<ReadonlyMap<string, (typeof SHOW_IN_GALLERY)[]>> => {
      const waiting = await Promise.all(
        claims.map(async (claim) =>
          (await waitingToShow(runtime, claim)) ? [claim.id] : [],
        ),
      );
      return new Map(waiting.flat().map((id) => [id, [SHOW_IN_GALLERY]]));
    },
    take: async (claim, actionId): Promise<boolean> => {
      if (actionId !== SHOW_IN_GALLERY.id) return false;
      const paperstage = await waitingToShow(runtime, claim);
      if (!paperstage) return false;
      const { expiresAt: _kept, ...metadata } = paperstage.metadata;
      const shown = await runtime.entityWrites.updateEntity({
        entity: {
          ...paperstage,
          visibility: "public",
          metadata: {
            ...metadata,
            slug: await freeSlug(runtime, metadata.title),
            status: "published",
            publishedAt: new Date().toISOString(),
          },
        },
        options: { expectedContentHash: paperstage.contentHash },
      });
      if (shown.skipped) return false;
      await runtime.entityWrites.updateEntity({
        entity: { ...claim, ...paperstageClaimTarget.inbox.withHandled(claim) },
        options: { expectedContentHash: claim.contentHash },
      });
      return true;
    },
  };
}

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
      const waitlist = new PaidWaitlist(accessRuntime(runtime));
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
        ],
        // A talk made: counted once, and a count that fails is no failed make.
        stored: async (_form, id): Promise<void> => {
          await use.made(id).catch(() => undefined);
        },
        maintain: async (signal): Promise<void> => {
          await removeExpired(runtime, signal);
          // Pictures drawn for no talk, or for one deleted before they went with it.
          await sweepUnusedDrawings(runtime, signal);
          // Additions to the newsletter that waited for one to be set up.
          await access.syncList();
          // And the paid waitlist's.
          await waitlist.syncList();
          // Counting what happens begins once the page is served.
          await use.start();
        },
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
  return {
    signedIn: async (how): Promise<void> => {
      await use
        ?.count(how === "link" ? "signin-link" : "signin-code")
        .catch(() => undefined);
    },
    state: runtime.classRuntimeState,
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
    changeList: async (change): Promise<"done" | "failed" | "unavailable"> => {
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
      maintain: (signal) => applyClaims(runtime, signal),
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

/** A paperstage anyone may start from: published, public, and not a paste. */
interface Example {
  slug: string;
  title: string;
  /** The outline as a file: its title and stage, then its body. */
  outline: string;
  /** Its body and look, as it plays. */
  body: string;
  stage: string | undefined;
  paper: string | undefined;
}

async function examples(
  runtime: IntakeReads,
  includeSiteTalks = false,
): Promise<Example[]> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: { limit: 200, filter: { visibilityScope: "public" } },
  });
  return [...entities]
    .sort(
      (a, b) =>
        Number(b.metadata["featured"] === true) -
        Number(a.metadata["featured"] === true),
    )
    .flatMap((entity) => {
      if (keyOf(entity.id)) return [];
      const metadata = paperstageMetadataSchema.safeParse(entity.metadata);
      if (!metadata.success || metadata.data.status !== "published") return [];
      // Keep the site's own talks off the sample shelf, but allow their
      // published source to be copied by an explicit "Edit this" link.
      if (!includeSiteTalks && (metadata.data.home || metadata.data.tutorial))
        return [];
      return [
        {
          slug: metadata.data.slug,
          title: metadata.data.title,
          body: entity.content,
          stage: metadata.data.stage,
          paper: metadata.data.paper,
          outline: [
            "---",
            `title: ${JSON.stringify(metadata.data.title)}`,
            ...(metadata.data.stage ? [`stage: ${metadata.data.stage}`] : []),
            ...(metadata.data.paper ? [`paper: ${metadata.data.paper}`] : []),
            "---",
            "",
            entity.content.trim(),
            "",
          ].join("\n"),
        },
      ];
    });
}

const PUBLIC_HEADERS = {
  "Cache-Control": "public, max-age=300",
  "X-Content-Type-Options": "nosniff",
};

/**
 * `examples.json`: the paperstages the editor offers to start from, each with
 * its poster, which pictures it where its live opening may not play.
 */
async function examplesResponse(runtime: IntakeReads): Promise<Response> {
  const list = (await examples(runtime)).map(({ slug, title, stage }) => ({
    slug,
    title,
    poster: renderToStaticMarkup(PaperstagePoster({ title, stage })),
  }));
  return new Response(JSON.stringify(list), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...PUBLIC_HEADERS,
    },
  });
}

/**
 * `tutorial`: to the published paperstage marked `tutorial: true`, or to
 * the gallery while there is none, so every link to it can name one address.
 */
async function tutorialResponse(runtime: IntakeReads): Promise<Response> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: { limit: 200, filter: { visibilityScope: "public" } },
  });
  const tutorial = entities
    .map((entity) => paperstageMetadataSchema.safeParse(entity.metadata))
    .find(
      (metadata) =>
        metadata.success &&
        metadata.data.tutorial === true &&
        metadata.data.status === "published",
    );
  const slug = tutorial?.success ? tutorial.data.slug : undefined;
  return new Response(null, {
    status: 302,
    headers: {
      Location: slug ? `${GALLERY_PATH}/${slug}` : GALLERY_PATH,
      "Cache-Control": "no-cache",
    },
  });
}

/** The published sets of pieces, for the editor's drawer. */
async function setsResponse(runtime: IntakeReads): Promise<Response> {
  return new Response(JSON.stringify({ sets: await servedSets(runtime) }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...PUBLIC_HEADERS,
    },
  });
}

/** `opening/<slug>`: a published paperstage's opening, as the starter pictures it. */
async function openingResponse(
  runtime: PageRuntime,
  segment: string,
  redrawing?: PieceRedrawing,
): Promise<Response> {
  const slug = /^opening\/([a-z0-9-]+)$/.exec(segment)?.[1];
  const found = slug
    ? (await examples(runtime)).find((example) => example.slug === slug)
    : undefined;
  if (!found)
    return new Response(missingPage(runtime.themeCSS, false), {
      status: 404,
      headers: PAGE_HEADERS,
    });
  return new Response(
    openingPage({
      title: found.title,
      content: found.body,
      stage: found.stage,
      paper: found.paper,
      themeCSS: runtime.themeCSS,
      served: servedImages(await servedSets(runtime)),
      drawings: await drawingsOf(redrawing, found.body),
    }),
    { headers: OPENING_HEADERS },
  );
}

/** `source/<slug>.md`: a published paperstage's outline, to start from. */
async function sourceResponse(
  runtime: IntakeReads,
  segment: string,
): Promise<Response> {
  const slug = /^source\/([a-z0-9-]+)\.md$/.exec(segment)?.[1];
  const found = slug
    ? (await examples(runtime, true)).find((example) => example.slug === slug)
    : undefined;
  if (!found) return new Response("Not found", { status: 404 });
  return new Response(found.outline, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      ...PUBLIC_HEADERS,
    },
  });
}

/** The drawings in other families of the pictures an outline names. */
async function drawingsOf(
  redrawing: PieceRedrawing | undefined,
  content: string,
): Promise<FamilyDrawings> {
  return redrawing ? redrawing.drawingsIn(content) : {};
}
