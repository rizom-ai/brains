import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { CommentProposal, CommentThread } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/entity-service";
import { createTestDirectory } from "@brains/test-utils";
import { ThreadStore } from "../src/lib/thread-store";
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

/** What the brain took from a conversation: Tomas asked, Noor answered. */
const fromTheRoom: CommentProposal = {
  entityType: "note",
  entityId: "lantern-night",
  quote: "The lanterns go out at eleven",
  remarks: [
    {
      by: tomas.userId,
      name: tomas.displayName,
      at: "2026-12-24T13:40:00.000Z",
      text: "Is eleven right? The last ferry leaves at 22:40.",
    },
    {
      by: noor.userId,
      name: noor.displayName,
      at: "2026-12-24T13:42:00.000Z",
      text: "On festival nights it leaves at 23:45.",
    },
  ],
  conversationId: "room-lantern-night",
  place: "Lantern night",
  key: "room-lantern-night:12",
};

describe("comments the brain proposes", () => {
  let directory: Awaited<ReturnType<typeof createTestDirectory>>;
  let brain: Brain;
  beforeEach(async () => {
    directory = await createTestDirectory("comment-proposals");
    brain = await openBrain(directory.dir);
    await seed(brain, "lantern-night");
  });
  afterEach(async () => {
    brain.service.close();
    await directory.cleanup();
  });

  const threads = (person = noor): Promise<CommentThread[]> =>
    brain.store.list("note", "lantern-night", person);
  const proposals = (person = noor): Promise<CommentThread[]> =>
    brain.store.proposals("note", "lantern-night", person);

  /** The store as someone uses it who is overtaken just before their first delete. */
  function storeDeletingAfter(overtake: () => Promise<void>): ThreadStore {
    const { service } = brain;
    const pending = [overtake];
    return new ThreadStore({
      reads: service,
      writes: {
        createEntity: (...request): ReturnType<typeof service.createEntity> =>
          service.createEntity(...request),
        updateEntity: (...request): ReturnType<typeof service.updateEntity> =>
          service.updateEntity(...request),
        deleteEntity: async (request): Promise<boolean> => {
          await pending.pop()?.();
          return service.deleteEntity(request);
        },
      },
      now: (): Date => brain.clock.now,
    });
  }

  it("keeps a proposal apart from the threads until a person accepts it", async () => {
    expect(await brain.store.propose(fromTheRoom)).toBe("proposed");

    expect(await threads()).toEqual([]);
    const [proposal] = await proposals();
    expect(proposal).toMatchObject({
      entityType: "note",
      entityId: "lantern-night",
      proposed: { place: "Lantern night" },
      // When it was said, not when the brain noticed.
      created: "2026-12-24T13:40:00.000Z",
      remarks: fromTheRoom.remarks,
    });
    // The entry's own words and what stands around them, as for any thread.
    expect(proposal?.passage.quote).toBe("The lanterns go out at eleven");
    expect(proposal?.passage.after.startsWith(", before the last ferry")).toBe(
      true,
    );
  });

  it("becomes a thread like any other once accepted, in the words that were said", async () => {
    await brain.store.propose(fromTheRoom);
    const [proposal] = await proposals();

    const accepted = await brain.store.act(
      { act: "accept", threadId: proposal?.id ?? "" },
      admin,
    );

    expect(accepted?.proposed).toBeUndefined();
    expect(accepted?.remarks).toEqual(fromTheRoom.remarks);
    expect(await proposals()).toEqual([]);
    expect((await threads()).map(({ id }) => id)).toEqual([proposal?.id ?? ""]);
    // Whoever said the first words opened it: they may remove it.
    expect(
      await brain.store.act(
        { act: "remove", threadId: proposal?.id ?? "" },
        tomas,
      ),
    ).toBeUndefined();
  });

  it("is gone once dismissed", async () => {
    await brain.store.propose(fromTheRoom);
    const [proposal] = await proposals();

    await brain.store.act(
      { act: "dismiss", threadId: proposal?.id ?? "" },
      noor,
    );

    expect(await proposals()).toEqual([]);
    expect(await threads()).toEqual([]);
  });

  it("stays a thread when it is accepted while someone dismisses it", async () => {
    await brain.store.propose(fromTheRoom);
    const threadId = (await proposals())[0]?.id ?? "";
    // Accepted between this dismissal's look and its delete.
    const late = storeDeletingAfter(async () => {
      await brain.store.act({ act: "accept", threadId }, tomas);
    });

    expect(await rejection(late.act({ act: "dismiss", threadId }, noor))).toBe(
      "There is no such proposal",
    );

    expect((await threads()).map(({ id }) => id)).toEqual([threadId]);
  });

  it("is dismissed all the same when only its passage moved meanwhile", async () => {
    await brain.store.propose(fromTheRoom);
    const threadId = (await proposals())[0]?.id ?? "";
    const late = storeDeletingAfter(async () => {
      const changed = await rewrite(
        brain,
        "lantern-night",
        doc(BODY.replace("at eleven, before", "at eleven, well before")),
      );
      await brain.store.entryChanged(changed, changed.content);
    });

    await late.act({ act: "dismiss", threadId }, noor);

    expect(await proposals()).toEqual([]);
    expect(await threads()).toEqual([]);
  });

  it("is proposed once, however often the same conversation is read", async () => {
    expect(await brain.store.propose(fromTheRoom)).toBe("proposed");
    expect(await brain.store.propose(fromTheRoom)).toBe("duplicate");
    expect(await proposals()).toHaveLength(1);

    // Accepted, it is still the same thing said in the same place.
    const [proposal] = await proposals();
    await brain.store.act(
      { act: "accept", threadId: proposal?.id ?? "" },
      noor,
    );
    expect(await brain.store.propose(fromTheRoom)).toBe("duplicate");
    expect(await threads()).toHaveLength(1);
  });

  it("proposes nothing on words the entry does not have, or on no entry", async () => {
    expect(
      await brain.store.propose({
        ...fromTheRoom,
        quote: "The fireworks start at midnight on the west pier",
      }),
    ).toBe("no-passage");
    expect(
      await brain.store.propose({ ...fromTheRoom, entityId: "no-such-note" }),
    ).toBe("no-entry");
    expect(await proposals()).toEqual([]);
  });

  it("shows a proposal only to the people it was said among", async () => {
    await brain.store.propose({
      ...fromTheRoom,
      audience: [tomas.userId, noor.userId],
    });
    const [proposal] = await proposals(noor);
    expect(proposal).toBeDefined();

    expect(await proposals(admin)).toEqual([]);
    expect(
      await rejection(
        brain.store.act({ act: "accept", threadId: proposal?.id ?? "" }, admin),
      ),
    ).toBe("There is no such thread");
    expect(
      await rejection(
        brain.store.act(
          { act: "dismiss", threadId: proposal?.id ?? "" },
          admin,
        ),
      ),
    ).toBe("There is no such thread");

    // Accepted by one of them, everyone who reads the entry reads it.
    await brain.store.act(
      { act: "accept", threadId: proposal?.id ?? "" },
      tomas,
    );
    expect(await threads(admin)).toHaveLength(1);
  });

  /** The `comment` records a plain read gives at a permission level. */
  const records = (
    level: "admin" | "trusted",
  ): ReturnType<Brain["service"]["listEntities"]> =>
    brain.service.listEntities({
      entityType: "comment",
      options: {
        filter: { visibilityScope: permissionToVisibilityScope(level) },
      },
    });

  it("is no record a plain read gives the team while it is for some of them only", async () => {
    await brain.store.propose({ ...fromTheRoom, audience: [tomas.userId] });

    expect(await records("trusted")).toEqual([]);
    // As any restricted record: an admin's plain read has it.
    expect(await records("admin")).toHaveLength(1);
    // Those it was said among still have it from the comments service.
    expect(await proposals(tomas)).toHaveLength(1);
    expect(await proposals(noor)).toEqual([]);
  });

  it("stays from the team's plain reads when its entry changes, is renamed or is made public", async () => {
    await brain.store.propose({ ...fromTheRoom, audience: [tomas.userId] });
    const changed = await rewrite(
      brain,
      "lantern-night",
      doc(BODY.replace("go out at eleven", "go out at half past eleven")),
      "public",
    );
    await brain.store.entryChanged(changed, changed.content);
    expect(await records("trusted")).toEqual([]);
    expect(await proposals(tomas)).toHaveLength(1);

    await seed(brain, "lantern-evening", changed.content);
    await brain.store.entryRenamed("note", "lantern-night", "lantern-evening");
    expect(await records("trusted")).toEqual([]);
    expect(
      await brain.store.proposals("note", "lantern-evening", tomas),
    ).toHaveLength(1);
  });

  it("is read as its entry is once one of its people accepts it", async () => {
    await seed(brain, "harbor-agreement", doc(BODY, "Harbor"), "restricted");
    const audience = [tomas.userId, admin.userId];
    await brain.store.propose({ ...fromTheRoom, audience });
    await brain.store.propose({
      ...fromTheRoom,
      entityId: "harbor-agreement",
      audience,
    });
    const [open] = await proposals(tomas);
    await brain.store.act({ act: "accept", threadId: open?.id ?? "" }, tomas);
    const [closed] = await brain.store.proposals(
      "note",
      "harbor-agreement",
      admin,
    );
    await brain.store.act({ act: "accept", threadId: closed?.id ?? "" }, admin);

    expect((await records("trusted")).map(({ id }) => id)).toEqual([
      open?.id ?? "",
    ]);
    expect(await records("admin")).toHaveLength(2);
  });

  it("is taken from the team's plain reads when it was stored before that was so", async () => {
    await brain.store.propose({ ...fromTheRoom, audience: [tomas.userId] });
    await brain.store.propose({ ...fromTheRoom, key: "for-everyone" });
    const stored = await records("admin");
    const limited = stored.find(({ metadata }) => metadata["proposedFor"]);
    const open = stored.find(({ metadata }) => !metadata["proposedFor"]);
    if (!limited || !open) throw new Error("Two proposals were not stored");
    await brain.service.updateEntity({
      entity: { ...limited, visibility: "shared" },
    });
    expect(await records("trusted")).toHaveLength(2);
    const failed: string[] = [];
    const repair = (): Promise<number> =>
      brain.store.narrowProposals((id) => failed.push(id));

    expect(await repair()).toBe(1);

    expect((await records("trusted")).map(({ id }) => id)).toEqual([open.id]);
    expect(await proposals(tomas)).toHaveLength(2);
    expect(await repair()).toBe(0);
    expect(failed).toEqual([]);
  });

  it("is no thread to answer, resolve or attach while it is a proposal", async () => {
    await brain.store.propose(fromTheRoom);
    const [proposal] = await proposals();
    const threadId = proposal?.id ?? "";

    expect(
      await rejection(
        brain.store.act({ act: "answer", threadId, text: "Agreed." }, noor),
      ),
    ).toBe("There is no such thread");
    expect(
      await rejection(brain.store.act({ act: "resolve", threadId }, noor)),
    ).toBe("There is no such thread");
  });

  it("accepts and dismisses only what is a proposal", async () => {
    const opened = await brain.store.act(
      {
        act: "open",
        entityType: "note",
        entityId: "lantern-night",
        passage: { quote: PASSAGE, before: "", after: "" },
        text: "Is eleven right?",
      },
      noor,
    );
    const threadId = opened?.id ?? "";

    expect(
      await rejection(brain.store.act({ act: "accept", threadId }, noor)),
    ).toBe("There is no such proposal");
    expect(
      await rejection(brain.store.act({ act: "dismiss", threadId }, noor)),
    ).toBe("There is no such proposal");
    expect(await threads()).toHaveLength(1);
  });

  it("is for people of the brain who can read the entry", async () => {
    await seed(brain, "harbor-agreement", doc(BODY, "Harbor"), "restricted");
    await brain.store.propose({
      ...fromTheRoom,
      entityId: "harbor-agreement",
    });

    expect(
      await rejection(brain.store.proposals("note", "lantern-night", visitor)),
    ).toBe("Only people of this brain comment");
    expect(
      await rejection(brain.store.proposals("note", "harbor-agreement", noor)),
    ).toBe("There is no such entry");
    expect(
      await brain.store.proposals("note", "harbor-agreement", admin),
    ).toHaveLength(1);
  });

  it("stays with its passage while the entry changes, and leaves with its entry", async () => {
    await brain.store.propose(fromTheRoom);
    const before = (await stored(brain, "lantern-night")).content;
    const changed = await rewrite(
      brain,
      "lantern-night",
      doc(BODY.replace("go out at eleven", "go out at half past eleven")),
    );
    // As Studio saves: both versions are handed over.
    await brain.store.follow("note", "lantern-night", before, changed.content);

    expect((await proposals())[0]?.passage.quote).toBe(
      "The lanterns go out at half past eleven",
    );

    expect(await brain.store.entryRemoved("note", "lantern-night")).toBe(1);
  });
});
