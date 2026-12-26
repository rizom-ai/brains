import { expect, test } from "bun:test";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { ChangeFeed } from "../src/change-feed";
import { createEditorRoutes } from "../src/editor-routes";
import type { StudioContext } from "../src/studio-context";
import { studioContextOn } from "./studio-plugins";

async function newsFor(
  level: "public" | "trusted" | "admin" | undefined,
  tell: (feed: ChangeFeed) => void,
): Promise<{ status: number; ids: string[] }> {
  const shell = createMockShell();
  const base = await studioContextOn(shell);
  const stored: Record<string, "shared" | "restricted"> = {
    "team-note": "shared",
    "admin-note": "restricted",
  };
  const getEntityRaw: unknown = async (request: {
    id: string;
    visibilityScope: string;
  }) => {
    const visibility = stored[request.id];
    return visibility === "shared" ||
      (visibility && request.visibilityScope === "restricted")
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
  const context: StudioContext = { ...base, entityService };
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
  const body: { changes?: { entityId: string }[] } = await response.json();
  return {
    status: response.status,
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
  });
  expect((await newsFor("admin", both)).ids).toEqual([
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
