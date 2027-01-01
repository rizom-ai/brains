import { installDomGlobals } from "@brains/test-utils";
import { describe, expect, test } from "bun:test";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { StudioApi, type EntityDetail } from "./api";
import type { EditorWorkflowState } from "./editor-workflow";
import { invalidateAfterWorkspaceAction, studioKeys } from "./queries";
import { readAgain, takesNewer, useLiveStudio } from "./use-live-studio";

const pages = [
  { id: "cards", entityTypes: ["action-item"] },
  { id: "traffic", entityTypes: [] },
];

function shown(): { client: QueryClient; old: () => string[] } {
  const client = new QueryClient();
  const keys = [
    studioKeys.workspace("cards"),
    studioKeys.workspace("traffic"),
    studioKeys.entity("action-item", "maps"),
    studioKeys.entity("action-item", "framer"),
    studioKeys.entities("note"),
  ];
  for (const key of keys) client.setQueryData(key, {});
  return {
    client,
    old: () =>
      keys
        .filter((key) => client.getQueryState(key)?.isInvalidated)
        .map((key) => key.slice(1, 4).join("/")),
  };
}

describe("a change in the brain", () => {
  test("is read again by the pages that show that kind of entry, and no other", async () => {
    const { client, old } = shown();
    await readAgain(
      client,
      {
        changes: [{ entityType: "action-item", entityId: "maps" }],
        missed: false,
      },
      pages,
    );
    expect(old()).toEqual([
      expect.stringContaining("workspace/cards"),
      "entity/action-item/maps",
    ]);
  });

  test("an access recheck refreshes collections without naming a private entry or moving the editor", async () => {
    const { client, old } = shown();
    await readAgain(
      client,
      { changes: [], missed: false, recheck: true },
      pages,
    );
    expect(old()).toEqual(["entities/note"]);
  });

  test("access changes retire group counts, including a late first read and cached Back pages", async () => {
    const client = new QueryClient();
    const key = ["studio", "groupings", 1, "projects"];
    const back = [...key, { value: "South quay" }];
    client.setQueryData(back, ["Harbor"]);
    const first = Promise.withResolvers<string[]>();
    let reads = 0;
    const stop = new QueryObserver(client, {
      queryKey: key,
      queryFn: async (): Promise<string[]> =>
        ++reads === 1 ? first.promise : [],
    }).subscribe(() => {});
    try {
      await readAgain(
        client,
        { changes: [], recheck: true, missed: false },
        pages,
      );
      first.resolve(["South quay"]);
      await first.promise;
      expect(reads).toBe(2);
      expect(client.getQueryData(key)).toEqual([]);
      expect(client.getQueryData(back)).toBeUndefined();
    } finally {
      stop();
      client.clear();
    }
  });

  test("an unnamed recheck reauthorises a mounted entry without reading other entries", async () => {
    const client = new QueryClient();
    const reads: string[] = [];
    const closed = studioKeys.entity("note", "closed");
    client.setQueryData(closed, "cached");
    const stop = new QueryObserver(client, {
      queryKey: studioKeys.entity("note", "open"),
      initialData: "cached",
      staleTime: Infinity,
      queryFn: async (): Promise<string> => {
        reads.push("open");
        return "current";
      },
    }).subscribe(() => {});
    try {
      await readAgain(
        client,
        { changes: [], missed: false, recheck: true },
        pages,
      );
      expect(reads).toEqual(["open"]);
      expect(client.getQueryState(closed)?.isInvalidated).toBe(false);
    } finally {
      stop();
      client.clear();
    }
  });

  test("note news retires the reusable layout without refreshing under an editor", async () => {
    const client = new QueryClient();
    const queryKey = studioKeys.schema("note");
    let reads = 0;
    const observer = new QueryObserver(client, {
      queryKey,
      staleTime: Infinity,
      queryFn: async (): Promise<number> => ++reads,
    });
    const stop = observer.subscribe(() => {});
    try {
      await observer.refetch();
      await readAgain(
        client,
        {
          changes: [{ entityType: "note", entityId: "edited" }],
          missed: false,
        },
        pages,
      );
      expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true);
      expect(reads).toBe(1);
    } finally {
      stop();
      client.clear();
    }
  });

  test("an action and its notification read once, without swallowing a later edit", async () => {
    const { client } = shown();
    let reads = 0;
    const query = new QueryObserver(client, {
      queryKey: studioKeys.workspace("cards"),
      staleTime: Infinity,
      queryFn: async (): Promise<number> => ++reads,
    });
    const stop = query.subscribe(() => {});
    const update = (): Promise<void> =>
      readAgain(
        client,
        {
          changes: [{ entityType: "action-item", entityId: "maps" }],
          missed: false,
        },
        pages,
      );
    try {
      await Promise.all([
        update(),
        invalidateAfterWorkspaceAction(client, "cards"),
      ]);
      expect(reads).toBe(1);
      await update();
      expect(reads).toBe(2);
    } finally {
      stop();
      client.clear();
    }
  });

  test("makes everything old when it is not known what was missed", async () => {
    const { client, old } = shown();
    await readAgain(client, { changes: [], missed: true }, pages);
    expect(old()).toHaveLength(5);
  });
});

describe("the open entry", () => {
  const entity: EntityDetail = {
    id: "maps",
    entityType: "note",
    frontmatter: { title: "Maps" },
    body: "Three maps.",
    contentHash: "one",
    created: "2026-07-14T08:00:00.000Z",
    updated: "2026-07-14T09:00:00.000Z",
  };
  const open: EditorWorkflowState = {
    mode: { kind: "edit", entity },
    draft: { title: "Maps" },
    body: "Three maps.",
    save: { kind: "idle" },
    deleteOpen: false,
  };
  const newer = { ...entity, contentHash: "two", body: "Four maps." };

  test("is shown as it is now", () => {
    expect(takesNewer(open, newer)).toBe(true);
    expect(takesNewer(open, entity)).toBe(false);
    expect(takesNewer(open, { ...newer, id: "framer" })).toBe(false);
  });

  test("never loses words that are not saved", () => {
    expect(takesNewer({ ...open, body: "Three maps, and" }, newer)).toBe(false);
    expect(takesNewer({ ...open, save: { kind: "saving" } }, newer)).toBe(
      false,
    );
  });
});

describe("following what changes", () => {
  /** How often the brain is asked in a tenth of a second, given one answer to everything. */
  async function asked(answer: unknown): Promise<number> {
    const window = new Window({ url: "http://localhost/studio" });
    const restore = installDomGlobals(window);
    let count = 0;
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (): Promise<Response> => {
        count += 1;
        // Past this the loop would never let the test end.
        if (count > 500) return new Promise<Response>(() => {});
        return Response.json(answer);
      },
    });
    const Follow = (): null => {
      useLiveStudio(api, pages);
      return null;
    };
    const root = createRoot(
      document.body.appendChild(document.createElement("div")),
    );
    try {
      await act(async () =>
        root.render(
          createElement(
            QueryClientProvider,
            { client: new QueryClient() },
            createElement(Follow),
          ),
        ),
      );
      await act(async () => {
        await new Promise((done) => setTimeout(done, 100));
      });
      return count;
    } finally {
      await act(async () => root.unmount());
      restore();
      await window.happyDOM.close();
    }
  }

  test("asks once, then waits, when the answer is not one it can read", async () => {
    expect(await asked({})).toBe(1);
  });

  test("leaves a pause between answers, however fast they come", async () => {
    expect(
      await asked({ seen: "feed:1", changes: [], missed: false }),
    ).toBeLessThan(3);
  });
});
