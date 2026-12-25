import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nightlyBackupHealth } from "../src/nightly-backup-health";

const now = Date.parse("2026-12-25T12:00:00Z");
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "nightly-backup-health-"));
  await mkdir(join(dir, "backups"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const check = async (marker?: string): Promise<unknown> => {
  if (marker !== undefined)
    await writeFile(join(dir, "backups/nightly-backup.json"), marker);
  return nightlyBackupHealth(`file:${dir}/runtime-state.db`, () => now)();
};

test("a brain without nightly backups has nothing to report", async () => {
  expect(await check()).toEqual({ status: "healthy" });
});

test("one missed night is not yet a problem", async () => {
  expect(await check('{"capturedAt":"2026-12-24T01:30:00Z"}')).toEqual({
    status: "healthy",
  });
});

test("says when the newest point off the server is too old", async () => {
  expect(await check('{"capturedAt":"2026-12-22T01:30:00Z"}')).toEqual({
    status: "warning",
    message:
      "Nightly backups have stopped: the newest one is from 2026-12-22 01:30 UTC",
  });
});

test("says when no backup has succeeded since the installation", async () => {
  expect(await check('{"installedAt":"2026-12-25T01:30:00Z"}')).toEqual({
    status: "healthy",
  });
  expect(await check('{"installedAt":"2026-12-22T01:30:00Z"}')).toEqual({
    status: "warning",
    message:
      "Nightly backups do not work: none has succeeded since they were installed on 2026-12-22 01:30 UTC",
  });
});

test("an unreadable record is not taken for a brain without backups", async () => {
  const unreadable = {
    status: "warning",
    message:
      "The record of the nightly backups cannot be read, so their age is unknown",
  };
  expect(await check("{")).toEqual(unreadable);
  expect(await check("{}")).toEqual(unreadable);
});
