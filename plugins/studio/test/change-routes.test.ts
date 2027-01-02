import { expect, test } from "bun:test";
import type { EntitySharingTarget } from "@brains/contracts";
import { shuttingDownChannel } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createTestEntity } from "@brains/entity-service/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { entryNewsSchema } from "../src/change-contract";
import { ChangeFeed } from "../src/change-feed";
import { createEditorRoutes } from "../src/editor-routes";
import type { StudioContext } from "../src/studio-context";
import {
  apiRequest,
  createEditorTestShell,
  createSessionCookie,
  findRoute,
  registerPlugin,
} from "./editor-api-fixture";
import { studioContextOn } from "./studio-plugins";

async function newsFor(
  level: "public" | "trusted" | "admin" | undefined,
  tell: (feed: ChangeFeed) => void,
  keptFor: readonly EntitySharingTarget[] = [],
): Promise<{ status: number; ids: string[]; recheck?: boolean }> {
  const shell = createMockShell();
  const base = await studioContextOn(shell);
  const stored: Record<string, "shared" | "restricted"> = {
    "team-note": "shared",
    "admin-note": "restricted",
  };
  const getEntityRaw: unknown = async (request: {
    id: string;
    visibilityScope: string;
    keptTargets?: typeof keptFor;
  }) => {
    const visibility = stored[request.id];
    return visibility === "shared" ||
      (visibility &&
        (request.visibilityScope === "restricted" ||
          request.keptTargets?.some(({ entityId }) => entityId === request.id)))
      ? { id: request.id, entityType: "note", visibility }
      : null;
  };
  const entityService: StudioContext["entityService"] = Object.assign(
    Object.create(base.entityService),
    {},
  );
  Object.defineProperties(entityService, {
    getEntityTypes: { value: () => ["note"] },
    getEntityRaw: { value: getEntityRaw },
  });
  const sharing = base.entitySharing();
  const context: StudioContext = {
    ...base,
    entityService,
    entitySharing: () => ({
      ...sharing,
      keptTargets: async () => [...keptFor],
      kept: async (_person, { entityType, id }) =>
        keptFor.some(({ entityId }) => entityId === id)
          ? {
              entity: createTestEntity(entityType, {
                id,
                visibility: "restricted",
              }),
              groups: [{ groupId: "crew", name: "Crew" }],
            }
          : null,
    }),
  };
  const feed = new ChangeFeed();
  const { seen } = await feed.wait(undefined, 1);
  tell(feed);
  const route = createEditorRoutes({
    routePath: "/studio",
    changes: feed,
    getContext: () => context,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
    resolveAuthPrincipal: async () =>
      level && {
        userId: "noor",
        personId: "person",
        displayName: "Noor Reed",
        role: level,
        status: "active",
        permissionLevel: level,
        isAnchor: false,
      },
  }).find(({ path }) => path === "/studio/api/changes");
  if (!route) throw new Error("No route for changes");
  const response = await route.handler(
    new Request(`https://example.com/studio/api/changes?seen=${seen}`),
  );
  const body: { changes?: { entityId: string }[]; recheck?: boolean } =
    await response.json();
  return {
    status: response.status,
    ...(body.recheck && { recheck: true }),
    ids: (body.changes ?? []).map(({ entityId }) => entityId),
  };
}

const both = (feed: ChangeFeed): void => {
  feed.tell({ entityType: "note", entityId: "team-note" });
  feed.tell({ entityType: "note", entityId: "admin-note" });
};

test("a person hears of the entries they can read, and of no other", async () => {
  expect(await newsFor("trusted", both)).toEqual({
    status: 200,
    ids: ["team-note"],
    recheck: true,
  });
  expect((await newsFor("admin", both)).ids).toEqual([
    "team-note",
    "admin-note",
  ]);
});

test("a member hears of an entry kept for their group", async () => {
  const kept = [
    {
      entityType: "note",
      entityId: "admin-note",
      sharingKey: crypto.randomUUID(),
    },
  ];
  expect((await newsFor("trusted", both, kept)).ids).toEqual([
    "team-note",
    "admin-note",
  ]);
});

test("a deleted entry is told to those who could read it", async () => {
  const gone = (feed: ChangeFeed): void =>
    feed.tell({
      entityType: "note",
      entityId: "gone",
      deletedAt: "restricted",
    });
  expect((await newsFor("trusted", gone)).ids).toEqual([]);
  expect((await newsFor("admin", gone)).ids).toEqual(["gone"]);
});

test("whoever is not signed in, or only visits, hears nothing", async () => {
  expect((await newsFor(undefined, both)).status).toBe(401);
  expect((await newsFor("public", both)).status).toBe(403);
});

test("an open page is answered at once when the brain is stopping", async () => {
  const shell = createEditorTestShell();
  const cookie = await createSessionCookie(shell);
  const plugin = await registerPlugin(shell);
  const ask = async (query: string): Promise<unknown> =>
    (
      await findRoute(plugin, "/studio/api/changes").handler(
        apiRequest(`/studio/api/changes${query}`, { cookie }),
      )
    ).json();
  const { seen } = entryNewsSchema.parse(await ask(""));
  const waiting = ask(`?seen=${seen}`);

  await shell.getMessageBus().send({
    type: shuttingDownChannel.name,
    payload: { timestamp: new Date().toISOString() },
    sender: "shell",
    broadcast: true,
  });

  expect(await waiting).toMatchObject({ seen, changes: [], missed: false });
});
