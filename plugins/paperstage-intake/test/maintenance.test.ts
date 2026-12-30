import { describe, expect, it, spyOn } from "bun:test";
import {
  instantiatePluginPackageDefinition,
  type BaseEntity,
} from "@brains/plugins";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPaperstagePastePackage, removeExpired } from "../src";
import { applyClaims } from "../src/intake-claims";
import { runChores } from "../src/maintenance";
import { pastedPaperstageSchema, type PastedPaperstage } from "../src/paste";
import { DAY, brain } from "./brain";

const signal = new AbortController().signal;

describe("the daily maintenance", () => {
  it("does each chore whatever became of the one before it, logs each failure by itself, without an address, and fails", async () => {
    const logger = createMockLogger();
    const done: string[] = [];
    const run = runChores(
      [
        {
          name: "first",
          run: async (): Promise<void> => {
            done.push("first");
          },
        },
        {
          name: "second",
          run: async (): Promise<void> => {
            throw new Error("No room for reader@example.com on the list");
          },
        },
        {
          name: "third",
          run: (): Promise<void> => {
            throw new Error("not even begun");
          },
        },
        {
          name: "fourth",
          run: async (): Promise<void> => {
            done.push("fourth");
          },
        },
      ],
      signal,
      logger,
    );
    await expect(run).rejects.toThrow("Failed: second, third");
    expect(done).toEqual(["first", "fourth"]);
    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenNthCalledWith(
      1,
      "Paperstage maintenance: second failed",
      { error: "No room for [address] on the list" },
    );
    expect(logger.error).toHaveBeenNthCalledWith(
      2,
      "Paperstage maintenance: third failed",
      { error: "not even begun" },
    );
  });

  it("stops between two chores when the brain does, and calls that no failure", async () => {
    const logger = createMockLogger();
    const stop = new AbortController();
    const done: string[] = [];
    const run = runChores(
      [
        {
          name: "first",
          run: async (given): Promise<void> => {
            done.push("first");
            stop.abort(new Error("The brain stops"));
            given.throwIfAborted();
          },
        },
        {
          name: "second",
          run: async (): Promise<void> => {
            done.push("second");
          },
        },
      ],
      stop.signal,
      logger,
    );
    await expect(run).rejects.toThrow("The brain stops");
    expect(done).toEqual(["first"]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("is what the paste package does each day: a chore that fails leaves the others done, and the page closed until one succeeds", async () => {
    const logger = createMockLogger();
    const { harness } = await brain({ domain: "brain.test", logger });
    const [paste] = instantiatePluginPackageDefinition(
      createPaperstagePastePackage(),
      {},
      { name: "@brains/paperstage-intake", version: "0.0.0-test" },
      { pluginId: "paperstage-paste" },
    );
    if (!paste) throw new Error("No plugin");
    await harness.installPlugin(paste);
    const shell = harness.getMockShell();
    const check = shell.getRecurringCheck("paperstage-paste:maintenance");
    if (!check) throw new Error("No maintenance");
    spyOn(harness.getEntityService(), "listEntities").mockRejectedValue(
      new Error("The talks cannot be read"),
    );
    const counting = shell.getRuntimeState().scoped({
      namespace: "paperstage-use-since",
      schema: z.object({ at: z.number() }),
    });
    expect(await counting.get("since")).toBeNull();

    await expect(check.run({ signal })).rejects.toThrow(
      "maintenance unavailable",
    );

    expect(logger.error).toHaveBeenCalledTimes(2);
    for (const chore of ["removing expired talks", "removing unused drawings"])
      expect(logger.error).toHaveBeenCalledWith(
        `Paperstage maintenance: ${chore} failed`,
        { error: "The talks cannot be read" },
      );
    // The last chore was done all the same.
    expect(await counting.get("since")).not.toBeNull();
  });
});

describe("a chore over many records", () => {
  const talk = (id: string): PastedPaperstage =>
    pastedPaperstageSchema.parse({
      id: `paperstage-paste-${id.repeat(64)}`,
      entityType: "paperstage",
      content: "# A talk\n",
      contentHash: `hash-${id}`,
      created: new Date(0).toISOString(),
      updated: new Date(0).toISOString(),
      visibility: "restricted",
      metadata: {
        title: "A talk",
        slug: `paste-${id}`,
        status: "draft",
        expiresAt: new Date(DAY).toISOString(),
      },
    });

  it("removes the other expired talks when one cannot be, and still says so", async () => {
    const { harness } = await brain();
    const entities = harness.getEntityService();
    spyOn(entities, "listEntities").mockResolvedValue(
      ["a", "b", "c"].map(talk),
    );
    const removed: string[] = [];
    spyOn(entities, "deleteEntity").mockImplementation(async ({ id }) => {
      if (id === talk("a").id) throw new Error("This one is locked");
      removed.push(id);
      return true;
    });
    const run = removeExpired(
      { entityReads: entities, entityWrites: entities },
      signal,
      40 * DAY,
    );
    await expect(run).rejects.toThrow("1 of 3 failed: This one is locked");
    expect(removed).toEqual([talk("b").id, talk("c").id]);
  });

  it("applies the other claims when one cannot be, and still says so", async () => {
    const { harness } = await brain();
    const entities = harness.getEntityService();
    const claim = (id: string): BaseEntity => ({
      id: `paperstage-claim-${id}`,
      entityType: "paperstage-claim",
      content: "",
      contentHash: "hash",
      created: new Date(0).toISOString(),
      updated: new Date(0).toISOString(),
      visibility: "restricted",
      metadata: {},
    });
    spyOn(entities, "listEntities").mockResolvedValue(["a", "b"].map(claim));
    const read: string[] = [];
    spyOn(entities, "getEntity").mockImplementation(
      async ({ id }: { id: string }) => {
        read.push(id);
        if (id === claim("a").id) throw new Error("This one is locked");
        return null;
      },
    );
    const run = applyClaims(
      { entityReads: entities, entityWrites: entities },
      signal,
    );
    await expect(run).rejects.toThrow("1 of 2 failed: This one is locked");
    expect(read).toEqual([claim("a").id, claim("b").id]);
  });
});
