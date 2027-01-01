import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "@brains/utils/zod";
import { isRecord } from "@brains/utils/is-record";
import {
  chatCanvasRequestSchema,
  type ChatCanvasState,
  chatContinuityRequestSchema,
  renameChatSessionRequestSchema,
} from "@brains/contracts/chat";
import { publicPagePolicy } from "@brains/utils/page-policy";
import {
  renderEditorShellHtml,
  studioShellPolicy,
  studioTypeHierarchy,
} from "@brains/studio";
import { FIXTURE_THEMES } from "./fixture-themes";
import {
  type DashboardAppearanceView,
  dashboardAppearancePath,
  dashboardAppearanceSchema,
  defaultDashboardAppearance,
} from "@brains/contracts/dashboard-appearance";
import { renderDashboardPageHtml } from "@brains/dashboard";
import type { studioAssetManifestSchema } from "../../plugins/studio/src/ui-assets";
import { studioAppRoutes } from "../../plugins/studio/src/installable";
import type { createAdministrationFixture } from "../fixtures/studio-administration";
import type { createDeliveryViewFixtures } from "../fixtures/studio-delivery-views";
import type { createTrafficViewFixture } from "../fixtures/studio-traffic-view";
import { projectFixture } from "../fixtures/studio-projects";
import { sectionQuerySchema } from "../../plugins/studio/src/section-contract";
import { sectionFixture } from "../fixtures/studio-section";
import type { createBoardFixture } from "../fixtures/studio-board";
import type { createMemoryFixture } from "../fixtures/studio-memory";
import type { createSyncViewFixture } from "../fixtures/studio-sync-view";
import { systemFixtures } from "../fixtures/studio-system";
import type { StudioStudyState } from "../fixtures/studio-study-state";
import type { createWorkViewFixtures } from "../fixtures/studio-work-views";
import { dashboardFixtureInput } from "./dashboard-fixture";
import { dashboardWidgetRendering } from "./dashboard-widgets";
import {
  accountFixture,
  askMessages,
  cardMessages,
  cardType,
  entities,
  entity,
  seriesEntities,
  seriesEntity,
  seriesMembers,
  messages,
  postsSchema,
  sessions,
  studioWorkspaces,
  systemTypes,
  types,
} from "./studio-fixtures";

/** Fixture state the capture loop steers and inspects between requests. */
export interface FixtureServerState {
  /** Studio System surfaces swap the type list to the system types. */
  reviewingSystem: boolean;
  /** Refine surfaces offer Refine on the fixture collection. */
  refining: boolean;
  /**
   * Memory surfaces list the Memory page under Library. Every other surface
   * shows a brain without it, so the page's arrival moved no other baseline.
   */
  remembering: boolean;
  /** The open entry was written from what another brain shared. */
  fromOtherBrains: boolean;
  showProjects?: boolean;
  /** The last save of a System entity, to verify its exact payload. */
  lastSystemSave:
    { frontmatter?: Record<string, unknown>; body?: string } | undefined;
  /** What a page tried that its Content-Security-Policy refused. */
  policyViolations: string[];
}

export interface StudioAssets {
  directory: string;
  manifest: z.output<typeof studioAssetManifestSchema>;
}

export interface FixtureRouteContext {
  studyState: StudioStudyState | undefined;
  state: FixtureServerState;
  studio: StudioAssets;
  /** The attachment card's preview image. */
  fixtureImage: Uint8Array<ArrayBuffer>;
  administration: Awaited<ReturnType<typeof createAdministrationFixture>>;
  workViews: Awaited<ReturnType<typeof createWorkViewFixtures>>;
  deliveryViews: Awaited<ReturnType<typeof createDeliveryViewFixtures>>;
  traffic: Awaited<ReturnType<typeof createTrafficViewFixture>>;
  syncView: Awaited<ReturnType<typeof createSyncViewFixture>>;
  board: Awaited<ReturnType<typeof createBoardFixture>>;
  memory: Awaited<ReturnType<typeof createMemoryFixture>>;
}

export interface FixtureRoutes {
  fetch(request: Request): Promise<Response>;
  /** Answers every upload the fixture still holds in flight. */
  releasePendingUploads(): void;
}

/** A route answers its request, or passes it on with `undefined`. */
type FixtureRoute = (
  request: Request,
  url: URL,
) => Response | undefined | Promise<Response | undefined>;

const POLICY_REPORT_PATH = "/policy-violation";
const FIXTURE_NONCE = "fixture";

/** The page under the policy the brain serves it with, refusals reported here. */
function pageHeaders(policy: string): Record<string, string> {
  return {
    "content-type": "text/html",
    "content-security-policy": `${policy}; report-uri ${POLICY_REPORT_PATH}`,
  };
}

function json(value: unknown): Response {
  return Response.json(value);
}

function climateHtml(html: string, request: Request): string {
  const climate = new URL(request.url).searchParams.get("climate");
  return climate === "paper" || climate === "instrument"
    ? html.replace(
        /data-climate="(?:paper|instrument)"/,
        `data-climate="${climate}"`,
      )
    : html;
}

/** The workspace query a provider reads: everything but routing and climate. */
function workspaceQuery(url: URL): Record<string, string> {
  return Object.fromEntries(
    [...url.searchParams].filter(
      ([key]) => key !== "id" && key !== "climate" && key !== "theme",
    ),
  );
}

function systemFixtureFor(url: URL): ReturnType<typeof systemFixtures.get> {
  return systemFixtures.get(url.searchParams.get("type") ?? "");
}

/**
 * The console's HTTP surface as the captures see it: rendered pages, Studio
 * assets, and the JSON APIs, answered from fixtures. Routes are tried in
 * order; the first answer wins and anything unanswered is a 404.
 */
export function createFixtureRoutes(
  context: FixtureRouteContext,
): FixtureRoutes {
  const { studyState, state, studio } = context;
  const sessionTitleOverrides = new Map<string, string>();
  const pendingUploadResponses = new Set<() => void>();
  let retryImageUploadFailed = false;

  const policyReport: FixtureRoute = async (request, url) => {
    if (url.pathname !== POLICY_REPORT_PATH) return undefined;
    state.policyViolations.push(await request.text());
    return new Response(null, { status: 204 });
  };

  const fixtureImage: FixtureRoute = (_request, url) =>
    url.pathname === "/fixture/verdigris.png"
      ? new Response(context.fixtureImage, {
          headers: { "content-type": "image/png" },
        })
      : undefined;

  // The image a cover field refers to: the verdigris board, described by the
  // brain's vision model, for the editor's image details.
  const studioImage: FixtureRoute = (request, url) => {
    // The brain's images: one described by its owner, two not yet.
    if (url.pathname === "/studio/api/image-library")
      return json({
        total: 3,
        images: [
          {
            id: "image/verdigris-board",
            title: "Verdigris board",
            alt: "A flat verdigris board under even light",
            altSource: "owner",
            updated: "2026-07-14T09:00:00.000Z",
          },
          {
            id: "image/sensor-wall",
            title: "Sensor wall",
            alt: "",
            altSource: "fallback",
            updated: "2026-07-12T09:00:00.000Z",
          },
          {
            id: "image/ledger-page",
            title: "Ledger page",
            alt: "",
            altSource: "fallback",
            updated: "2026-07-10T09:00:00.000Z",
          },
        ],
      });
    if (url.pathname === "/studio/api/images")
      return new Response(context.fixtureImage, {
        headers: { "content-type": "image/png" },
      });
    if (url.pathname !== "/studio/api/image-details") return undefined;
    if (request.method === "PUT")
      return json({ entityId: "image/verdigris-board", skipped: false });
    // The images the Images view lists keep their own titles; any other id is
    // the board a cover field refers to.
    const id = url.searchParams.get("id") ?? "image/verdigris-board";
    const undescribed: Record<string, string> = {
      "image/sensor-wall": "Sensor wall",
      "image/ledger-page": "Ledger page",
    };
    return json(
      undescribed[id]
        ? {
            id,
            title: undescribed[id],
            alt: "",
            altSource: "fallback",
            contentHash: "fixture",
            usedIn: [],
          }
        : {
            id,
            title: "Verdigris board",
            alt: "A flat verdigris board under even light",
            altSource: "generated",
            contentHash: "fixture",
            usedIn: [
              {
                entityType: "posts",
                id: "field-notes",
                title: "Notes from the rhizome",
              },
            ],
          },
    );
  };

  const appearance: FixtureRoute = async (request, url) => {
    if (url.pathname !== dashboardAppearancePath) return undefined;
    const appearance =
      request.method === "POST"
        ? dashboardAppearanceSchema.parse(await request.json())
        : defaultDashboardAppearance;
    return json({
      appearance,
      choices: [
        { kind: "topics", id: "topic:trust", title: "Trust networks" },
        { kind: "peers", id: "agent:atlas", title: "Atlas" },
      ],
      title: "Rover Collective",
      description:
        "A field guide to the people, places and ideas behind our work.",
      href: "/dashboard?view=public",
    } satisfies DashboardAppearanceView);
  };

  const dashboard: FixtureRoute = (request, url) =>
    url.pathname === "/dashboard"
      ? new Response(
          climateHtml(
            renderDashboardPageHtml({
              ...dashboardFixtureInput(
                url.searchParams.get("fixture-state"),
                dashboardWidgetRendering,
              ),
              nonce: FIXTURE_NONCE,
            }),
            request,
          ),
          { headers: pageHeaders(publicPagePolicy(FIXTURE_NONCE)) },
        )
      : undefined;

  const ask: FixtureRoute = (_request, url) =>
    url.pathname === "/ask"
      ? new Response(null, {
          status: 303,
          headers: { Location: "/chat" },
        })
      : undefined;

  const canvases = new Map<string, ChatCanvasState>();
  const chatContinuity: FixtureRoute = async (request, url) => {
    if (url.pathname !== "/api/chat/continuity" || request.method !== "POST")
      return undefined;
    const input: unknown = await request.json();
    const parsed = chatCanvasRequestSchema.safeParse(input);
    if (parsed.success) {
      const { session, canvas, expectedUserId } = parsed.data;
      const key = JSON.stringify([expectedUserId, session]);
      const current = canvases.get(key) ?? { revision: "", value: null };
      const conflict = !!canvas && canvas.revision !== current.revision;
      if (canvas && !conflict)
        canvases.set(key, {
          revision: crypto.randomUUID(),
          value: canvas.value,
        });
      return json({ ...(canvases.get(key) ?? current), conflict });
    }
    const { pin, read, draft } = chatContinuityRequestSchema.parse(input);
    return json({
      since: Date.now(),
      pins: pin?.pinned ? [pin.id] : [],
      read: read ? [[read.id, read.at]] : [],
      draft: draft ?? { text: "", revision: "" },
      conflict: false,
    });
  };
  const chatSessions: FixtureRoute = async (request, url) => {
    if (url.pathname !== "/api/chat/sessions") return undefined;
    if (request.method === "PUT") {
      const { title } = renameChatSessionRequestSchema.parse(
        await request.json(),
      );
      sessionTitleOverrides.set(url.searchParams.get("id") ?? "", title);
      return json({ renamed: true, title });
    }
    const records =
      url.searchParams.get("archived") === "true"
        ? [
            {
              id: "archived-review",
              title: "Archived review",
              lastActiveAt: "2026-07-01T12:00:00Z",
              archived: true,
            },
          ]
        : sessions.map((session) => ({
            ...session,
            title: sessionTitleOverrides.get(session.id) ?? session.title,
          }));
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    return json({
      sessions:
        studyState === "empty"
          ? []
          : records.filter((session) =>
              session.title.toLowerCase().includes(query),
            ),
    });
  };

  // A busy study holds the reply mid-stream so Stop stays on screen.
  const busyChatStream: FixtureRoute = (request, url) =>
    url.pathname === "/api/chat" &&
    request.method === "POST" &&
    studyState === "busy"
      ? new Response(
          new ReadableStream({
            start(controller): void {
              for (const event of [
                { type: "start", messageId: "fixture-busy" },
                { type: "text-start", id: "text" },
                {
                  type: "text-delta",
                  id: "text",
                  delta: "Fixture response remains in progress.",
                },
              ])
                controller.enqueue(
                  new TextEncoder().encode(
                    `data: ${JSON.stringify(event)}\n\n`,
                  ),
                );
            },
          }),
          {
            headers: {
              "content-type": "text/event-stream",
              "x-vercel-ai-ui-message-stream": "v1",
            },
          },
        )
      : undefined;

  const chatUploads: FixtureRoute = (_request, url) =>
    url.pathname === "/api/chat/uploads"
      ? new Response("# Verdigris field notes\n", {
          headers: { "content-type": "text/markdown" },
        })
      : undefined;

  // Ask beside an entry opens the entry's own conversation.
  const chatContextSessions: FixtureRoute = (request, url) =>
    url.pathname === "/api/chat/context-sessions" && request.method === "POST"
      ? json({ conversationId: "web-context-ask" })
      : undefined;

  // As a brain without rooms answers.
  const rooms: FixtureRoute = (_request, url) =>
    url.pathname === "/studio/api/rooms"
      ? Response.json({ rooms: [], people: [], teams: [], invitations: [] })
      : undefined;
  const chatReaders: FixtureRoute = (_request, url) =>
    url.pathname === "/api/chat/sessions/sharing"
      ? json({
          sharing: null,
          readers: [{ id: "mira", name: "Mira Reyes", you: true }],
          owned: {
            held: 1,
            people: [
              { id: "noor", name: "Noor Reed", you: false },
              { id: "tomas", name: "Tomas Lund", you: false },
            ],
            groups: [],
          },
        })
      : undefined;

  const chatMessages: FixtureRoute = (_request, url) => {
    if (url.pathname !== "/api/chat/messages") return undefined;
    const id = url.searchParams.get("id");
    return json({
      messages:
        studyState === "empty"
          ? []
          : id === "web-context-ask"
            ? askMessages
            : id === "cards"
              ? cardMessages
              : id === "empty"
                ? []
                : messages,
    });
  };

  const studioShell: FixtureRoute = (request, url) =>
    url.pathname === "/chat" ||
    url.pathname === "/studio" ||
    url.pathname === "/studio/images" ||
    url.pathname.startsWith("/studio/entities/") ||
    url.pathname.startsWith("/studio/workspaces/")
      ? new Response(
          climateHtml(
            // Drafts save only where a flow saves (Ctrl+S), so captures do
            // not race a timer; the conflict flow turns it back on.
            renderEditorShellHtml({
              nonce: FIXTURE_NONCE,
              assetPath: `/studio/assets/${studio.manifest.entrypoints.script}`,
              stylesheetPath: `/studio/assets/${studio.manifest.entrypoints.stylesheet}`,
              basePath: "/studio",
              sessionHref: "/logout",
              dashboardHref: "/dashboard",
              brandName: "Rover Collective",
              principal: {
                id: "usr_mira",
                displayName: "Mira Reyes",
                role: "admin",
              },
              themeCSS: FIXTURE_THEMES[url.searchParams.get("theme") ?? ""],
            }).replace(
              "data-studio-root ",
              'data-studio-root data-studio-autosave="off" ',
            ),
            request,
          ),
          { headers: pageHeaders(studioShellPolicy(FIXTURE_NONCE)) },
        )
      : undefined;

  const studioAsset: FixtureRoute = async (_request, url) => {
    if (!url.pathname.startsWith("/studio/assets/")) return undefined;
    const publicPath = url.pathname.slice("/studio/assets/".length);
    const filePath = studio.manifest.assets[publicPath];
    if (!filePath) {
      return new Response("Not found", { status: 404 });
    }
    return new Response(await readFile(path.join(studio.directory, filePath)), {
      headers: {
        "content-type": filePath.endsWith(".map")
          ? "application/json"
          : filePath.endsWith(".css")
            ? "text/css"
            : "text/javascript",
      },
    });
  };

  const studioTypes: FixtureRoute = async (_request, url) => {
    if (url.pathname !== "/studio/api/types") return undefined;
    // Each type carries the hierarchy the real type list sends for it.
    const typeList = (
      state.reviewingSystem
        ? [
            ...types.filter(
              (item) =>
                !systemFixtures.has(item.entityType) &&
                item.entityType !== "settings",
            ),
            ...systemTypes,
          ]
        : state.showProjects
          ? [...types, cardType]
          : types
    ).map((item) => ({
      ...item,
      hierarchy: studioTypeHierarchy(item.entityType),
      // Refine surfaces: the collection's entries can be refined into one.
      ...(state.refining &&
        item.entityType === "posts" && {
          refinesInto: { entityType: "docs", label: "Refined note" },
        }),
    }));
    const overview = await context.workViews.overviewBadge();
    const administration = await context.administration.badge();
    return json({
      types: typeList,
      mediaCounts: { documents: 0, images: 3 },
      ...(state.showProjects
        ? {
            projectGrouping: "projects",
            groupings: [
              {
                key: "projects",
                field: "projects",
                label: "Projects",
                types: [
                  "action-item",
                  "note",
                  "decision",
                  "insight",
                  "opportunity",
                ],
              },
            ],
          }
        : {}),
      workspaces: [
        ...studioWorkspaces({
          overview,
          administration,
          remembering: state.remembering,
        }).map((w) =>
          state.showProjects && w["id"] === "action-board:board"
            ? {
                ...w,
                lifecycle: context.board.lifecycle,
                opens: context.board.opens,
              }
            : w,
        ),
        ...(state.showProjects
          ? [
              {
                id: "studio:projects",
                pluginId: "studio",
                label: "Projects",
                priority: 14,
                rendererName: "StudioProjects",
                permission: "trusted",
                section: "home",
                entityTypes: [],
                urlQuery: true,
              },
            ]
          : []),
      ],
    });
  };

  // The brain's confirmation for the picked entries; nothing is refined.
  const refine: FixtureRoute = (request, url) =>
    url.pathname === "/studio/api/refine" && request.method === "POST"
      ? json({
          status: "confirm",
          summary:
            "Generate one refined note? The originals will be kept as history.",
          approval: { confirmed: true, confirmationToken: "fixture" },
        })
      : undefined;

  const workspaceData = new Map<string, (url: URL) => Promise<unknown>>([
    ["studio:history", (): Promise<unknown> => context.workViews.history()],
    [
      "unified-inbox:inbox",
      (url): Promise<unknown> => context.workViews.inbox(workspaceQuery(url)),
    ],
    ["directory-sync:sync", (): Promise<unknown> => context.syncView()],
    [
      "action-board:board",
      (url): Promise<unknown> => context.board.load(workspaceQuery(url)),
    ],
    [
      "conversation-memory:memory",
      (url): Promise<unknown> => context.memory(workspaceQuery(url)),
    ],
    ["site-builder:site", (): Promise<unknown> => context.deliveryViews.site()],
    [
      "analytics:traffic",
      (url): Promise<unknown> => context.traffic(workspaceQuery(url)),
    ],
    [
      "content-pipeline:publishing",
      (): Promise<unknown> => context.deliveryViews.publishing(),
    ],
    [
      "admin:administration",
      (url): Promise<unknown> =>
        context.administration.read(workspaceQuery(url)),
    ],
  ]);
  const studioWorkspace: FixtureRoute = async (_request, url) => {
    const id = url.searchParams.get("id") ?? "";
    const read = workspaceData.get(id);
    if (url.pathname !== "/studio/api/workspace" || !read) return undefined;
    return json({
      workspace: {
        id,
        rendererName: "DeclarativeOperatorWorkspace",
        data: await read(url),
      },
    });
  };

  const account: FixtureRoute = (_request, url) => {
    return url.pathname === "/auth/account"
      ? json({ account: accountFixture(studyState) })
      : undefined;
  };

  const schema: FixtureRoute = (_request, url) => {
    if (url.pathname !== "/studio/api/schema") return undefined;
    const systemFixture = systemFixtureFor(url);
    return json(
      systemFixture
        ? {
            entityType: systemFixture.entityType,
            format: "frontmatter",
            isSingleton: systemFixture.isSingleton,
            hasBody: systemFixture.hasBody,
            fields: systemFixture.fields,
          }
        : postsSchema,
    );
  };

  const saveEntity: FixtureRoute = async (request, url) => {
    if (url.pathname !== "/studio/api/entities" || request.method !== "PUT")
      return undefined;
    // Saves only happen in the secondary-state scenarios: an emptied
    // title pins the validation error line (studio-invalid), any other
    // save pins the reconcile card (studio-conflict).
    const body = (await request.json()) as {
      entityType?: string;
      frontmatter?: { title?: string; [key: string]: unknown };
      body?: string;
    };
    if (body.entityType && systemFixtures.has(body.entityType)) {
      state.lastSystemSave = body;
      const voice = body.frontmatter?.["voice"];
      if (isRecord(voice) && voice["summary"] === "!!")
        return Response.json(
          {
            error: "Validation failed",
            issues: [
              { path: ["voice", "summary"], message: "Review this summary." },
            ],
          },
          { status: 400 },
        );
      return json({
        entityId: body.entityType,
        jobId: "system-save",
        skipped: true,
      });
    }
    if (body.frontmatter?.title?.includes("!!"))
      return Response.json(
        {
          error: "Validation failed",
          issues: [{ path: ["title"], message: "Title may not contain '!!'." }],
        },
        { status: 400 },
      );
    return Response.json(
      {
        error:
          "The entry changed after you opened it — directory sync imported a newer version of this entry.",
      },
      { status: 409 },
    );
  };

  const upload: FixtureRoute = async (request, url) => {
    if (url.pathname !== "/studio/api/upload") return undefined;
    const form = await request.formData();
    const file = form.get("file");
    if (file instanceof File && file.name === "retry-cover.png") {
      retryImageUploadFailed = !retryImageUploadFailed;
      return retryImageUploadFailed
        ? Response.json(
            { error: "Fixture upload interrupted" },
            { status: 503 },
          )
        : json({ entityId: "image/recovered-cover" });
    }
    // Hold the fixture at an observable in-flight boundary until its page
    // closes; teardown releases any request the browser did not abort.
    return new Promise<Response>((resolve) => {
      const release = (): void => {
        pendingUploadResponses.delete(release);
        resolve(json({ entityId: "image/verdigris-board" }));
      };
      pendingUploadResponses.add(release);
      request.signal.addEventListener("abort", release, { once: true });
    });
  };

  const listEntities: FixtureRoute = (_request, url) => {
    const hierarchyRequest = url.pathname === "/studio/api/hierarchy";
    if (!hierarchyRequest && url.pathname !== "/studio/api/entities")
      return undefined;
    const systemFixture = systemFixtureFor(url);
    if (systemFixture)
      return json(
        url.searchParams.has("id")
          ? { entity: systemFixture.entity }
          : {
              ...(hierarchyRequest ? { prefix: null, folders: [] } : {}),
              entities: [
                { ...systemFixture.entity, path: [systemFixture.entity.id] },
              ],
              total: 1,
            },
      );
    if (url.searchParams.get("type") === "series")
      return json(
        url.searchParams.has("id") && !hierarchyRequest
          ? { entity: seriesEntity }
          : {
              ...(hierarchyRequest ? { prefix: null, folders: [] } : {}),
              entities: seriesEntities.map((item) => ({
                ...item,
                path: [item.id],
              })),
              total: seriesEntities.length,
            },
      );
    if (!hierarchyRequest && url.searchParams.has("id"))
      return json({
        entity: {
          ...entity,
          ...(url.searchParams.get("id") === "archive-20" && {
            id: "archive-20",
            body: Array.from(
              { length: 100 },
              (_, index) =>
                `## Section ${index + 1}\n\nA passage from the archive.`,
            ).join("\n\n"),
          }),
          ...(state.fromOtherBrains && {
            fromBrains: ["atlas.example"],
            canClearFromBrains: true,
          }),
        },
      });
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 25);
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    const visibility = url.searchParams.get("visibility") ?? "all";
    const filtered = entities.filter(
      (item) =>
        item.frontmatter.title.toLowerCase().includes(query) &&
        (visibility === "all" || visibility === "public"),
    );
    if (url.searchParams.get("sort")?.endsWith("asc")) filtered.reverse();
    return json({
      ...(hierarchyRequest ? { prefix: null, folders: [] } : {}),
      // These fixtures have flat IDs; the real service owns hierarchy derivation.
      entities: filtered
        .slice(offset, offset + limit)
        .map((item) => ({ ...item, path: [item.id] })),
      total: filtered.length,
    });
  };

  const collectionMembers: FixtureRoute = (_request, url) =>
    url.pathname === "/studio/api/collection-members"
      ? json(seriesMembers)
      : undefined;

  // The fixture brain keeps no comments: entries open as they did.
  const comments: FixtureRoute = (_request, url) =>
    url.pathname === "/studio/api/comments"
      ? json({
          available: false,
          threads: [],
          proposals: [],
          me: "",
          admin: false,
        })
      : undefined;

  const home: FixtureRoute = async (_request, url) =>
    url.pathname === "/studio/api/home"
      ? json(await context.workViews.home())
      : undefined;

  const section: FixtureRoute = (_request, url) => {
    if (url.pathname !== "/studio/api/section") return undefined;
    const { id } = sectionQuerySchema.parse(
      Object.fromEntries(url.searchParams),
    );
    return json(sectionFixture(id));
  };

  const syncStatus: FixtureRoute = (_request, url) =>
    url.pathname === "/studio/api/sync-status"
      ? json({
          directorySync: {
            lastSync: "2026-07-11T16:32:00.000Z",
            watching: true,
          },
          git: {
            branch: "main",
            hasChanges: false,
            ahead: 0,
            behind: 0,
            lastCommit: "3bfa1e6",
            remote: "origin",
          },
        })
      : undefined;

  const fixtureSite: FixtureRoute = (_request, url) =>
    url.pathname === "/fixture-site/"
      ? new Response(
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Rover collective</title><style>
body{margin:0;font:16px/1.5 Georgia,serif;background:#f7f1e8;color:#1f1a33}
header{display:flex;justify-content:space-between;padding:28px 64px;font:600 15px system-ui,sans-serif}
.hero{padding:72px 64px 56px}.hero h1{font-size:64px;line-height:1.05;margin:0 0 18px;max-width:900px}
.hero p{font-size:22px;max-width:720px;margin:0;color:#4b4560}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:0 64px}
.cards div{height:220px;border-radius:14px;background:#e8dfd0}.cards div:first-child{background:#c96a35}
</style></head><body><header><span>Rover collective</span><span>Notes · Essays · About</span></header>
<section class="hero"><h1>Notes from the rhizome</h1><p>Field notes on calm software, slow publishing and the commons.</p></section>
<section class="cards"><div></div><div></div><div></div></section></body></html>`,
          { headers: { "content-type": "text/html; charset=utf-8" } },
        )
      : undefined;

  const consoleJump: FixtureRoute = (_request, url) =>
    url.pathname === "/api/console/jump" ? json({ groups: [] }) : undefined;

  // ⌘K in Studio: what a trusted member may run and open before anything is
  // typed; once something is, the entries it finds too, as a link picks them.
  const studioPalette: FixtureRoute = async (request, url) =>
    url.pathname === "/studio/api/palette" ||
    (url.pathname === "/studio/api/related-entries" &&
      "link" in (await request.clone().json()))
      ? json({
          groups: [
            ...(url.searchParams.get("q") ||
            url.pathname === "/studio/api/related-entries"
              ? [
                  {
                    id: "entries",
                    label: "Entries",
                    items: [
                      {
                        id: "post:field-notes",
                        title: "Field notes from the rhizome",
                        sub: "Post",
                        href: "/studio/entities/posts/field-notes",
                      },
                    ],
                  },
                ]
              : []),
            {
              id: "actions",
              label: "Actions",
              items: [
                {
                  id: "site-builder:site:build-preview",
                  title: "Build preview",
                  sub: "Site",
                  href: "/studio/workspaces/site-builder%3Asite",
                  run: {
                    workspaceId: "site-builder:site",
                    actionId: "build-preview",
                  },
                },
              ],
            },
            {
              id: "pages",
              label: "Pages",
              items: [
                {
                  id: "workspace:studio:overview",
                  title: "Home",
                  href: "/studio/workspaces/studio%3Aoverview",
                },
                {
                  id: "workspace:content-pipeline:publishing",
                  title: "Publish",
                  href: "/studio/workspaces/content-pipeline%3Apublishing",
                },
                { id: "chat", title: "Chat", href: "/chat" },
              ],
            },
          ],
        })
      : undefined;

  const appRoutes = studioAppRoutes("/studio", () => ({
    name: "Rover Collective",
    hasChat: true,
  }));
  const routes: readonly FixtureRoute[] = [
    (request, url): ReturnType<FixtureRoute> =>
      appRoutes.find((route) => route.path === url.pathname)?.handler(request),
    policyReport,
    fixtureImage,
    appearance,
    dashboard,
    ask,
    chatContinuity,
    chatSessions,
    busyChatStream,
    chatUploads,
    chatContextSessions,
    rooms,
    chatReaders,
    chatMessages,
    studioShell,
    studioAsset,
    studioImage,
    studioTypes,
    (_request, url): Response | undefined =>
      state.showProjects ? projectFixture(url) : undefined,
    refine,
    studioWorkspace,
    account,
    schema,
    saveEntity,
    upload,
    listEntities,
    collectionMembers,
    comments,
    home,
    section,
    syncStatus,
    consoleJump,
    fixtureSite,
    studioPalette,
  ];

  return {
    async fetch(request): Promise<Response> {
      const url = new URL(request.url);
      for (const route of routes) {
        const response = await route(request, url);
        if (response) return response;
      }
      return new Response("Not found", { status: 404 });
    },
    releasePendingUploads(): void {
      for (const release of pendingUploadResponses) release();
    },
  };
}
