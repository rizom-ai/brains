import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { OperationalHealthProvider } from "@brains/plugins";
import { z } from "@brains/utils/zod";

/**
 * What the server leaves beside the databases: `install-nightly-backup.ts`
 * writes `installedAt`, and each backup that reached the bucket replaces it.
 */
const record = z.union([
  z.object({ capturedAt: z.iso.datetime() }),
  z.object({ installedAt: z.iso.datetime() }),
]);

/** Two nights, and the two hours over which a night's start is spread. */
const staleAfterMs = 50 * 60 * 60 * 1000;

const minute = (iso: string): string =>
  `${new Date(iso).toISOString().slice(0, 16).replace("T", " ")} UTC`;

async function readRecord(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined;
    throw error;
  }
}

function parseRecord(text: string): z.output<typeof record> | undefined {
  try {
    return record.parse(JSON.parse(text));
  } catch {
    // Reported by the caller as a record that cannot be read.
    return undefined;
  }
}

/**
 * Whether nightly backups still reach the bucket. The backup runs on the
 * server, outside the brain, so its record is all the brain knows. No record:
 * this brain has no nightly backup, and nothing to report. A problem only
 * warns: a deploy that repairs the backup must still go out.
 */
export function nightlyBackupHealth(
  databaseUrl: string,
  now: () => number = Date.now,
): OperationalHealthProvider {
  return async () => {
    if (!databaseUrl.startsWith("file:")) return { status: "healthy" };
    const directory = dirname(databaseUrl.slice("file:".length));
    const text = await readRecord(
      join(directory, "backups", "nightly-backup.json"),
    );
    if (text === undefined) return { status: "healthy" };
    const backup = parseRecord(text);
    if (backup === undefined)
      return {
        status: "warning",
        message:
          "The record of the nightly backups cannot be read, so their age is unknown",
      };
    const since =
      "capturedAt" in backup ? backup.capturedAt : backup.installedAt;
    if (now() - Date.parse(since) <= staleAfterMs) return { status: "healthy" };
    return {
      status: "warning",
      message:
        "capturedAt" in backup
          ? `Nightly backups have stopped: the newest one is from ${minute(since)}`
          : `Nightly backups do not work: none has succeeded since they were installed on ${minute(since)}`,
    };
  };
}
