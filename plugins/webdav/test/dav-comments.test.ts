import { describe, expect, it } from "bun:test";
import type {
  CommentAction,
  CommentPerson,
  CommentThread,
} from "@brains/contracts";
import { doc, drive, hrefs, type As } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const SYNC = { "x-brain-sync": "1" };
const laptop: As = { user: "laptop" };
const person: CommentPerson = {
  userId: "laptop",
  displayName: "laptop",
  permissionLevel: "trusted",
};
const passage = { quote: "Body of Tea", before: "", after: "" };

const thread: CommentThread = {
  id: "post-tea-1",
  entityType: "post",
  entityId: "tea",
  passage,
  created: "2026-11-20T09:00:00.000Z",
  remarks: [
    {
      by: "laptop",
      name: "laptop",
      at: "2026-11-20T09:00:00.000Z",
      text: "Which tea?",
    },
  ],
};

function library(): FakeBrain {
  const brain = fakeBrain(
    [
      entity("note", "readme", { content: doc("Readme") }),
      entity("post", "tea", { content: doc("Tea") }),
      entity("post", "board-only", {
        content: doc("Board"),
        visibility: "restricted",
      }),
      entity("comment", "post-tea-1", {
        content: doc("Which tea?"),
        visibility: "shared",
      }),
    ],
    ["note", "post", "conflict", "comment"],
  );
  brain.threads = [thread];
  return brain;
}

const list = (path: string): string =>
  `/dav/.brain/comments?path=${encodeURIComponent(path)}`;

const act = (body: unknown): { body: string; headers: typeof SYNC } => ({
  body: JSON.stringify(body),
  headers: SYNC,
});

/**
 * A sync client's person reads what was said about the passages of the
 * entry a file is, and says something themselves. The drive names the entry
 * and the person; whatever keeps comments decides who may.
 */
describe("reading the comments on the entry a file is", () => {
  it("asks for the entry's threads as the person, and answers them", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("GET", list("post/tea.md"), {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ threads: [thread], proposals: [] });
    expect(brain.commentsListed).toEqual([
      { entityType: "post", entityId: "tea", person },
    ]);
  });

  it("answers none for a path that names no entry the person may see", async () => {
    const brain = library();
    const dav = drive(brain);

    const none = await dav("GET", list("post/nothing.md"), {
      as: laptop,
      headers: SYNC,
    });
    const hidden = await dav("GET", list("post/board-only.md"), {
      as: laptop,
      headers: SYNC,
    });

    // Answered all the same; "not found" is what a brain from before this
    // call answers.
    expect(none.status).toBe(200);
    expect(await none.json()).toEqual({ threads: [], proposals: [] });
    expect(hidden.status).toBe(200);
    expect(await hidden.json()).toEqual({ threads: [], proposals: [] });
    expect(brain.commentsListed).toEqual([]);
  });

  it("passes on the reason when the keeper of comments refuses", async () => {
    const brain = library();
    brain.commentRefusal = "Comments are for people of this brain.";
    const dav = drive(brain);

    const response = await dav("GET", list("post/tea.md"), {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toBe(
      "Comments are for people of this brain.",
    );
  });

  it("is unavailable on a brain that keeps no comments", async () => {
    const brain = library();
    brain.commentsAvailable = false;
    const dav = drive(brain);

    const response = await dav("GET", list("post/tea.md"), {
      as: laptop,
      headers: SYNC,
    });

    expect(response.status).toBe(503);
  });

  it("needs a path, of a length a file can have", async () => {
    const brain = library();
    const dav = drive(brain);

    const unnamed = await dav("GET", "/dav/.brain/comments", {
      as: laptop,
      headers: SYNC,
    });
    const long = await dav("GET", list(`post/${"a".repeat(2_000)}.md`), {
      as: laptop,
      headers: SYNC,
    });

    expect(unnamed.status).toBe(400);
    expect(long.status).toBe(400);
    expect(brain.commentsListed).toEqual([]);
  });

  it("is read with a read-only app password, and by a sync client only", async () => {
    const brain = library();
    const dav = drive(brain);

    const readOnly = await dav("GET", list("post/tea.md"), {
      as: { ...laptop, access: "read" },
      headers: SYNC,
    });
    const mount = await dav("GET", list("post/tea.md"), { as: laptop });

    expect(readOnly.status).toBe(200);
    expect(mount.status).toBe(404);
  });
});

describe("commenting on the entry a file is", () => {
  it("opens a thread on a passage as the person, on the entry the path names", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({
        path: "post/tea.md",
        // The drive names the entry, whatever the client says it is.
        action: {
          act: "open",
          passage,
          text: "Which tea?",
          entityType: "post",
          entityId: "board-only",
        },
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ thread });
    expect(brain.commentActs).toEqual([
      {
        action: {
          act: "open",
          entityType: "post",
          entityId: "tea",
          passage,
          text: "Which tea?",
        },
        person,
      },
    ]);
  });

  it("passes on an answer, a resolve, a reopen, an attach and a remove as the person", async () => {
    const brain = library();
    const dav = drive(brain);
    const actions: CommentAction[] = [
      { act: "answer", threadId: "post-tea-1", text: "Sencha." },
      { act: "resolve", threadId: "post-tea-1" },
      { act: "reopen", threadId: "post-tea-1" },
      { act: "attach", threadId: "post-tea-1", passage },
      { act: "remove", threadId: "post-tea-1" },
    ];

    const responses = await Promise.all(
      actions.map((action) =>
        dav("POST", "/dav/.brain/comments", { as: laptop, ...act({ action }) }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200, 200, 200,
    ]);
    expect(
      await Promise.all(responses.map((response) => response.json())),
    ).toEqual([{ thread }, { thread }, { thread }, { thread }, {}]);
    expect(brain.commentActs).toEqual(
      actions.map((action) => ({ action, person })),
    );
  });

  it("finds no entry to open a thread on at a path that names none the person may see", async () => {
    const brain = library();
    const dav = drive(brain);
    const action = { act: "open", passage, text: "Which tea?" };

    const none = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ path: "post/nothing.md", action }),
    });
    const hidden = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ path: "post/board-only.md", action }),
    });

    // Refused with the same words either way; "not found" is what a brain
    // from before this call answers.
    expect(none.status).toBe(409);
    expect(hidden.status).toBe(409);
    expect(await none.text()).toBe(await hidden.text());
    expect(brain.commentActs).toEqual([]);
  });

  it("passes on the reason when the keeper of comments refuses", async () => {
    const brain = library();
    brain.commentRefusal = "Only whoever opened a thread removes it.";
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ action: { act: "remove", threadId: "post-tea-1" } }),
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toBe(
      "Only whoever opened a thread removes it.",
    );
  });

  it("is unavailable on a brain that keeps no comments", async () => {
    const brain = library();
    brain.commentsAvailable = false;
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ action: { act: "resolve", threadId: "post-tea-1" } }),
    });

    expect(response.status).toBe(503);
  });

  it("needs an action it knows, and a path to open a thread at", async () => {
    const brain = library();
    const dav = drive(brain);
    const send = (body: string): Promise<Response> =>
      dav("POST", "/dav/.brain/comments", {
        as: laptop,
        headers: SYNC,
        body,
      });

    const responses = await Promise.all([
      send("{}"),
      send("not json"),
      send(JSON.stringify({ action: { act: "shout", threadId: "t" } })),
      send(JSON.stringify({ action: { act: "answer", threadId: "t" } })),
      send(
        JSON.stringify({ action: { act: "open", passage, text: "No path" } }),
      ),
      send(
        JSON.stringify({
          path: "post/tea.md",
          action: { act: "open", passage: { quote: "" }, text: "No words" },
        }),
      ),
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      400, 400, 400, 400, 400, 400,
    ]);
    expect(brain.commentActs).toEqual([]);
  });

  it("refuses a read-only app password", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/comments", {
      as: { ...laptop, access: "read" },
      ...act({ action: { act: "resolve", threadId: "post-tea-1" } }),
    });

    expect(response.status).toBe(403);
    expect(brain.commentActs).toEqual([]);
  });

  it("takes a small body only", async () => {
    const brain = library();
    const dav = drive(brain);
    const action = { act: "open", passage, text: "Which tea?" };

    const large = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ path: "post/tea.md", action, pad: "x".repeat(70_000) }),
    });
    const longPath = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      ...act({ path: `post/${"a".repeat(2_000)}.md`, action }),
    });

    expect(large.status).toBe(413);
    expect(longPath.status).toBe(400);
    expect(brain.commentActs).toEqual([]);
  });

  it("is not there for a desktop's mount", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/comments", {
      as: laptop,
      body: JSON.stringify({
        action: { act: "resolve", threadId: "post-tea-1" },
      }),
    });

    expect(response.status).toBe(405);
    expect(brain.commentActs).toEqual([]);
  });
});

/** A thread is the brain's own record: read and written through the calls, never as a file. */
describe("a brain that holds a comment thread", () => {
  it("lists no comment folder, to a mount or a sync client", async () => {
    const dav = drive(library());

    const mount = await dav("PROPFIND", "/dav/", {
      as: { level: "admin" },
      headers: { depth: "1" },
    });
    const client = await dav("PROPFIND", "/dav/", {
      as: { level: "admin" },
      headers: { depth: "1", ...SYNC },
    });

    expect(await hrefs(mount)).not.toContain("/dav/comment/");
    expect(await hrefs(client)).not.toContain("/dav/comment/");
  });

  it("serves no file for it, and takes none", async () => {
    const brain = library();
    const dav = drive(brain);
    const admin: As = { level: "admin" };

    const folder = await dav("PROPFIND", "/dav/comment/", {
      as: admin,
      headers: { depth: "1", ...SYNC },
    });
    const file = await dav("GET", "/dav/comment/post-tea-1.md", {
      as: admin,
      headers: SYNC,
    });
    const saved = await dav("PUT", "/dav/comment/mine.md", {
      as: admin,
      headers: SYNC,
      body: doc("Mine"),
    });

    expect(folder.status).toBe(404);
    expect(file.status).toBe(404);
    // There is no such folder to save into.
    expect(saved.status).toBe(409);
    expect(brain.creates).toEqual([]);
  });

  it("never finds it in a search, and leaves its type out of what is searched", async () => {
    const brain = library();
    brain.searched.answer = [
      {
        entityType: "comment",
        entityId: "post-tea-1",
        score: 0.9,
        excerpt: "Which tea?",
      },
      { entityType: "post", entityId: "tea", score: 0.5, excerpt: "Tea" },
    ];
    const dav = drive(brain);

    const response = await dav("GET", "/dav/.brain/search?q=tea", {
      as: { level: "admin" },
      headers: SYNC,
    });

    expect(await response.json()).toMatchObject({
      results: [{ path: "post/tea.md" }],
    });
    expect(brain.searched.asked).toEqual([
      {
        query: "tea",
        options: expect.objectContaining({
          excludeTypes: ["conflict", "comment"],
        }),
      },
    ]);
  });

  it("never names it as related reading", async () => {
    const brain = library();
    brain.nearest.answer = [
      { entityType: "comment", entityId: "post-tea-1", distance: 0.1 },
      { entityType: "note", entityId: "readme", distance: 0.3 },
    ];
    const dav = drive(brain);

    const response = await dav("GET", "/dav/.brain/related?path=post/tea.md", {
      as: { level: "admin" },
      headers: SYNC,
    });

    expect(await response.json()).toMatchObject({
      related: [{ path: "readme.md" }],
    });
    expect(brain.nearest.asked.map((asked) => asked.types)).toEqual([
      ["note", "post"],
    ]);
  });
});
