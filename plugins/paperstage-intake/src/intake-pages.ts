import {
  EMBED_PATH,
  PaperstagePoster,
  paperstageMetadataSchema,
  type FamilyDrawings,
} from "@brains/paperstage-format";
import { renderToStaticMarkup } from "react-dom/server";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { type ServiceRuntime } from "@brains/sdk/internal/service-runtime";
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
import type { PaperstageEditing } from "./edit";
import { pastedPaperstageSchema, type PastedPaperstage } from "./paste";
import { EDITOR_PAGE_PATH, PASTE_PAGE_PATH, idOf, keyOf } from "./state";
import { servedImages, servedSets } from "./sets";
import type { PieceDrawing } from "./draw";
import type { PieceRedrawing } from "./redraw";
import type { InkedPictures } from "./inked";
import type { DrawAccess } from "./access";
import type { OutlineWriting } from "./outline";
import type { OutlineTidying } from "./tidy";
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
import type { PaidWaitlist } from "./waitlist";
import {
  expired,
  readPasted,
  type IntakeReads,
  type PageRuntime,
} from "./intake-reads";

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
