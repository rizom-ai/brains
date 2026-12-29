import { readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { DirectorySyncStressPhase } from "./directory-sync-stress";

/** How a run edits the probe files in its content checkout. */
export interface StressProbeFiles {
  apply(checkoutDir: string, phase: DirectorySyncStressPhase): Promise<void>;
  list(checkoutDir: string): Promise<string[]>;
  remove(checkoutDir: string): Promise<number>;
}

export const stressProbeFiles: StressProbeFiles = {
  apply: applyDirectorySyncStressPhase,
  list: listProbeFiles,
  remove: removeProbeFiles,
};

export async function applyDirectorySyncStressPhase(
  checkoutDir: string,
  phase: DirectorySyncStressPhase,
): Promise<void> {
  const existing = await listProbeFiles(checkoutDir);
  switch (phase.operation) {
    case "add": {
      const toCreate = phase.targetProbeCount - existing.length;
      if (toCreate !== phase.count) {
        throw new Error(
          `${phase.id} expected to add ${phase.count} probes from ${existing.length}`,
        );
      }
      const existingNumbers = existing
        .map(probeNumber)
        .filter((value): value is number => value !== undefined);
      const start =
        existingNumbers.length === 0 ? 1 : Math.max(...existingNumbers) + 1;
      for (let number = start; number < start + toCreate; number += 1) {
        const index = String(number).padStart(3, "0");
        await writeFile(
          join(checkoutDir, `directory-sync-stress-${index}.md`),
          [
            "---",
            `title: "Directory Sync Stress ${index}"`,
            "---",
            "",
            `Deterministic directory-sync stress probe ${index}.`,
            "Payload: abcdefghijklmnopqrstuvwxyz-0123456789-abcdefghijklmnopqrstuvwxyz.",
            "",
          ].join("\n"),
        );
      }
      break;
    }
    case "update": {
      if (existing.length !== phase.count) {
        throw new Error(
          `${phase.id} expected ${phase.count} probes, found ${existing.length}`,
        );
      }
      for (const file of existing) {
        const path = join(checkoutDir, file);
        const content = await readFile(path, "utf8");
        await writeFile(
          path,
          `${content.trimEnd()}\n\nUpdate marker: ${phase.id}.\n`,
        );
      }
      break;
    }
    case "rename": {
      const candidates = existing
        .filter((file) => /^directory-sync-stress-\d+\.md$/.test(file))
        .slice(0, phase.count);
      if (candidates.length !== phase.count) {
        throw new Error(
          `${phase.id} expected ${phase.count} unrenamed probes, found ${candidates.length}`,
        );
      }
      for (const file of candidates) {
        await rename(
          join(checkoutDir, file),
          join(
            checkoutDir,
            file.replace(
              "directory-sync-stress-",
              "directory-sync-stress-renamed-",
            ),
          ),
        );
      }
      break;
    }
    case "delete": {
      if (existing.length !== phase.count) {
        throw new Error(
          `${phase.id} expected ${phase.count} probes, found ${existing.length}`,
        );
      }
      await Promise.all(
        existing.map((file) => rm(join(checkoutDir, file), { force: true })),
      );
      break;
    }
  }
}

export async function listProbeFiles(checkoutDir: string): Promise<string[]> {
  const files = await readdir(checkoutDir);
  return files
    .filter(
      (file) =>
        /^directory-sync-stress-(?:renamed-)?\d+\.md$/.test(file) &&
        !file.includes("/"),
    )
    .sort();
}

export async function removeProbeFiles(checkoutDir: string): Promise<number> {
  const files = await listProbeFiles(checkoutDir);
  await Promise.all(
    files.map((file) => rm(join(checkoutDir, file), { force: true })),
  );
  return files.length;
}

function probeNumber(file: string): number | undefined {
  const value = file.match(/(\d+)\.md$/)?.[1];
  return value ? Number.parseInt(value, 10) : undefined;
}
