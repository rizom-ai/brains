import { afterEach, describe, expect, it } from "bun:test";
import type {
  CommentAction,
  CommentAnswer,
  CommentThread,
  CommentsAnswer,
} from "@brains/vault-sync";
import { connect, fresh, type Synced } from "@brains/vault-sync/test";
import {
  DRAFT,
  NoteComments,
  commentMarks,
  markedThreads,
  passageLine,
  placeComments,
  proposalSource,
  selectedPassage,
  type CommentsBrain,
} from "../src/obsidian/comments-model";

const NOTE =
  "---\ntitle: Lanterns\n---\n\nDoors open at six.\n\nThe lanterns go out at eleven.\n";

function thread(
  id: string,
  quote: string,
  more: Partial<CommentThread> = {},
): CommentThread {
  return {
    id,
    entityType: "note",
    entityId: "lanterns",
    passage: { quote, before: "", after: "" },
    created: `2026-12-0${id.length}T10:00:00.000Z`,
    remarks: [
      {
        by: "usr_noor",
        name: "Noor",
        at: "2026-12-01T10:00:00.000Z",
        text: id,
      },
    ],
    ...more,
  };
}

const resolved = (at: string): Pick<CommentThread, "resolved"> => ({
  resolved: { by: "usr_noor", name: "Noor", at },
});

/** A brain that answers with what it is told to, and keeps what it was asked. */
interface AskedBrain extends CommentsBrain {
  reads: string[];
  acts: CommentAction[];
  answers: { read?: CommentsAnswer | undefined; act?: CommentAnswer };
  connected: boolean;
}

function brain(
  threads: CommentThread[] = [],
  proposals: CommentThread[] = [],
): AskedBrain {
  const made: AskedBrain = {
    reads: [],
    acts: [],
    answers: {},
    connected: true,
    read: async (path): Promise<CommentsAnswer | undefined> => {
      made.reads.push(path);
      if (!made.connected) return undefined;
      return made.answers.read ?? { status: "ok", threads, proposals };
    },
    act: async (_path, action): Promise<CommentAnswer | undefined> => {
      made.acts.push(action);
      return made.answers.act ?? { status: "ok" };
    },
  };
  return made;
}

describe("the threads of a note, placed in its text", () => {
  it("come in the order of their passages, with the ones whose passage is gone last", () => {
    const placed = placeComments(NOTE, [
      thread("a", "The lanterns go out"),
      thread("bb", "the ferry leaves"),
      thread("ccc", "Doors open"),
    ]);

    expect(placed.open.map(({ thread: { id } }) => id)).toEqual([
      "ccc",
      "a",
      "bb",
    ]);
    expect(placed.open.map(({ range }) => range !== undefined)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("keep the resolved ones apart, the last resolved first", () => {
    const placed = placeComments(NOTE, [
      thread("a", "Doors open", resolved("2026-12-02T10:00:00.000Z")),
      thread("bb", "at eleven"),
      thread("ccc", "at six", resolved("2026-12-03T10:00:00.000Z")),
    ]);

    expect(placed.open.map(({ thread: { id } }) => id)).toEqual(["bb"]);
    expect(placed.resolved.map(({ id }) => id)).toEqual(["ccc", "a"]);
  });

  it("are marked where their passages are, the open ones only", () => {
    const marks = commentMarks(NOTE, [
      thread("a", "at eleven"),
      thread("bb", "the ferry leaves"),
      thread("ccc", "Doors open", resolved("2026-12-02T10:00:00.000Z")),
    ]);

    expect(marks).toEqual([
      { id: "a", from: NOTE.indexOf("at eleven"), to: NOTE.indexOf(".\n", 60) },
    ]);
  });
});

describe("what the brain suggests as a comment", () => {
  it("says where it was said", () => {
    expect(
      proposalSource(thread("a", "at six", { proposed: { place: "Ferry" } })),
    ).toBe("From the conversation in Ferry");
    expect(proposalSource(thread("a", "at six", { proposed: {} }))).toBe(
      "From a conversation",
    );
  });

  it("is marked in the note only while it is looked at", () => {
    const threads = [thread("a", "at eleven")];
    const proposals = [
      thread("bb", "Doors open", { proposed: {} }),
      thread("ccc", "at six", { proposed: {} }),
    ];
    const marked = (active: string | undefined): string[] =>
      commentMarks(NOTE, markedThreads(threads, proposals, active)).map(
        ({ id }) => id,
      );

    expect(marked(undefined)).toEqual(["a"]);
    expect(marked("a")).toEqual(["a"]);
    expect(marked("ccc")).toEqual(["ccc", "a"]);
  });
});

describe("the selected words as a passage", () => {
  it("are kept with what stands around them, frontmatter and all", () => {
    const from = NOTE.indexOf("at six");

    expect(selectedPassage(NOTE, { from, to: from + 6 })).toEqual({
      quote: "at six",
      before: "---\ntitle: Lanterns\n---\n\nDoors open ",
      after: ".\n\nThe lanterns go out at eleven.\n",
    });
  });

  it("are no passage when they are white space or too many", () => {
    const long = "word ".repeat(500);

    expect(selectedPassage(NOTE, { from: 24, to: 25 })).toBeUndefined();
    expect(selectedPassage(long, { from: 0, to: long.length })).toBeUndefined();
  });

  it("show as one line", () => {
    expect(passageLine({ quote: "Doors\n  open", before: "", after: "" })).toBe(
      "Doors open",
    );
    expect(
      passageLine({ quote: "word ".repeat(100), before: "", after: "" }).length,
    ).toBe(140);
  });
});

describe("the comments on the open note", () => {
  it("are read when a note opens, and again when it is another note", async () => {
    const asked = brain([thread("a", "at six")]);
    const changes: number[] = [];
    const comments = new NoteComments(asked, () => changes.push(1));

    await comments.show("lanterns.md");

    expect(asked.reads).toEqual(["lanterns.md"]);
    expect(comments.shown).toMatchObject({
      path: "lanterns.md",
      says: undefined,
      threads: [{ id: "a" }],
    });
    expect(changes.length).toBeGreaterThan(0);

    comments.look("a");
    await comments.show("ferry.md");

    expect(asked.reads).toEqual(["lanterns.md", "ferry.md"]);
    expect(comments.shown.active).toBeUndefined();
  });

  it("are none without a note", async () => {
    const asked = brain();
    const comments = new NoteComments(asked, () => undefined);

    await comments.show(undefined);

    expect(asked.reads).toEqual([]);
    expect(comments.shown.says).toBe("Open a note to see its comments.");
  });

  it("say in a plain sentence why they could not be read", async () => {
    const said = async (
      read: CommentsAnswer | undefined,
    ): Promise<string | undefined> => {
      const asked = brain();
      asked.answers.read = read;
      asked.connected = read !== undefined;
      const comments = new NoteComments(asked, () => undefined);
      await comments.show("lanterns.md");
      return comments.shown.says;
    };

    expect(await said(undefined)).toBe(
      "Connect to your brain in the Rizom Brain settings first.",
    );
    expect(await said({ status: "not-in-brain" })).toBe(
      "This note is not in your brain yet. It can be commented on once it has synced.",
    );
    expect(await said({ status: "old-brain" })).toBe(
      "Your brain is from before it kept comments. Update it to use this.",
    );
    expect(await said({ status: "offline" })).toBe(
      "Your brain cannot be reached.",
    );
    expect(await said({ status: "unavailable" })).toBe(
      "Your brain is not answering for now.",
    );
    expect(await said({ status: "signed-out" })).toBe(
      "Your brain did not accept the app password. Connect again in the Rizom Brain settings.",
    );
    expect(
      await said({ status: "refused", reason: "Comments are for members." }),
    ).toBe("Comments are for members.");
  });

  it("stay as they were known while the brain is out of reach", async () => {
    const asked = brain([thread("a", "at six")]);
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");

    asked.answers.read = { status: "offline" };
    await comments.read();

    expect(comments.shown).toMatchObject({
      says: "Your brain cannot be reached.",
      threads: [{ id: "a" }],
    });
  });

  it("are read again after a sync, for a note that was not in the brain yet", async () => {
    const asked = brain([thread("a", "at six")]);
    asked.answers.read = { status: "not-in-brain" };
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");

    delete asked.answers.read;
    await comments.synced();
    // In the brain now: a later sync changes nothing about its comments.
    await comments.synced();

    expect(asked.reads).toEqual(["lanterns.md", "lanterns.md"]);
    expect(comments.shown).toMatchObject({
      says: undefined,
      threads: [{ id: "a" }],
    });
  });

  it("drop an answer about a note that is no longer the open one", async () => {
    const waiting: ((answer: CommentsAnswer) => void)[] = [];
    const comments = new NoteComments(
      {
        read: (): Promise<CommentsAnswer> =>
          new Promise((resolve) => {
            waiting.push(resolve);
          }),
        act: async (): Promise<CommentAnswer> => ({ status: "ok" }),
      },
      () => undefined,
    );

    const first = comments.show("lanterns.md");
    const second = comments.show("ferry.md");
    waiting[1]?.({
      status: "ok",
      threads: [thread("bb", "ferry")],
      proposals: [],
    });
    waiting[0]?.({
      status: "ok",
      threads: [thread("a", "at six")],
      proposals: [],
    });
    await Promise.all([first, second]);

    expect(comments.shown.threads.map(({ id }) => id)).toEqual(["bb"]);
  });

  it("open a thread on the words being commented on, and look at it", async () => {
    const asked = brain();
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");
    const passage = { quote: "at six", before: "Doors open ", after: "." };
    asked.answers.act = { status: "ok", thread: thread("new", "at six") };

    comments.compose(passage);
    expect(comments.shown.draft).toEqual(passage);
    const failure = await comments.act({
      act: "open",
      passage,
      text: "Six sharp?",
    });

    expect(failure).toBeUndefined();
    expect(asked.acts).toEqual([{ act: "open", passage, text: "Six sharp?" }]);
    expect(comments.shown).toMatchObject({
      draft: undefined,
      active: "new",
      threads: [{ id: "new" }],
    });
    // What others did in the meantime is read too.
    expect(asked.reads).toEqual(["lanterns.md", "lanterns.md"]);
  });

  it("take a removed thread away, and keep one the brain refuses to remove", async () => {
    const asked = brain([thread("a", "at six"), thread("bb", "at eleven")]);
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");

    asked.answers.act = {
      status: "refused",
      reason: "Only who opened a thread, or an admin, can remove it.",
    };
    expect(await comments.act({ act: "remove", threadId: "a" })).toBe(
      "Only who opened a thread, or an admin, can remove it.",
    );
    expect(comments.shown.threads.map(({ id }) => id)).toEqual(["a", "bb"]);

    asked.answers.act = { status: "ok" };
    asked.answers.read = {
      status: "ok",
      threads: [thread("bb", "at eleven")],
      proposals: [],
    };
    expect(
      await comments.act({ act: "remove", threadId: "a" }),
    ).toBeUndefined();
    expect(comments.shown.threads.map(({ id }) => id)).toEqual(["bb"]);
  });

  it("keep what the brain suggests apart from the threads, read after read", async () => {
    const proposed = thread("p", "at six", { proposed: { place: "Ferry" } });
    const asked = brain([thread("a", "at eleven")], [proposed]);
    const comments = new NoteComments(asked, () => undefined);

    await comments.show("lanterns.md");
    comments.look("p");
    await comments.read();

    expect(comments.shown).toMatchObject({
      threads: [{ id: "a" }],
      proposals: [proposed],
      // Still suggested, so still looked at.
      active: "p",
    });

    asked.answers.read = { status: "offline" };
    await comments.read();
    expect(comments.shown.proposals).toEqual([proposed]);

    asked.answers.read = { status: "old-brain" };
    await comments.read();
    expect(comments.shown.proposals).toEqual([]);
    expect(comments.shown.active).toBeUndefined();
  });

  it("add a suggested comment to the threads, and look at it", async () => {
    const proposed = thread("p", "at six", { proposed: {} });
    const asked = brain([thread("a", "at eleven")], [proposed]);
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");
    const accepted = thread("p", "at six");
    asked.answers.act = { status: "ok", thread: accepted };
    asked.answers.read = {
      status: "ok",
      threads: [thread("a", "at eleven"), accepted],
      proposals: [],
    };

    expect(
      await comments.act({ act: "accept", threadId: "p" }),
    ).toBeUndefined();

    expect(asked.acts).toEqual([{ act: "accept", threadId: "p" }]);
    expect(comments.shown).toMatchObject({
      threads: [{ id: "a" }, { id: "p" }],
      proposals: [],
      active: "p",
    });
  });

  it("take a dismissed suggestion away, and keep one the brain refuses", async () => {
    const proposed = thread("p", "at six", { proposed: {} });
    const asked = brain([], [proposed]);
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");
    comments.look("p");

    asked.answers.act = {
      status: "refused",
      reason: "There is no such thread",
    };
    expect(await comments.act({ act: "dismiss", threadId: "p" })).toBe(
      "There is no such thread",
    );
    expect(comments.shown.proposals).toEqual([proposed]);

    asked.answers.act = { status: "ok" };
    asked.answers.read = { status: "ok", threads: [], proposals: [] };
    expect(
      await comments.act({ act: "dismiss", threadId: "p" }),
    ).toBeUndefined();
    expect(comments.shown).toMatchObject({
      threads: [],
      proposals: [],
      active: undefined,
    });
  });

  it("say why an action did not go through, and keep the draft", async () => {
    const asked = brain();
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");
    const passage = { quote: "at six", before: "", after: "" };
    comments.compose(passage);

    asked.answers.act = { status: "offline" };
    expect(await comments.act({ act: "open", passage, text: "Six?" })).toBe(
      "Your brain cannot be reached.",
    );
    expect(comments.shown.draft).toEqual(passage);

    asked.connected = false;
    comments.cancel();
    expect(comments.shown.draft).toBeUndefined();
  });
});

describe("a comment that is not sent yet", () => {
  const passage = { quote: "at six", before: "Doors open ", after: "." };

  async function writtenOnLanterns(): Promise<{
    asked: AskedBrain;
    comments: NoteComments;
  }> {
    const asked = brain();
    const comments = new NoteComments(asked, () => undefined);
    await comments.show("lanterns.md");
    comments.compose(passage);
    comments.unsent.writing.set(DRAFT, "Six sharp?");
    comments.unsent.failed.set(DRAFT, "Your brain cannot be reached.");
    return { asked, comments };
  }

  it("stays with its note when another one opens", async () => {
    const { comments } = await writtenOnLanterns();

    await comments.show("ferry.md");
    comments.compose({ quote: "last ferry", before: "", after: "" });
    expect(comments.unsent.writing.get(DRAFT)).toBeUndefined();
    expect(comments.unsent.failed.get(DRAFT)).toBeUndefined();

    await comments.show("lanterns.md");
    expect(comments.shown.draft).toEqual(passage);
    expect(comments.unsent.writing.get(DRAFT)).toBe("Six sharp?");
  });

  it("goes along when its note gets another name", async () => {
    const { comments } = await writtenOnLanterns();

    comments.moved("lanterns.md", "evening/lanterns.md");
    await comments.show("evening/lanterns.md");

    expect(comments.shown.draft).toEqual(passage);
    expect(comments.unsent.writing.get(DRAFT)).toBe("Six sharp?");
  });

  it("is done with once it arrived, also when another note is open by then", async () => {
    const { comments } = await writtenOnLanterns();

    const sent = comments.act({ act: "open", passage, text: "Six sharp?" });
    await comments.show("ferry.md");
    const other = { quote: "last ferry", before: "", after: "" };
    comments.compose(other);
    expect(await sent).toBeUndefined();

    expect(comments.shown.draft).toEqual(other);
    await comments.show("lanterns.md");
    expect(comments.shown.draft).toBeUndefined();
  });

  it("is gone when it is canceled", async () => {
    const { comments } = await writtenOnLanterns();

    comments.cancel();
    await comments.show("ferry.md");
    await comments.show("lanterns.md");

    expect(comments.shown.draft).toBeUndefined();
    expect(comments.unsent.writing.get(DRAFT)).toBeUndefined();
    expect(comments.unsent.failed.get(DRAFT)).toBeUndefined();
  });
});

/** What the brain took from a conversation about the note. */
const fromTheRoom: Parameters<Synced["brain"]["propose"]>[0] = {
  entityType: "note",
  entityId: "lanterns",
  quote: "at six",
  remarks: [
    {
      by: "usr_colleague",
      name: "Colleague",
      at: "2026-12-24T13:40:00.000Z",
      text: "Is six right?",
    },
  ],
  conversationId: "room-lanterns",
  key: "room-lanterns:12",
};

/** The comments as the plugin reaches them: through the sync engine. */
const reaching = (engine: Synced["engine"]): CommentsBrain => ({
  read: (path): Promise<CommentsAnswer> => engine.comments(path),
  act: (path, action): Promise<CommentAnswer> => engine.comment(path, action),
});

describe("commenting from a vault, against a brain", () => {
  let synced: Synced | undefined;
  afterEach(async () => synced?.brain.close());

  it("opens a thread on words the brain does not hold yet, answers and resolves it", async () => {
    synced = await fresh();
    await synced.brain.write("note", "lanterns", "# Lanterns\n\nDoors open.\n");
    await connect(synced);
    const { engine } = synced;
    // Typed since the last sync, and not sent.
    const text = "# Lanterns\n\nDoors open at six.\n";
    const from = text.indexOf("at six");
    const passage = selectedPassage(text, { from, to: from + 6 });
    if (!passage) throw new Error("No passage");
    const comments = new NoteComments(reaching(engine), () => undefined);
    await comments.show("lanterns.md");

    expect(
      await comments.act({ act: "open", passage, text: "Six sharp?" }),
    ).toBeUndefined();
    const threadId = comments.shown.active ?? "";
    expect(
      await comments.act({ act: "answer", threadId, text: "Yes." }),
    ).toBeUndefined();
    expect(await comments.act({ act: "resolve", threadId })).toBeUndefined();
    await comments.read();

    expect(comments.shown.threads).toMatchObject([
      {
        id: threadId,
        passage: { quote: "at six" },
        resolved: { name: "Writer" },
        remarks: [{ text: "Six sharp?" }, { text: "Yes." }],
      },
    ]);
    expect(placeComments(text, comments.shown.threads).resolved).toHaveLength(
      1,
    );
  });

  it("shows what the brain suggests, adds one to the comments and dismisses another", async () => {
    synced = await fresh();
    const text = "# Lanterns\n\nDoors open at six.\n";
    await synced.brain.write("note", "lanterns", text);
    await connect(synced);
    await synced.brain.propose({ ...fromTheRoom, place: "Lantern night" });
    await synced.brain.propose({
      ...fromTheRoom,
      quote: "Doors open",
      remarks: fromTheRoom.remarks.map((remark) => ({
        ...remark,
        at: "2026-12-24T13:50:00.000Z",
      })),
      key: "room-lanterns:13",
    });
    const comments = new NoteComments(reaching(synced.engine), () => undefined);

    await comments.show("lanterns.md");
    const [first, second] = comments.shown.proposals;
    if (!first || !second) throw new Error("Nothing suggested");

    expect(comments.shown.threads).toEqual([]);
    expect(proposalSource(first)).toBe(
      "From the conversation in Lantern night",
    );
    expect(proposalSource(second)).toBe("From a conversation");
    expect(commentMarks(text, comments.shown.threads)).toEqual([]);

    expect(
      await comments.act({ act: "accept", threadId: first.id }),
    ).toBeUndefined();
    expect(
      await comments.act({ act: "dismiss", threadId: second.id }),
    ).toBeUndefined();
    await comments.read();

    expect(comments.shown.proposals).toEqual([]);
    expect(comments.shown.threads).toMatchObject([
      {
        id: first.id,
        passage: { quote: "at six" },
        remarks: [{ name: "Colleague", text: "Is six right?" }],
      },
    ]);
    expect(comments.shown.threads[0]?.proposed).toBeUndefined();
  });

  it("says a note that has not gone up is not in the brain yet", async () => {
    synced = await fresh();
    await connect(synced);
    synced.vault.setText("fresh.md", "# Not uploaded yet\n");
    const { engine } = synced;
    const comments = new NoteComments(reaching(engine), () => undefined);

    await comments.show("fresh.md");

    expect(comments.shown.says).toBe(
      "This note is not in your brain yet. It can be commented on once it has synced.",
    );
  });
});
