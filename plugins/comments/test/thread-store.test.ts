import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { CommentPassage, CommentThread } from "@brains/contracts";
import { createTestDirectory } from "@brains/test-utils";
import { makePassageAnchor } from "@brains/utils/passage-anchor";
import { threadId, threadStamp } from "../src/lib/thread-id";
import { threadVisibility } from "../src/lib/thread-visibility";
import {
  BODY,
  PASSAGE,
  admin,
  doc,
  noor,
  openBrain,
  rejection,
  rewrite,
  seed,
  stored,
  tomas,
  visitor,
  type Brain,
} from "./helpers/store";

function passageOf(text: string, words: string): CommentPassage {
  const from = text.indexOf(words);
  if (from === -1) throw new Error(`"${words}" is not in the text`);
  return makePassageAnchor(text, { from, to: from + words.length });
}

describe("thread ids and visibility", () => {
  it("names a thread after its entry and the second it was opened", () => {
    expect(threadStamp(new Date("2026-12-24T14:02:00.789Z"))).toBe(
      "20261224T140200Z",
    );
    expect(threadId("note", "lantern-night", "20261224T140200Z")).toBe(
      "note:lantern-night:20261224T140200Z",
    );
  });

  it("is as closed as its entry, and never public", () => {
    expect(threadVisibility("public", {})).toBe("shared");
    expect(threadVisibility("shared", {})).toBe("shared");
    expect(threadVisibility("restricted", {})).toBe("restricted");
    // For some people only, whatever its entry is.
    const proposedFor = [tomas.userId];
    expect(threadVisibility("public", { proposedFor })).toBe("restricted");
    expect(threadVisibility("shared", { proposedFor })).toBe("restricted");
  });
});

describe("the thread store", () => {
  let directory: Awaited<ReturnType<typeof createTestDirectory>>;
  let brain: Brain;
  beforeEach(async () => {
    directory = await createTestDirectory("thread-store");
    brain = await openBrain(directory.dir);
    await seed(brain, "lantern-night");
  });
  afterEach(async () => {
    brain.service.close();
    await directory.cleanup();
  });

  async function open(
    words = PASSAGE,
    text = "Is eleven right?",
    person = noor,
    entityId = "lantern-night",
  ): Promise<CommentThread> {
    const entry = await stored(brain, entityId);
    const thread = await brain.store.act(
      {
        act: "open",
        entityType: "note",
        entityId,
        passage: passageOf(entry.content, words),
        text,
      },
      person,
    );
    if (!thread) throw new Error("No thread was opened");
    return thread;
  }

  const list = (
    person = noor,
    entityId = "lantern-night",
  ): Promise<CommentThread[]> => brain.store.list("note", entityId, person);

  describe("commenting", () => {
    it("opens a thread on a passage, with who said what and when", async () => {
      const thread = await open();
      expect(thread).toEqual({
        id: "note:lantern-night:20261224T140200Z",
        entityType: "note",
        entityId: "lantern-night",
        passage: expect.objectContaining({ quote: PASSAGE }),
        created: "2026-12-24T14:02:00.000Z",
        remarks: [
          {
            by: "user-noor",
            name: "Noor Reed",
            at: "2026-12-24T14:02:00.000Z",
            text: "Is eleven right?",
          },
        ],
      });
      expect(await list(tomas)).toEqual([thread]);
    });

    it("recognises a retried comment and reply without merging independent submissions", async () => {
      const action = {
        act: "open" as const,
        entityType: "note",
        entityId: "lantern-night",
        passage: { quote: PASSAGE, before: "", after: "" },
        text: "When?",
        submissionId: crypto.randomUUID(),
      };
      const created = await brain.store.act(action, noor);
      if (!created) throw new Error("No thread");
      expect(await brain.store.act(action, noor)).toEqual(created);
      await expect(
        brain.store.act({ ...action, text: "Other words" }, noor),
      ).rejects.toThrow("already in use");
      const reply = {
        act: "answer" as const,
        threadId: created.id,
        text: "Tonight",
        submissionId: crypto.randomUUID(),
      };
      const answered = await brain.store.act(reply, tomas);
      expect(await brain.store.act(reply, tomas)).toEqual(answered);
      expect(answered?.remarks).toHaveLength(2);
      expect(
        (
          await brain.store.act(
            { ...reply, submissionId: crypto.randomUUID() },
            tomas,
          )
        )?.remarks,
      ).toHaveLength(3);
      await brain.store.act(
        { ...action, submissionId: crypto.randomUUID() },
        noor,
      );
      await brain.store.act(action, tomas);
      expect(await list()).toHaveLength(3);
    });

    it("keeps the entry's own words for a passage read off the page", async () => {
      await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace("at eleven", "at **eleven**")),
      );
      // The page shows no marks: the reader selected what it reads as.
      const thread = await brain.store.act(
        {
          act: "open",
          entityType: "note",
          entityId: "lantern-night",
          passage: { quote: PASSAGE, before: "", after: "" },
          text: "Is eleven right?",
        },
        noor,
      );
      expect(thread?.passage.quote).toBe(
        "The lanterns go out at **eleven**, before the last ferry.",
      );
      expect(thread?.passage.before).toContain("on the quay at eight.");
    });

    it("keeps the words as given when the entry does not have them yet", async () => {
      const passage = { quote: "A line not saved yet", before: "", after: "" };
      const thread = await brain.store.act(
        {
          act: "open",
          entityType: "note",
          entityId: "lantern-night",
          passage,
          text: "Keep this?",
        },
        noor,
      );
      expect(thread?.passage).toEqual(passage);
    });

    it("keeps a thread as a file a person can read", async () => {
      const thread = await open();
      const file = await brain.service.getEntity({
        entityType: "comment",
        id: thread.id,
        visibilityScope: "restricted",
        source: true,
      });
      expect(file?.content).toContain("targetId: lantern-night");
      expect(file?.content).toContain(`quote: ${PASSAGE}`);
      expect(file?.content).toContain("### Noor Reed <!--");
      expect(file?.content).toContain("Is eleven right?");
    });

    it("leaves the entry as it was", async () => {
      const before = await stored(brain, "lantern-night");
      await open();
      const after = await stored(brain, "lantern-night");
      expect(after.content).toBe(before.content);
      expect(after.contentHash).toBe(before.contentHash);
    });

    it("keeps two threads opened in the same second apart", async () => {
      const first = await open(PASSAGE, "One");
      const second = await open("Volunteers meet", "Two", tomas);
      expect(second.id).toBe(`${first.id}-2`);
      expect((await list()).map((thread) => thread.remarks[0]?.text)).toEqual([
        "One",
        "Two",
      ]);
    });

    it("lists only the threads of the entry asked for, oldest first", async () => {
      await seed(brain, "volunteers", doc("Bring a torch.", "Volunteers"));
      await open(PASSAGE, "First");
      brain.clock.now = new Date("2026-12-24T15:00:00.000Z");
      await open("Volunteers meet", "Second");
      await open("Bring a torch", "Elsewhere", noor, "volunteers");
      expect((await list()).map((thread) => thread.remarks[0]?.text)).toEqual([
        "First",
        "Second",
      ]);
    });
  });

  describe("who may", () => {
    it("lets in whoever can read the entry, and nobody else", async () => {
      await seed(brain, "board-only", doc("For admins."), "restricted");
      expect(await list(admin, "board-only")).toEqual([]);
      expect(await rejection(list(noor, "board-only"))).toBe(
        "There is no such entry",
      );
      expect(
        await rejection(open("For admins", "Hello", noor, "board-only")),
      ).toBe("There is no such entry");
      expect(await rejection(list(noor, "no-such-note"))).toBe(
        "There is no such entry",
      );
    });

    it("refuses someone who is not of the brain, also on a public entry", async () => {
      await seed(brain, "open-letter", doc("For everyone."), "public");
      expect(await rejection(list(visitor, "open-letter"))).toBe(
        "Only people of this brain comment",
      );
      expect(
        await rejection(open("For everyone", "Hi", visitor, "open-letter")),
      ).toBe("Only people of this brain comment");
    });

    it("hides the threads of an entry that was closed to someone", async () => {
      const thread = await open();
      const entry = await stored(brain, "lantern-night");
      await rewrite(brain, "lantern-night", entry.content, "restricted");
      expect(await rejection(list(noor))).toBe("There is no such entry");
      expect(
        await rejection(
          brain.store.act(
            { act: "answer", threadId: thread.id, text: "Still here?" },
            noor,
          ),
        ),
      ).toBe("There is no such entry");
      expect(await list(admin)).toHaveLength(1);
    });

    it("has no comments on a comment", async () => {
      const thread = await open();
      expect(
        await rejection(brain.store.list("comment", thread.id, admin)),
      ).toBe("There is no such entry");
    });

    it("says so when there is no such thread", async () => {
      expect(
        await rejection(
          brain.store.act({ act: "resolve", threadId: "note:x:1" }, noor),
        ),
      ).toBe("There is no such thread");
    });
  });

  describe("the thread", () => {
    it("takes answers in order", async () => {
      const thread = await open();
      brain.clock.now = new Date("2026-12-24T14:11:00.000Z");
      const answered = await brain.store.act(
        { act: "answer", threadId: thread.id, text: "It is 23:30 that night." },
        tomas,
      );
      expect(answered?.remarks.map(({ name, text }) => [name, text])).toEqual([
        ["Noor Reed", "Is eleven right?"],
        ["Tomas Lund", "It is 23:30 that night."],
      ]);
      expect(answered?.remarks[1]?.at).toBe("2026-12-24T14:11:00.000Z");
    });

    it("keeps both of two answers given at the same moment", async () => {
      const thread = await open();
      await Promise.all(
        ["One", "Two", "Three", "Four"].map((text, index) =>
          brain.store.act(
            { act: "answer", threadId: thread.id, text },
            index % 2 ? noor : tomas,
          ),
        ),
      );
      const [now] = await list();
      expect(now?.remarks.map((remark) => remark.text).sort()).toEqual(
        ["Four", "Is eleven right?", "One", "Three", "Two"].sort(),
      );
    });

    it("is resolved by any reader, and opened again", async () => {
      const thread = await open();
      brain.clock.now = new Date("2026-12-24T14:20:00.000Z");
      const resolved = await brain.store.act(
        { act: "resolve", threadId: thread.id },
        tomas,
      );
      expect(resolved?.resolved).toEqual({
        by: "user-tomas",
        name: "Tomas Lund",
        at: "2026-12-24T14:20:00.000Z",
      });
      // Resolving again changes nothing about who did.
      const again = await brain.store.act(
        { act: "resolve", threadId: thread.id },
        noor,
      );
      expect(again?.resolved?.by).toBe("user-tomas");
      const reopened = await brain.store.act(
        { act: "reopen", threadId: thread.id },
        noor,
      );
      expect(reopened?.resolved).toBeUndefined();
      expect(reopened?.remarks).toEqual(thread.remarks);
    });

    it("is removed by whoever opened it, or an admin, and nobody else", async () => {
      const mine = await open(PASSAGE, "Mine");
      const other = await open("Volunteers meet", "Other");
      expect(
        await rejection(
          brain.store.act({ act: "remove", threadId: mine.id }, tomas),
        ),
      ).toBe("Only whoever opened a thread, or an admin, can remove it");
      expect(
        await brain.store.act({ act: "remove", threadId: mine.id }, noor),
      ).toBeUndefined();
      await brain.store.act({ act: "remove", threadId: other.id }, admin);
      expect(await list()).toEqual([]);
    });

    it("is attached to other words", async () => {
      const thread = await open();
      const entry = await stored(brain, "lantern-night");
      const attached = await brain.store.act(
        {
          act: "attach",
          threadId: thread.id,
          passage: passageOf(entry.content, "bring the boats in"),
        },
        tomas,
      );
      expect(attached?.passage.quote).toBe("bring the boats in");
      expect(attached?.remarks).toEqual(thread.remarks);
    });
  });

  describe("an entry that changes", () => {
    const quotes = async (): Promise<string[]> =>
      (await list(admin)).map((thread) => thread.passage.quote);

    it("renews the words of a passage that was corrected", async () => {
      await open();
      const entry = await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace("at eleven", "at half past eleven")),
      );
      await brain.store.entryChanged(entry, entry.content);
      expect(await quotes()).toEqual([
        "The lanterns go out at half past eleven, before the last ferry.",
      ]);
    });

    it("renews what stands around a passage that itself did not change", async () => {
      await open("at eleven");
      const entry = await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace("The lanterns go out", "All lights go out")),
      );
      await brain.store.entryChanged(entry, entry.content);
      const [thread] = await list();
      expect(thread?.passage.quote).toBe("at eleven");
      expect(thread?.passage.before.endsWith("All lights go out ")).toBe(true);
    });

    it("leaves a thread alone whose passage is gone", async () => {
      const thread = await open();
      const entry = await rewrite(
        brain,
        "lantern-night",
        doc(
          BODY.replace(PASSAGE, "Everything ends when the harbor master says."),
        ),
      );
      await brain.store.entryChanged(entry, entry.content);
      expect(await list()).toEqual([thread]);
    });

    it("leaves a resolved thread as it was resolved", async () => {
      const thread = await open();
      await brain.store.act({ act: "resolve", threadId: thread.id }, noor);
      const entry = await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace("at eleven", "at half past eleven")),
      );
      await brain.store.entryChanged(entry, entry.content);
      expect(await quotes()).toEqual([PASSAGE]);
    });

    it("follows a sentence rewritten where it stood, given both versions", async () => {
      await open();
      await open("Volunteers meet at the boathouse", "When?", tomas);
      const before = await stored(brain, "lantern-night");
      const rewritten =
        "The harbor lights stay on until the last ferry has left.";
      const after = await rewrite(
        brain,
        "lantern-night",
        doc(
          BODY.replace(PASSAGE, rewritten).replace(
            "boathouse",
            "harbor office",
          ),
        ),
      );
      await brain.store.entryChanged(after, after.content);
      // Without the older version, a rewritten sentence is not found, and
      // of the words that replaced another only the first is taken.
      expect(await quotes()).toEqual([
        PASSAGE,
        "Volunteers meet at the harbor",
      ]);
      expect(
        await brain.store.follow(
          "note",
          "lantern-night",
          before.content,
          after.content,
        ),
      ).toBe(2);
      expect(await quotes()).toEqual([
        rewritten,
        "Volunteers meet at the harbor office",
      ]);
    });

    it("keeps a passage whole when words are added inside it, left to the writer's two versions", async () => {
      const thread = await open();
      const before = await stored(brain, "lantern-night");
      const after = await rewrite(
        brain,
        "lantern-night",
        before.content.replace("at eleven", "at half past eleven"),
      );
      // Heard of first, as from a writer that follows: nothing is guessed.
      await brain.store.entryChanged(after, after.content, true);
      expect((await list())[0]?.passage.quote).toBe(thread.passage.quote);
      await brain.store.follow(
        "note",
        "lantern-night",
        before.content,
        after.content,
      );
      expect((await list())[0]?.passage.quote).toBe(
        "The lanterns go out at half past eleven, before the last ferry.",
      );
    });

    it("follows nothing when the passage was removed", async () => {
      const thread = await open();
      const before = await stored(brain, "lantern-night");
      const after = await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace(`${PASSAGE}\n\n`, "")),
      );
      expect(
        await brain.store.follow(
          "note",
          "lantern-night",
          before.content,
          after.content,
        ),
      ).toBe(0);
      expect(await list()).toEqual([thread]);
    });

    it("closes its threads with it, and opens them again", async () => {
      await open();
      const entry = await stored(brain, "lantern-night");
      const closed = await rewrite(
        brain,
        "lantern-night",
        entry.content,
        "restricted",
      );
      await brain.store.entryChanged(closed, closed.content);
      const visibility = async (): Promise<string[]> =>
        (
          await brain.service.listEntities({
            entityType: "comment",
            options: { filter: { visibilityScope: "restricted" } },
          })
        ).map((thread) => thread.visibility);
      expect(await visibility()).toEqual(["restricted"]);
      const opened = await rewrite(
        brain,
        "lantern-night",
        entry.content,
        "public",
      );
      await brain.store.entryChanged(opened, opened.content);
      expect(await visibility()).toEqual(["shared"]);
    });

    it("moves its threads to its new name", async () => {
      const thread = await open();
      await brain.service.renameEntity({
        entityType: "note",
        id: "lantern-night",
        newId: "lantern-evening",
      });
      expect(
        await brain.store.entryRenamed(
          "note",
          "lantern-night",
          "lantern-evening",
        ),
      ).toEqual(["note:lantern-evening:20261224T140200Z"]);
      const [moved] = await list(noor, "lantern-evening");
      expect(moved).toEqual({
        ...thread,
        id: "note:lantern-evening:20261224T140200Z",
        entityId: "lantern-evening",
      });
    });

    describe("while its entry gets a new name", () => {
      const oldId = "note:lantern-night:20261224T140200Z";
      const newId = "note:lantern-evening:20261224T140200Z";

      /**
       * Move the threads of the entry to its new name, with `meanwhile` done
       * once the thread is there and still under its old name too.
       */
      async function moveWhile(
        meanwhile: () => Promise<unknown>,
      ): Promise<CommentThread[]> {
        await open();
        await seed(brain, "lantern-evening");
        const remove = brain.service.deleteEntity.bind(brain.service);
        brain.service.deleteEntity = async (request): Promise<boolean> => {
          brain.service.deleteEntity = remove;
          await meanwhile();
          return remove(request);
        };
        await brain.store.entryRenamed(
          "note",
          "lantern-night",
          "lantern-evening",
        );
        expect(await list()).toEqual([]);
        return list(noor, "lantern-evening");
      }

      const answer = (
        id: string,
        text: string,
      ): Promise<CommentThread | undefined> =>
        brain.store.act({ act: "answer", threadId: id, text }, tomas);

      it("keeps a remark that is added", async () => {
        const [moved] = await moveWhile(() => answer(oldId, "Make it ten."));
        expect(moved?.entityId).toBe("lantern-evening");
        expect(moved?.remarks.map(({ text }) => text)).toEqual([
          "Is eleven right?",
          "Make it ten.",
        ]);
      });

      it("keeps the remarks added under both names", async () => {
        const [moved] = await moveWhile(async () => {
          await answer(newId, "Under the new name.");
          await answer(oldId, "Under the old name.");
        });
        expect(moved?.remarks.map(({ text }) => text).sort()).toEqual([
          "Is eleven right?",
          "Under the new name.",
          "Under the old name.",
        ]);
      });

      it("stays resolved when someone resolves it", async () => {
        const [moved] = await moveWhile(() =>
          brain.store.act({ act: "resolve", threadId: oldId }, noor),
        );
        expect(moved?.resolved).toMatchObject({ by: noor.userId });
      });

      it("stays removed when someone removes it", async () => {
        const threads = await moveWhile(() =>
          brain.store.act({ act: "remove", threadId: oldId }, noor),
        );
        expect(threads).toEqual([]);
      });
    });

    it("takes its threads with it when it is removed", async () => {
      await open();
      await open("Volunteers meet", "When?");
      await brain.service.deleteEntity({
        entityType: "note",
        id: "lantern-night",
      });
      expect(await brain.store.entryRemoved("note", "lantern-night")).toBe(2);
      expect(
        await brain.service.listEntities({
          entityType: "comment",
          options: { filter: { visibilityScope: "restricted" } },
        }),
      ).toEqual([]);
    });
  });
});
