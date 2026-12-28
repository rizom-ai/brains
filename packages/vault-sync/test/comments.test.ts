import { afterEach, describe, expect, it } from "bun:test";
import type { CommentProposal } from "@brains/contracts";
import {
  COMMENT_TYPE,
  ChangeFollower,
  ChangeWatcher,
  DriveClient,
  placementOf,
  type CommentPassage,
  type HttpRequest,
  type HttpResponse,
  type Watching,
} from "../src";
import { PASSWORD, USERNAME, connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
let follower: ChangeFollower | undefined;
afterEach(async () => {
  follower?.stop();
  follower = undefined;
  await synced?.brain.close();
});

const TEA = "# Tea\n\nSteep it for three minutes.\n";
const passage: CommentPassage = {
  quote: "three minutes",
  before: "Steep it for ",
  after: ".\n",
};

/** What the brain took from a conversation about the note. */
const fromTheRoom: CommentProposal = {
  entityType: "note",
  entityId: "tea",
  quote: "three minutes",
  remarks: [
    {
      by: "usr_colleague",
      name: "Colleague",
      at: "2026-12-24T13:40:00.000Z",
      text: "Three minutes makes it bitter.",
    },
  ],
  conversationId: "room-tea",
  key: "room-tea:12",
};

async function withTea(): Promise<Synced> {
  const made = await fresh();
  await made.brain.write("note", "tea", TEA);
  await connect(made);
  return made;
}

const answer = (status: number, body: unknown = ""): HttpResponse => ({
  status,
  headers: {},
  body: new TextEncoder().encode(
    typeof body === "string" ? body : JSON.stringify(body),
  ),
});

/** Answer the brain's comment calls with this, and everything else as it is. */
function answering(made: Synced, reply: () => HttpResponse): HttpRequest[] {
  const asked: HttpRequest[] = [];
  const reachable = made.brain.fetch;
  made.brain.fetch = async (request): Promise<HttpResponse> => {
    if (!request.url.includes("/.brain/comments")) return reachable(request);
    asked.push(request);
    return reply();
  };
  return asked;
}

/**
 * Comments on a passage of a note, from the notes app: read and written
 * over the drive as the person, and kept by the brain, never as a file.
 */
describe("commenting on a note", () => {
  it("opens a thread on a passage, lists it, answers it and resolves it", async () => {
    synced = await withTea();
    const { engine } = synced;

    const opened = await engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });
    if (opened.status !== "ok" || !opened.thread) {
      throw new Error(`Not opened: ${JSON.stringify(opened)}`);
    }
    const threadId = opened.thread.id;
    const listed = await engine.comments("tea.md");
    const answered = await engine.comment("tea.md", {
      act: "answer",
      threadId,
      text: "For green tea, yes.",
    });
    const resolved = await engine.comment("tea.md", {
      act: "resolve",
      threadId,
    });

    expect(opened.thread).toMatchObject({
      entityType: "note",
      entityId: "tea",
      // Kept by the entry's own words, with all that stands around them.
      passage: {
        quote: passage.quote,
        before: expect.stringMatching(/Steep it for $/),
      },
      remarks: [
        { by: "usr_writer", name: "Writer", text: "Is that long enough?" },
      ],
    });
    expect(listed).toEqual({
      status: "ok",
      threads: [opened.thread],
      proposals: [],
    });
    expect(answered).toMatchObject({
      status: "ok",
      thread: {
        id: threadId,
        remarks: [
          { text: "Is that long enough?" },
          { by: "usr_writer", text: "For green tea, yes." },
        ],
      },
    });
    expect(resolved).toMatchObject({
      status: "ok",
      thread: { id: threadId, resolved: { by: "usr_writer", name: "Writer" } },
    });
  });

  it("shows a thread to everyone who can read the note, each under their own name", async () => {
    synced = await withTea();
    const colleague = synced.colleague();
    await connect(colleague);
    const opened = await synced.engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });
    if (opened.status !== "ok" || !opened.thread) {
      throw new Error(`Not opened: ${JSON.stringify(opened)}`);
    }

    const seen = await colleague.engine.comments("tea.md");
    const answered = await colleague.engine.comment("tea.md", {
      act: "answer",
      threadId: opened.thread.id,
      text: "I steep it for two.",
    });

    expect(seen).toEqual({
      status: "ok",
      threads: [opened.thread],
      proposals: [],
    });
    expect(answered).toMatchObject({
      status: "ok",
      thread: {
        remarks: [
          { by: "usr_writer", name: "Writer" },
          { by: "usr_colleague", name: "Colleague" },
        ],
      },
    });
  });

  it("lists what the brain suggests apart from the threads, and adds one to the comments or dismisses it", async () => {
    synced = await withTea();
    const { engine, brain } = synced;
    await brain.propose({ ...fromTheRoom, place: "Tea club" });
    await brain.propose({
      ...fromTheRoom,
      quote: "Steep it",
      remarks: fromTheRoom.remarks.map((remark) => ({
        ...remark,
        at: "2026-12-24T13:50:00.000Z",
      })),
      key: "room-tea:13",
    });

    const listed = await engine.comments("tea.md");
    if (listed.status !== "ok") {
      throw new Error(`Not listed: ${JSON.stringify(listed)}`);
    }
    const [first, second] = listed.proposals;
    const accepted = await engine.comment("tea.md", {
      act: "accept",
      threadId: first?.id ?? "",
    });
    const dismissed = await engine.comment("tea.md", {
      act: "dismiss",
      threadId: second?.id ?? "",
    });

    expect(listed.threads).toEqual([]);
    expect(first).toMatchObject({
      passage: { quote: "three minutes" },
      proposed: { place: "Tea club" },
      remarks: fromTheRoom.remarks,
    });
    // Said somewhere without a name people know it under.
    expect(second?.proposed).toEqual({});
    if (accepted.status !== "ok" || !accepted.thread) {
      throw new Error(`Not accepted: ${JSON.stringify(accepted)}`);
    }
    expect(accepted.thread.id).toBe(first?.id ?? "");
    expect(accepted.thread.proposed).toBeUndefined();
    expect(dismissed).toEqual({ status: "ok" });
    expect(await engine.comments("tea.md")).toEqual({
      status: "ok",
      threads: [accepted.thread],
      proposals: [],
    });
  });

  it("reads the threads of a brain from before it suggested comments", async () => {
    synced = await withTea();
    answering(synced, () => answer(200, { threads: [] }));

    expect(await synced.engine.comments("tea.md")).toEqual({
      status: "ok",
      threads: [],
      proposals: [],
    });
  });

  it("removes a thread, and passes on the brain's reason when it refuses", async () => {
    synced = await withTea();
    const colleague = synced.colleague();
    await connect(colleague);
    const opened = await colleague.engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });
    if (opened.status !== "ok" || !opened.thread) {
      throw new Error(`Not opened: ${JSON.stringify(opened)}`);
    }
    const threadId = opened.thread.id;

    const missing = await synced.engine.comment("tea.md", {
      act: "resolve",
      threadId: "no-such-thread",
    });
    const removed = await colleague.engine.comment("tea.md", {
      act: "remove",
      threadId,
    });

    expect(missing.status).toBe("refused");
    expect(missing).toHaveProperty("reason", expect.stringMatching(/\S/));
    expect(removed).toEqual({ status: "ok" });
    expect(await synced.engine.comments("tea.md")).toEqual({
      status: "ok",
      threads: [],
      proposals: [],
    });
  });

  it("opens a thread on words the brain does not hold yet, without sending the file", async () => {
    synced = await withTea();
    synced.vault.setText("tea.md", `${TEA}\nUse soft water.\n`);
    synced.brain.requests.length = 0;

    const opened = await synced.engine.comment("tea.md", {
      act: "open",
      passage: { quote: "soft water", before: "Use ", after: ".\n" },
      text: "How soft?",
    });

    expect(opened).toMatchObject({
      status: "ok",
      thread: { passage: { quote: "soft water" } },
    });
    expect(synced.brain.requests).toEqual(["POST /dav/.brain/comments"]);
    expect((await synced.brain.get("note", "tea"))?.content).not.toContain(
      "soft water",
    );
  });

  it("asks nothing about a file the brain does not hold", async () => {
    synced = await withTea();
    synced.vault.setText("coffee.md", "# Coffee\n");
    synced.brain.requests.length = 0;

    expect(await synced.engine.comments("coffee.md")).toEqual({
      status: "not-in-brain",
    });
    expect(
      await synced.engine.comment("coffee.md", {
        act: "open",
        passage: { quote: "Coffee", before: "# ", after: "\n" },
        text: "Which beans?",
      }),
    ).toEqual({ status: "not-in-brain" });
    expect(synced.brain.requests).toEqual([]);
  });

  it("cannot comment with a read-only app password, but reads", async () => {
    synced = await fresh({ readOnly: true });
    await synced.brain.write("note", "tea", TEA);
    await connect(synced);

    const opened = await synced.engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });

    expect(opened.status).toBe("refused");
    expect(await synced.engine.comments("tea.md")).toEqual({
      status: "ok",
      threads: [],
      proposals: [],
    });
  });

  it("says when the brain is from before it kept comments", async () => {
    synced = await withTea();
    const asked = answering(synced, () => answer(404, "Not found"));

    expect(await synced.engine.comments("tea.md")).toEqual({
      status: "old-brain",
    });
    answering(synced, () => answer(405, "The drive takes no POST here"));
    expect(
      await synced.engine.comment("tea.md", { act: "resolve", threadId: "t" }),
    ).toEqual({ status: "old-brain" });
    expect(asked.map((request) => request.method)).toEqual(["GET"]);
  });

  it("says when the brain cannot be asked: away, not answering, signed out, or answering something else", async () => {
    synced = await withTea();
    const made = synced;
    const both = async (): Promise<string[]> => [
      (await made.engine.comments("tea.md")).status,
      (await made.engine.comment("tea.md", { act: "resolve", threadId: "t" }))
        .status,
    ];

    answering(made, () =>
      answer(503, "Nothing keeps comments here right now."),
    );
    expect(await both()).toEqual(["unavailable", "unavailable"]);
    answering(made, () => answer(401));
    expect(await both()).toEqual(["signed-out", "signed-out"]);
    answering(made, () => answer(200, "<html>a proxy's page</html>"));
    expect(await both()).toEqual(["unavailable", "unavailable"]);
    made.brain.fetch = async (): Promise<HttpResponse> => {
      throw new Error("connect ECONNREFUSED");
    };
    expect(await both()).toEqual(["offline", "offline"]);
  });

  it("sends the file's path with what to do", async () => {
    synced = await withTea();
    const asked = answering(synced, () => answer(200, {}));

    await synced.engine.comment("tea.md", { act: "reopen", threadId: "t1" });
    await new DriveClient(
      {
        address: "https://brain.example",
        username: USERNAME,
        password: PASSWORD,
      },
      synced.brain.fetch,
    ).commentAct(undefined, { act: "reopen", threadId: "t1" });

    expect(
      asked.map((request): unknown =>
        JSON.parse(new TextDecoder().decode(request.body)),
      ),
    ).toEqual([
      { path: "tea.md", action: { act: "reopen", threadId: "t1" } },
      { action: { act: "reopen", threadId: "t1" } },
    ]);
  });
});

describe("the brain's threads of comments and a vault", () => {
  it("are never a folder of the vault, on this brain or one that still lists them", async () => {
    synced = await withTea();
    await synced.engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });

    await synced.engine.sync();

    expect(await synced.vault.listFiles()).toEqual(["tea.md"]);
    expect(synced.store.current.typeFolders).not.toContain(COMMENT_TYPE);
    // A brain from before the type was left off the drive lists its folder.
    expect(
      placementOf("comment/note-tea-1.md", new Set(["comment"])).kind,
    ).toBe("local");
  });

  it("tell a follower that comments changed, with nothing to sync", async () => {
    synced = await withTea();
    const made = synced;
    const colleague = made.colleague();
    await connect(colleague);
    const heard: string[][] = [];
    const fetched: string[][] = [];
    follower = new ChangeFollower({
      batchMilliseconds: 10,
      watch: (_key, onChange, onReset): Watching => {
        const watcher = new ChangeWatcher({
          drive: new DriveClient(
            {
              address: "https://brain.example",
              username: USERNAME,
              password: PASSWORD,
            },
            (request) => made.brain.fetch(request),
          ),
          waitSeconds: 1,
          onChange,
          onReset,
        });
        watcher.start();
        return watcher;
      },
      onChanged: (types): void => {
        heard.push(types);
      },
      syncTypes: async (types): Promise<void> => {
        fetched.push((await made.engine.syncTypes(types)).scope ?? ["all"]);
      },
      fullSync: (): void => undefined,
    });
    follower.follow("brain.example");
    await Bun.sleep(100);

    await colleague.engine.comment("tea.md", {
      act: "open",
      passage,
      text: "Is that long enough?",
    });
    await Bun.sleep(300);

    expect(heard.flat()).toContain(COMMENT_TYPE);
    expect(fetched.flat()).toEqual([]);
    expect(await made.vault.listFiles()).toEqual(["tea.md"]);
  });
});
