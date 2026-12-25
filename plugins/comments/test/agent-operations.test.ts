import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OperatorCaller } from "@brains/sdk/services";
import {
  commentOperations,
  type CommentOperations,
} from "../src/lib/agent-operations";
import {
  BODY,
  doc,
  noor,
  openBrain,
  rejection,
  seed,
  tomas,
  type Brain,
} from "./helpers/store";

function asking(
  userId: string,
  displayName: string | undefined,
  permission: OperatorCaller["permission"] = "trusted",
): OperatorCaller {
  return {
    actor: { id: userId, ...(displayName ? { displayName } : {}) },
    ref: { kind: "user", userId },
    permission,
    isAnchor: false,
  };
}
const asNoor = asking(noor.userId, noor.displayName);
const asTomas = asking(tomas.userId, tomas.displayName);

describe("comments as the brain reads and writes them for someone", () => {
  let dir: string;
  let brain: Brain;
  let comments: CommentOperations;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "comment-operations-"));
    brain = await openBrain(dir);
    await seed(brain, "lantern-night");
    comments = commentOperations({
      store: brain.store,
      nameOf: async (userId) => (userId === "user-jo" ? "Jo Arden" : undefined),
    });
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const entry = { entityType: "note", entityId: "lantern-night" };

  it("opens a thread on the words of the entry, under the name of who asked", async () => {
    const { threadId } = await comments.comment(asNoor, {
      ...entry,
      quote: "The lanterns go out at eleven",
      text: "Is eleven right?",
    });

    expect((await comments.list(asTomas, entry)).threads).toEqual([
      {
        id: threadId,
        quote: "The lanterns go out at eleven",
        resolved: false,
        remarks: [
          {
            name: "Noor Reed",
            at: "2026-12-24T14:02:00.000Z",
            text: "Is eleven right?",
          },
        ],
      },
    ]);
  });

  it("keeps the entry's own words when the quote is close to them", async () => {
    await comments.comment(asNoor, {
      ...entry,
      quote: "the lanterns go out at 11, before the last ferry",
      text: "Is eleven right?",
    });
    const [thread] = (await comments.list(asNoor, entry)).threads;
    expect(thread?.quote).toBe(
      "The lanterns go out at eleven, before the last ferry",
    );
  });

  it("refuses a comment on words the entry does not have", async () => {
    expect(
      await rejection(
        comments.comment(asNoor, {
          ...entry,
          quote: "The fireworks start at midnight",
          text: "Too late.",
        }),
      ),
    ).toMatch(/not in the entry/);
    expect((await comments.list(asNoor, entry)).threads).toEqual([]);
  });

  it("answers, resolves and reopens a thread as who asked", async () => {
    const { threadId } = await comments.comment(asNoor, {
      ...entry,
      quote: "The lanterns go out at eleven",
      text: "Is eleven right?",
    });
    await comments.reply(asTomas, { threadId, text: "Yes, I checked." });
    await comments.settle(asTomas, "resolve", { threadId });

    const [resolved] = (await comments.list(asNoor, entry)).threads;
    expect(resolved).toMatchObject({
      resolved: true,
      remarks: [{ name: "Noor Reed" }, { name: "Tomas Lund" }],
    });

    await comments.settle(asNoor, "reopen", { threadId });
    expect((await comments.list(asNoor, entry)).threads[0]?.resolved).toBe(
      false,
    );
  });

  it("looks up the name of someone the conversation did not name", async () => {
    await comments.comment(asking("user-jo", undefined), {
      ...entry,
      quote: "The lanterns go out at eleven",
      text: "Fine by me.",
    });
    expect(
      (await comments.list(asNoor, entry)).threads[0]?.remarks[0]?.name,
    ).toBe("Jo Arden");
  });

  it("reads and writes nothing for someone without an account", async () => {
    const guest: OperatorCaller = {
      actor: { id: "discord:42", displayName: "A guest" },
      ref: { kind: "external", externalActorId: "discord:42" },
      permission: "trusted",
      isAnchor: false,
    };
    expect(await rejection(comments.list(guest, entry))).toMatch(
      /Only people of this brain/,
    );
    expect(
      await rejection(
        comments.comment(asking("user-nobody", undefined), {
          ...entry,
          quote: "The lanterns go out at eleven",
          text: "Hello.",
        }),
      ),
    ).toMatch(/Only people of this brain/);
  });

  it("shows no thread of an entry the place it was asked in may not read", async () => {
    await seed(brain, "board-only", doc(BODY, "Board only"), "restricted");
    const hidden = { entityType: "note", entityId: "board-only" };
    await comments.comment(asking("user-admin", "Mira Okafor", "admin"), {
      ...hidden,
      quote: "The lanterns go out at eleven",
      text: "For the board.",
    });

    expect(await rejection(comments.list(asNoor, hidden))).toMatch(
      /no such entry/,
    );
  });
});
