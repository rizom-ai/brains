import { describe, expect, it } from "bun:test";
import { waitUntil } from "@brains/test-utils";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import { QueryObserver, type QueryObserverResult } from "@tanstack/react-query";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  StudioApi,
  type EntityDetail,
  type DestinationInput,
  type EntitySummary,
  type EntityPage,
  type EntityTypeInfo,
  type SyncStatus,
  type TypeSchema,
} from "./api";
import { createEditorDocument } from "./editor-document";
import { createStudioQueryClient } from "./query-client";
import {
  agentTargetsQueryOptions,
  destinationQueryOptions,
  studioKeys,
  entityDetailQueryOptions,
  entityListQueryOptions,
  entitySchemaQueryOptions,
  invalidateAfterUpload,
  invalidateAfterWorkspaceAction,
  invalidateProjectPickup,
  navigationQueryOptions,
  syncStatusQueryOptions,
  workspaceQueryOptions,
} from "./queries";
import { studioTypeHierarchy } from "../../src/config";

it("keys destination previews by all authoring inputs without reusing a previous destination", async () => {
  const input: DestinationInput = {
    entityType: "note",
    idPath: ["book", "intro"],
    frontmatter: {},
    body: "Source",
  };
  stubFetch(async (_url, options) => {
    expect(JSON.parse(String(options.body))).toEqual(input);
    return Response.json({
      idPath: input.idPath,
      entityId: "book:intro",
      entityLeaf: { start: 5, end: 10 },
      filePath: null,
      fileLeaf: null,
    });
  });
  const client = createStudioQueryClient();
  try {
    const options = destinationQueryOptions(studioApi, input);
    expect(options.placeholderData).toBeUndefined();
    expect(destinationQueryOptions(studioApi, null).enabled).toBe(false);
    expect(studioKeys.destination(input)).not.toEqual(
      studioKeys.destination({ ...input, idPath: ["other", "intro"] }),
    );
    expect(studioKeys.destination(input)).not.toEqual(
      studioKeys.destination({ ...input, frontmatter: { format: "png" } }),
    );
    expect((await client.fetchQuery(options)).entityId).toBe("book:intro");
  } finally {
    client.clear();
  }
});

// The functions under test are handed a client built on delegatingFetch,
// which reads the per-test handler at call time, so the global fetch is never
// touched and there is nothing to restore.
type StubHandler = (url: string, options: RequestInit) => Promise<Response>;
let fetchFn: FetchLike = () =>
  Promise.reject(new Error("fetch called without a stub"));
const delegatingFetch: FetchLike = (input, init) => fetchFn(input, init);
const studioApi = new StudioApi({
  basePath: "/studio",
  fetch: delegatingFetch,
});

function stubFetch(handler: StubHandler): void {
  fetchFn = (input, init): Promise<Response> =>
    handler(String(input), init ?? {});
}

function entity(title: string): EntitySummary {
  return {
    id: "field-notes",
    entityType: "post",
    frontmatter: { title },
    updated: "2026-07-14T09:00:00.000Z",
  };
}

function entitiesResponse(entities: EntitySummary[]): Response {
  return Response.json({ entities, total: entities.length });
}

function entityType(entityType: string): EntityTypeInfo {
  return {
    entityType,
    classification: "content",
    label: entityType === "post" ? "Posts" : "Notes",
    singularLabel: entityType === "post" ? "Post" : "Note",
    isSingleton: false,
    hasBody: true,
    count: 1,
    hierarchy: studioTypeHierarchy(entityType),
    capabilities: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: true,
      canPublish: true,
      canAssist: true,
    },
  };
}

function syncStatus(lastCommit: string | null): SyncStatus {
  return {
    directorySync: { lastSync: "2026-07-14T09:00:00.000Z", watching: true },
    git: {
      branch: "main",
      hasChanges: false,
      ahead: 0,
      behind: 0,
      lastCommit,
      remote: "origin",
    },
  };
}

function entitySchema(entityType: string): TypeSchema {
  return {
    entityType,
    format: "frontmatter",
    isSingleton: false,
    hasBody: true,
    fields: [{ name: "title", label: "Title", widget: "string" }],
  };
}

function entityDetail(title: string, contentHash: string): EntityDetail {
  return {
    ...entity(title),
    body: "Body text",
    contentHash,
    created: "2026-07-14T08:00:00.000Z",
  };
}

function waitForResult<TQueryKey extends readonly unknown[]>(
  observer: QueryObserver<EntityPage, Error, EntityPage, EntityPage, TQueryKey>,
  predicate: (result: QueryObserverResult<EntityPage, Error>) => boolean,
): Promise<QueryObserverResult<EntityPage, Error>> {
  return new Promise((resolve) => {
    const unsubscribe = observer.subscribe((result) => {
      if (!predicate(result)) return;
      unsubscribe();
      resolve(result);
    });
  });
}

describe("Studio navigation query", () => {
  it("loads entity types and optional workspaces through one stable request", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({
        types: [entityType("post")],
        workspaces: [
          {
            id: "publishing",
            pluginId: "content-pipeline",
            label: "Publishing",
            rendererName: "DeclarativeOperatorWorkspace",
            priority: 40,
            entityTypes: ["post"],
          },
        ],
      });
    });
    const client = createStudioQueryClient();
    const options = navigationQueryOptions(studioApi);

    const [first, second] = await Promise.all([
      client.fetchQuery(options),
      client.fetchQuery(options),
    ]);

    expect(studioKeys.navigation()).toEqual(["studio", "navigation"]);
    expect(first.types).toEqual([entityType("post")]);
    expect(first.workspaces).toHaveLength(1);
    expect(second).toBe(first);
    expect(requests).toBe(1);
    client.clear();
  });

  it("surfaces a navigation error without retrying", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({ error: "Types unavailable" }, { status: 503 });
    });
    const client = createStudioQueryClient();

    let caught: unknown;
    try {
      await client.fetchQuery(navigationQueryOptions(studioApi));
    } catch (error: unknown) {
      caught = error;
    }

    if (!(caught instanceof Error)) throw caught;
    expect(caught.message).toBe("Types unavailable");
    expect(requests).toBe(1);
    client.clear();
  });
});

describe("Studio workspace query", () => {
  it("deduplicates one workspace snapshot request", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({
        workspace: {
          id: "publishing",
          rendererName: "DeclarativeOperatorWorkspace",
          data: {
            view: {
              title: "Publishing desk",
              blocks: [
                {
                  type: "stats",
                  items: [{ label: "Queued", value: 1 }],
                },
              ],
            },
          },
        },
      });
    });
    const client = createStudioQueryClient();
    const options = workspaceQueryOptions(studioApi, "publishing");

    const [first, second] = await Promise.all([
      client.fetchQuery(options),
      client.fetchQuery(options),
    ]);

    expect(studioKeys.workspace("publishing")).toEqual([
      "studio",
      "workspace",
      "publishing",
      {},
    ]);
    expect(first.data.view.title).toBe("Publishing desk");
    expect(second).toBe(first);
    expect(requests).toBe(1);
    client.clear();
  });

  it("keys and requests server-filtered workspace pages independently", async () => {
    const requestedUrls: string[] = [];
    stubFetch(async (input) => {
      requestedUrls.push(String(input));
      return Response.json({
        workspace: {
          id: "inbox",
          rendererName: "DeclarativeOperatorWorkspace",
          data: {
            view: { title: "Inbox", blocks: [] },
          },
        },
      });
    });
    const query = {
      sourceId: "mail-items",
      urgency: "high",
      offset: 50,
      limit: 50,
    } as const;
    const client = createStudioQueryClient();

    await client.fetchQuery(workspaceQueryOptions(studioApi, "inbox", query));

    expect(studioKeys.workspace("inbox", query)).toEqual([
      "studio",
      "workspace",
      "inbox",
      query,
    ]);
    expect(requestedUrls[0]).toBe(
      "/studio/api/workspace?id=inbox&sourceId=mail-items&urgency=high&offset=50&limit=50",
    );
    client.clear();
  });
});

describe("Studio workspace refresh", () => {
  /** Serves a workspace and counts how often it is asked for. */
  function served(refreshAfterMs?: number): { requests: () => number } {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({
        workspace: {
          id: "matrix",
          rendererName: "DeclarativeOperatorWorkspace",
          data: {
            view: { title: "Matrix", blocks: [] },
            ...(refreshAfterMs === undefined ? {} : { refreshAfterMs }),
          },
        },
      });
    });
    return { requests: (): number => requests };
  }

  it("keeps asking a workspace that refreshes, also when the answer stays the same", async () => {
    const { requests } = served(10);
    const client = createStudioQueryClient();
    const observer = new QueryObserver(
      client,
      workspaceQueryOptions(studioApi, "matrix"),
    );
    const stop = observer.subscribe(() => undefined);
    await waitUntil(() => requests() > 3, "the workspace to be asked again");
    stop();
    client.clear();
  });

  it("asks once for a workspace that declares no refresh", async () => {
    const { requests } = served();
    const client = createStudioQueryClient();
    const observer = new QueryObserver(
      client,
      workspaceQueryOptions(studioApi, "matrix"),
    );
    const stop = observer.subscribe(() => undefined);
    await Bun.sleep(100);
    stop();
    client.clear();

    expect(requests()).toBe(1);
  });
});

describe("Studio workspace invalidation", () => {
  it("refreshes declared Library types after workspace actions without touching unrelated lists", async () => {
    const client = createStudioQueryClient();
    client.setQueryData(studioKeys.navigation(), {
      workspaces: [
        {
          id: "fixture:work",
          lifecycle: {
            entityType: "story",
            libraryViews: { version: 1, board: true },
          },
        },
        { id: "fixture:board", lifecycle: { entityType: "task" } },
      ],
    });
    const keys = [
      studioKeys.entities("story"),
      [...studioKeys.entities("story"), "library-view", "user", "fixture:work"],
      studioKeys.entities("note"),
    ];
    for (const key of keys) client.setQueryData(key, {});
    await invalidateAfterWorkspaceAction(client, "fixture:work");
    expect(keys.map((key) => client.getQueryState(key)?.isInvalidated)).toEqual(
      [true, true, false],
    );
    // A kind whose list is its own page is still listed elsewhere, as in a project.
    client.setQueryData(studioKeys.entities("task"), {});
    await invalidateAfterWorkspaceAction(client, "fixture:board");
    expect(
      client.getQueryState(studioKeys.entities("task"))?.isInvalidated,
    ).toBe(true);
  });
  it("refreshes the project, Board, agenda and Memory together after a room pickup or Undo", async () => {
    const client = createStudioQueryClient();
    const affected = [
      ["studio", "project-home", "me", "brief"],
      ...[
        "action-board:board",
        "conversation-memory:memory",
        "opportunity-agenda:opportunities",
      ].map((id) => studioKeys.workspace(id, { project: "Harbor + Fair #2" })),
    ];
    for (const key of affected) client.setQueryData(key, { before: true });
    await invalidateProjectPickup(client);
    for (const key of affected)
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });
  it("refreshes opportunity pickup counts after a Board action without flushing unrelated workspaces", async () => {
    const client = createStudioQueryClient();
    const agenda = studioKeys.workspace("opportunity-agenda:opportunities", {
      show: "decide",
    });
    const other = studioKeys.workspace("review");
    client.setQueryData(agenda, { count: 1 });
    client.setQueryData(other, { count: 1 });
    await invalidateAfterWorkspaceAction(client, "action-board:board");
    expect(client.getQueryState(agenda)?.isInvalidated).toBe(true);
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
  });
  it("reads the projects again after a Board action, and after no other", async () => {
    const client = createStudioQueryClient();
    const projects = ["studio", "project-home", "usr_ada", "projects"];
    client.setQueryData(projects, []);
    await invalidateAfterWorkspaceAction(client, "publishing");
    expect(client.getQueryState(projects)?.isInvalidated).toBe(false);
    await invalidateAfterWorkspaceAction(client, "action-board:board");
    expect(client.getQueryState(projects)?.isInvalidated).toBe(true);
  });
  it("invalidates the acted-on workspace scope and the badge-carrying navigation", async () => {
    const client = createStudioQueryClient();
    client.setQueryData(studioKeys.workspace("publishing"), { data: "before" });
    client.setQueryData(
      studioKeys.workspace("publishing", { offset: 50, limit: 50 }),
      { data: "page two" },
    );
    client.setQueryData(studioKeys.workspace("review"), { data: "untouched" });
    client.setQueryData(studioKeys.navigation(), { types: [], workspaces: [] });

    await invalidateAfterWorkspaceAction(client, "publishing");

    expect(
      client.getQueryState(studioKeys.workspace("publishing"))?.isInvalidated,
    ).toBe(true);
    expect(
      client.getQueryState(
        studioKeys.workspace("publishing", { offset: 50, limit: 50 }),
      )?.isInvalidated,
    ).toBe(true);
    expect(
      client.getQueryState(studioKeys.workspace("review"))?.isInvalidated,
    ).toBe(false);
    expect(client.getQueryState(studioKeys.navigation())?.isInvalidated).toBe(
      true,
    );
    client.clear();
  });
});

describe("Studio upload invalidation", () => {
  it("invalidates only image entities, type counts, and sync status", async () => {
    const client = createStudioQueryClient();
    client.setQueryData(studioKeys.entities("image"), []);
    client.setQueryData(studioKeys.entities("post"), []);
    client.setQueryData(studioKeys.navigation(), {
      types: [entityType("image")],
      workspaces: [],
    });
    client.setQueryData(studioKeys.syncStatus(), syncStatus("abc123"));

    await invalidateAfterUpload(client);

    expect(
      client.getQueryState(studioKeys.entities("image"))?.isInvalidated,
    ).toBe(true);
    expect(client.getQueryState(studioKeys.navigation())?.isInvalidated).toBe(
      true,
    );
    expect(client.getQueryState(studioKeys.syncStatus())?.isInvalidated).toBe(
      true,
    );
    expect(
      client.getQueryState(studioKeys.entities("post"))?.isInvalidated,
    ).toBe(false);
    client.clear();
  });
});

describe("Studio agent-targets query", () => {
  it("loads approved targets once through its own cache entry", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({
        agents: [{ id: "reviewer", label: "Reviewer" }],
      });
    });
    const client = createStudioQueryClient();

    const first = await client.fetchQuery(
      agentTargetsQueryOptions(studioApi, "post", "post-1"),
    );
    const second = client.getQueryData(
      studioKeys.agentTargets("post", "post-1"),
    );

    expect(studioKeys.agentTargets("post", "post-1")).toEqual([
      "studio",
      "agent-targets",
      "post",
      "post-1",
    ]);
    expect(first).toEqual([{ id: "reviewer", label: "Reviewer" }]);
    expect(second).toEqual(first);
    expect(requests).toBe(1);
    client.clear();
  });

  it("does not retry when optional agent discovery is unavailable", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({ error: "A2A unavailable" }, { status: 503 });
    });
    const client = createStudioQueryClient();

    try {
      await client.fetchQuery(
        agentTargetsQueryOptions(studioApi, "post", "post-1"),
      );
    } catch {
      // The app treats absent query data as an empty optional target list.
    }

    expect(
      client.getQueryData(studioKeys.agentTargets("post", "post-1")),
    ).toBeUndefined();
    expect(requests).toBe(1);
    client.clear();
  });
});

describe("Studio sync-status query", () => {
  it("polls by invalidating one active cache entry", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json(syncStatus(requests === 1 ? "abc123" : "def456"));
    });
    const client = createStudioQueryClient();
    const observer = new QueryObserver(
      client,
      syncStatusQueryOptions(studioApi),
    );
    let resolveInitial: (() => void) | undefined;
    let resolveRefreshed: (() => void) | undefined;
    const initial = new Promise<void>((resolve) => {
      resolveInitial = resolve;
    });
    const refreshed = new Promise<void>((resolve) => {
      resolveRefreshed = resolve;
    });
    const unsubscribe = observer.subscribe((result) => {
      if (result.data?.git?.lastCommit === "abc123") resolveInitial?.();
      if (result.data?.git?.lastCommit === "def456") resolveRefreshed?.();
    });
    await initial;

    await client.invalidateQueries({ queryKey: studioKeys.syncStatus() });
    await refreshed;

    expect(studioKeys.syncStatus()).toEqual(["studio", "sync-status"]);
    expect(observer.getCurrentResult().data?.git?.lastCommit).toBe("def456");
    expect(requests).toBe(2);
    unsubscribe();
    client.clear();
  });
});

describe("Studio entity-schema query", () => {
  it("scopes schemas by type and avoids a duplicate observer request", async () => {
    const requestedUrls: string[] = [];
    stubFetch(async (url) => {
      requestedUrls.push(url);
      const type = new URL(url, "https://studio.test").searchParams.get("type");
      return Response.json(entitySchema(type ?? "unknown"));
    });
    const client = createStudioQueryClient();
    const postOptions = entitySchemaQueryOptions(studioApi, "post");

    await client.fetchQuery({ ...postOptions, staleTime: 0 });
    const observer = new QueryObserver(client, postOptions);
    const unsubscribe = observer.subscribe(() => {});
    await client.fetchQuery({
      ...entitySchemaQueryOptions(studioApi, "note"),
      staleTime: 0,
    });

    expect(studioKeys.schema("post")).toEqual([
      "studio",
      "schema",
      "post",
      null,
      null,
    ]);
    expect(studioKeys.schema("note", null, "alice")).not.toEqual(
      studioKeys.schema("note", null, "bob"),
    );
    expect(observer.getCurrentResult().data?.entityType).toBe("post");
    expect(requestedUrls).toEqual([
      "/studio/api/schema?type=post",
      "/studio/api/schema?type=note",
    ]);
    unsubscribe();
    client.clear();
  });
});

describe("Studio entity-detail query", () => {
  it("loads explicitly once before mounting its cache observer", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json({ entity: entityDetail("Field notes", "hash-1") });
    });
    const client = createStudioQueryClient();
    const options = entityDetailQueryOptions(studioApi, "post", "field-notes");

    await client.fetchQuery({ ...options, staleTime: 0 });
    const observer = new QueryObserver(client, options);
    const unsubscribe = observer.subscribe(() => {});
    await Promise.resolve();

    expect(observer.getCurrentResult().data?.contentHash).toBe("hash-1");
    expect(requests).toBe(1);
    unsubscribe();
    client.clear();
  });

  it("keeps the mutable draft pinned when the server cache changes", () => {
    const client = createStudioQueryClient();
    const original = entityDetail("Original title", "hash-1");
    const document = createEditorDocument(original);
    client.setQueryData(studioKeys.entity("post", "field-notes"), original);

    client.setQueryData(
      studioKeys.entity("post", "field-notes"),
      entityDetail("Changed elsewhere", "hash-2"),
    );

    expect(document.entity.contentHash).toBe("hash-1");
    expect(document.draft["title"]).toBe("Original title");
    expect(document.draft).not.toBe(original.frontmatter);
    client.clear();
  });
});

describe("Studio entity-list query", () => {
  it("uses a stable type scope with independent page keys", () => {
    expect(studioKeys.entities("post")).toEqual(["studio", "entities", "post"]);
    expect(studioKeys.entities("note")).toEqual(["studio", "entities", "note"]);
    const query = studioCollectionQuerySchema.parse({
      offset: 10,
      limit: 10,
      q: "notes",
    });
    expect(studioKeys.entityPage("post", query)).toEqual([
      "studio",
      "entities",
      "post",
      query,
    ]);
    expect(studioKeys.entityPage("post", query)).not.toEqual(
      studioKeys.entityPage("post", { ...query, visibility: "restricted" }),
    );
  });

  it("deduplicates the mounted query and initialization read", async () => {
    const requestedUrls: string[] = [];
    stubFetch(async (url) => {
      requestedUrls.push(url);
      return entitiesResponse([entity("Notes from the rhizome")]);
    });
    const client = createStudioQueryClient();
    const options = entityListQueryOptions(studioApi, "post");
    const observer = new QueryObserver(client, options);
    const statuses: string[] = [];
    const unsubscribe = observer.subscribe((result) => {
      statuses.push(result.status);
    });

    const initialized = await client.ensureQueryData(options);

    expect(initialized.entities).toHaveLength(1);
    expect(initialized.total).toBe(1);
    expect(statuses).toContain("pending");
    expect(observer.getCurrentResult().status).toBe("success");
    expect(requestedUrls).toEqual([
      "/studio/api/hierarchy?type=post&offset=0&limit=25",
    ]);
    unsubscribe();
    client.clear();
  });

  it("surfaces an entity-list error without retrying", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return Response.json(
        { error: "Entity list unavailable" },
        { status: 503 },
      );
    });
    const client = createStudioQueryClient();
    const observer = new QueryObserver(
      client,
      entityListQueryOptions(studioApi, "post"),
    );
    const resultPromise = waitForResult(
      observer,
      (result) => result.status === "error",
    );

    const result = await resultPromise;

    expect(result.error?.message).toBe("Entity list unavailable");
    expect(requests).toBe(1);
    client.clear();
  });

  it("refetches one active list after targeted invalidation", async () => {
    let requests = 0;
    stubFetch(async () => {
      requests += 1;
      return entitiesResponse([
        entity(requests === 1 ? "Before mutation" : "After mutation"),
      ]);
    });
    const client = createStudioQueryClient();
    const observer = new QueryObserver(
      client,
      entityListQueryOptions(studioApi, "post"),
    );
    let resolveFirst: (() => void) | undefined;
    let resolveRefreshed:
      ((result: QueryObserverResult<EntityPage, Error>) => void) | undefined;
    const firstResult = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });
    const refreshedResult = new Promise<QueryObserverResult<EntityPage, Error>>(
      (resolve) => {
        resolveRefreshed = resolve;
      },
    );
    const unsubscribe = observer.subscribe((result) => {
      const title = result.data?.entities[0]?.frontmatter["title"];
      if (title === "Before mutation") resolveFirst?.();
      if (title === "After mutation") resolveRefreshed?.(result);
    });
    await firstResult;

    await client.invalidateQueries({ queryKey: studioKeys.entities("post") });
    const refreshed = await refreshedResult;

    expect(refreshed.data?.entities[0]?.frontmatter["title"]).toBe(
      "After mutation",
    );
    expect(requests).toBe(2);
    unsubscribe();
    client.clear();
  });
});
