import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CommentRefusal } from "../src/lib/thread-store";
import {
  BODY,
  PASSAGE,
  doc,
  noor,
  openBrain,
  seed,
  tomas,
  visitor,
  type Brain,
} from "./helpers/store";

const passage = { quote: PASSAGE, before: "", after: "" };

describe("what is open to one person across the brain", () => {
  let dir: string;
  let brain: Brain;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "comments-concerning-"));
    brain = await openBrain(dir);
    await seed(brain, "lantern-night");
    await seed(brain, "boat-roster", doc(BODY, "Boat roster"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function open(
    entityId: string,
    text: string,
    at: string,
    person = tomas,
  ): Promise<string> {
    brain.clock.now = new Date(at);
    const answer = await brain.store.act(
      { act: "open", entityType: "note", entityId, passage, text },
      person,
    );
    if (!answer) throw new Error("No thread was opened");
    return answer.id;
  }

  it("lists open threads on entries they can read, last said first, with the entry", async () => {
    const first = await open(
      "lantern-night",
      "Is eleven right?",
      "2026-12-24T14:02:00.000Z",
    );
    const second = await open(
      "boat-roster",
      "Who brings the boats in?",
      "2026-12-24T15:00:00.000Z",
    );
    brain.clock.now = new Date("2026-12-24T16:00:00.000Z");
    await brain.store.act(
      { act: "answer", threadId: first, text: "Yes." },
      noor,
    );

    const concerning = await brain.store.concerning(noor, 10);
    expect(
      concerning.map(({ thread, entry, theirs }) => [
        thread.id,
        entry.id,
        theirs,
      ]),
    ).toEqual([
      [first, "lantern-night", true],
      [second, "boat-roster", false],
    ]);
    expect(
      (await brain.store.concerning(noor, 1)).map(({ thread }) => thread.id),
    ).toEqual([first]);
  });

  it("leaves out a resolved thread, and brings it back when it is reopened", async () => {
    const id = await open(
      "lantern-night",
      "Is eleven right?",
      "2026-12-24T14:02:00.000Z",
    );
    await brain.store.act({ act: "resolve", threadId: id }, noor);
    expect(await brain.store.concerning(noor, 10)).toEqual([]);
    await brain.store.act({ act: "reopen", threadId: id }, noor);
    expect(await brain.store.concerning(noor, 10)).toHaveLength(1);
  });

  it("leaves out a thread on an entry the person cannot read", async () => {
    await seed(
      brain,
      "board-minutes",
      doc(BODY, "Board minutes"),
      "restricted",
    );
    brain.clock.now = new Date("2026-12-24T14:02:00.000Z");
    await brain.store.act(
      {
        act: "open",
        entityType: "note",
        entityId: "board-minutes",
        passage,
        text: "Private.",
      },
      { ...tomas, permissionLevel: "admin" },
    );
    expect(await brain.store.concerning(noor, 10)).toEqual([]);
    expect(
      await brain.store.concerning({ ...noor, permissionLevel: "admin" }, 10),
    ).toHaveLength(1);
  });

  it("lists what the brain proposes to the people it was said among, and to nobody else", async () => {
    await brain.store.propose({
      entityType: "note",
      entityId: "lantern-night",
      quote: PASSAGE,
      key: "eleven",
      conversationId: "conv-harbor",
      place: "#harbor",
      audience: [noor.userId],
      remarks: [
        {
          by: tomas.userId,
          name: tomas.displayName,
          at: "2026-12-24T13:00:00.000Z",
          text: "Eleven is too early.",
        },
      ],
    });
    const mine = await brain.store.concerning(noor, 10);
    expect(mine.map(({ thread }) => thread.proposed)).toEqual([
      { place: "#harbor" },
    ]);
    expect(await brain.store.concerning(tomas, 10)).toEqual([]);
  });

  it("is refused to someone who is no person of the brain", async () => {
    await expect(brain.store.concerning(visitor, 10)).rejects.toBeInstanceOf(
      CommentRefusal,
    );
  });
});
