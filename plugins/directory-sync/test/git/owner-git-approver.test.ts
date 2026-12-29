import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  ownerBrain,
  ownerPerson,
  OTHER,
  REPO,
  type OwnerBrain,
} from "./owner-brain";

/**
 * Before every transfer the broker checks that whoever approved the connection
 * may still do so. When not, it waits until somebody who may approves again.
 */

const admin = { admin: true, owner: false, personal: false };
const gone = { admin: false, owner: false, personal: false };

let brain: OwnerBrain;
beforeEach(async () => {
  brain = await ownerBrain();
  brain.write("notes/first.md", "First\n");
  await brain.connect();
  await brain.sync().pull();
  expect(await remoteHead()).toBe(await localHead());
});
afterEach(() => brain.stop());

const remoteHead = (): Promise<string> =>
  brain.github.git(REPO, "rev-parse", "refs/heads/main");
const localHead = (): Promise<string> => brain.git("rev-parse", "HEAD");
const approval = (): unknown => brain.saved.setting?.config.approval;

/** Somebody who may approves it in Studio. */
function approve(by: string): void {
  const { setting } = brain.saved;
  if (!setting) throw new Error("Nothing is connected");
  brain.saved.setting = {
    config: { ...setting.config, approval: { by } },
    paused: false,
  };
}

/** A local change is committed here, and stays here. */
async function expectHeld(reason: string): Promise<void> {
  const before = await remoteHead();
  const asked = brain.github.requests.length;
  brain.write("notes/second.md", "Second\n");
  expect(await brain.sync().commitAndPush()).toMatchObject({ pushed: false });
  await brain.sync().pull();
  expect(await remoteHead()).toBe(before);
  expect(brain.github.requests).toHaveLength(asked);
  expect(await brain.git("status", "--porcelain")).toBe("");
  expect(await localHead()).not.toBe(before);
  expect((await brain.sync().getStatus()).notSyncing).toEqual({
    state: "attention",
    reason: expect.stringContaining(reason),
  });
}

describe("the approver of a connection", () => {
  it("is asked for before every transfer, and stops it when no longer an Admin", async () => {
    brain.people.set("owner", gone);
    await expectHeld("no longer an active Admin");
    expect(brain.saved.setting?.paused).toBe(true);
    expect(approval()).toEqual({ lapsed: "admin" });
  });

  it("does not come back with a restored role: somebody approves it again", async () => {
    brain.people.set("owner", gone);
    await brain.sync().pull();
    brain.people.set("owner", admin);
    await brain.restart();
    await expectHeld("approval required");

    brain.people.set("ada", admin);
    approve("ada");
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
    expect((await brain.sync().getStatus()).notSyncing).toBeUndefined();
  });

  it("does not come back with a restored list either", async () => {
    await brain.restart([OTHER]);
    await expectHeld("no longer approves this repository");
    await brain.restart();
    await expectHeld("no longer approves this repository");
    approve("owner");
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
  });

  it.each([
    [
      "the brain belongs to somebody else",
      { ...ownerPerson, owner: false },
      "no longer the person this brain belongs to",
    ],
    [
      "the brain belongs to a team",
      { admin: true, owner: false, personal: false },
      "belongs to a team or an organization",
    ],
    ["they are no longer an Admin", { ...ownerPerson, admin: false }, "Admin"],
  ])(
    "without a list is the brain's own person: stops when %s",
    async (_, person, reason) => {
      await brain.restart(null);
      brain.write("notes/other.md", "Other\n");
      await brain.sync().pull();
      expect(await remoteHead()).toBe(await localHead());

      brain.people.set("owner", person);
      await expectHeld(reason);
      brain.people.set("owner", ownerPerson);
      await expectHeld(reason);
    },
  );

  it("from a list doesn't become a free choice when the list goes", async () => {
    brain.people.set("ada", { ...ownerPerson, owner: false });
    approve("ada");
    await brain.sync().pull();
    await brain.restart(null);
    await expectHeld("no longer the person this brain belongs to");
  });

  it("is missing from a connection made before it was kept, which waits the same way", async () => {
    const { setting } = brain.saved;
    if (!setting) throw new Error("Nothing is connected");
    const { approval: _approval, ...config } = setting.config;
    brain.saved.setting = { config, paused: false };
    await expectHeld("approval required");
    expect(brain.saved).toMatchObject({ setting: { paused: true } });
  });

  it("holds transfers only for now when it can't be looked up", async () => {
    brain.people.delete("owner");
    await expectHeld("could not check who approved");
    expect(brain.saved.setting?.paused).toBe(false);
    brain.people.set("owner", admin);
    await brain.sync().pull();
    expect(await remoteHead()).toBe(await localHead());
  });

  it("stops a transfer that is being prepared", async () => {
    const before = await remoteHead();
    brain.write("notes/second.md", "Second\n");
    brain.github.onRequest = (): void => {
      brain.people.set("owner", gone);
    };
    await brain.sync().commitAndPush();
    expect(await remoteHead()).toBe(before);
    expect((await brain.sync().getStatus()).notSyncing?.reason).toContain(
      "approval required",
    );
  });

  it("stops the purge of deleted entries, here and at the repository", async () => {
    await brain.git("rm", "notes/first.md");
    await brain.sync().commitAndPush();
    const before = [await remoteHead(), await localHead()];
    brain.people.set("owner", gone);
    expect(
      await brain.sync().purgeDeletedHistory({
        directories: ["notes/"],
        deletedBefore: Date.now() + 60_000,
      }),
    ).toMatchObject({ purged: [] });
    expect([await remoteHead(), await localHead()]).toEqual(before);
  });

  it("leaves a connection alone that was changed in the meantime", async () => {
    brain.onPerson = (): void => {
      brain.people.set("owner", gone);
      brain.saved.setting = null;
    };
    await brain.sync().pull();
    expect(brain.saved.setting).toBeNull();
  });
});
