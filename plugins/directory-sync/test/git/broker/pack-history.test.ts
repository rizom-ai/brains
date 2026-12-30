import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { sha256Hex } from "@brains/utils/hash";
import { CheckoutOperationExecutor } from "../../../src/lib/broker/checkout-executor";
import { packHistory } from "../../../src/lib/broker/git-pack";
import { runGit } from "../real-git";

/**
 * Managed Git never maintains itself, so every commit used to leave its files
 * behind one by one: a brain with 118,000 commits held 450,000 of them, and
 * could no longer be backed up.
 */

let scratch: string | undefined;

afterEach(async () => {
  if (scratch) await rm(scratch, { recursive: true, force: true });
  scratch = undefined;
});

const loose = async (checkout: string): Promise<number> =>
  Number((await runGit(["count-objects"], checkout)).split(" ")[0]);

const packs = async (checkout: string): Promise<number> =>
  (await readdir(join(checkout, ".git/objects/pack"))).filter((name) =>
    name.endsWith(".pack"),
  ).length;

/** Unpacked objects that belong to the history, as commits leave them. */
async function commitFiles(
  checkout: string,
  from: number,
  count: number,
): Promise<void> {
  await Promise.all(
    Array.from({ length: count }, (_, i) =>
      writeFile(join(checkout, `note-${from + i}.md`), `note ${from + i}\n`),
    ),
  );
  await runGit(["add", "-A"], checkout);
  await runGit(["commit", "-qm", `notes from ${from}`], checkout);
}

async function checkoutWith(count: number): Promise<string> {
  scratch = await mkdtemp(join(tmpdir(), "pack-history-"));
  const checkout = join(scratch, "checkout");
  await runGit(["init", "-q", "--initial-branch=main", checkout], scratch);
  await runGit(["config", "user.name", "Test"], checkout);
  await runGit(["config", "user.email", "test@example.com"], checkout);
  await commitFiles(checkout, 0, count);
  return checkout;
}

describe("packing the history", () => {
  it("packs what commits left behind, and loses nothing", async () => {
    const checkout = await checkoutWith(1_100);
    const history = await runGit(["rev-list", "--objects", "HEAD"], checkout);
    expect(await loose(checkout)).toBeGreaterThan(1_100);

    expect(await packHistory(checkout)).toBe(true);

    expect(await loose(checkout)).toBe(0);
    expect(await packs(checkout)).toBe(1);
    expect(await runGit(["rev-list", "--objects", "HEAD"], checkout)).toBe(
      history,
    );
    await runGit(["fsck", "--strict"], checkout);
    expect(await runGit(["status", "--porcelain"], checkout)).toBe("");
  }, 60_000);

  it("joins the packs too, so they do not pile up instead", async () => {
    const checkout = await checkoutWith(1_100);
    const rounds = [1, 2, 3, 4, 5, 6];
    await rounds.reduce(async (previous, round) => {
      await previous;
      expect(await packHistory(checkout)).toBe(true);
      await commitFiles(checkout, round * 2_000, 1_100);
    }, Promise.resolve());

    expect(await packs(checkout)).toBeLessThanOrEqual(3);
  }, 60_000);

  it("leaves a small number of files alone", async () => {
    const checkout = await checkoutWith(20);

    expect(await packHistory(checkout)).toBe(false);

    expect(await packs(checkout)).toBe(0);
  }, 60_000);

  it("follows a sync without holding it up, and waits out the start", async () => {
    const checkout = await checkoutWith(1_100);
    const executorAfter = (packEveryMs: number): CheckoutOperationExecutor =>
      new CheckoutOperationExecutor({
        logger: createSilentLogger(),
        dataDir: checkout,
        branch: "main",
        remoteUrl: "",
        remoteFingerprint: sha256Hex(""),
        timeoutMs: 30_000,
        authorName: "Test",
        authorEmail: "test@example.com",
        packEveryMs,
      });

    const starting = executorAfter(60_000);
    await starting.execute({ name: "commit" });
    await starting.execute({ name: "get-status" });
    expect(await packs(checkout)).toBe(0);

    const running = executorAfter(0);
    // Reading changes nothing, so there is nothing new to pack.
    await running.execute({ name: "get-status" });
    await running.execute({ name: "get-status" });
    expect(await packs(checkout)).toBe(0);

    await running.execute({ name: "commit" });
    expect(await packs(checkout)).toBe(0);
    // The packing took the turn after the commit, before this one.
    await running.execute({ name: "get-status" });
    expect(await packs(checkout)).toBe(1);
    expect(await loose(checkout)).toBe(0);
  }, 60_000);
});
