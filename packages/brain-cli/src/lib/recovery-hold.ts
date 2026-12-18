import { lstatSync } from "node:fs";
import { join, resolve } from "node:path";

// Keep this check independent of application and archive code: even the
// standalone Git broker and handoff to an installed CLI must respect it.
export const holdFile = "restore-hold.json";
export const holdMessage =
  "This brain is on recovery hold. Keep it offline. Review access, deletions, pending deliveries and Git changes before using `brain recovery approve --help`.";

export function onRecoveryHold(cwd: string): boolean {
  const local = join(cwd, "data");
  const configured = resolve(cwd, process.env["XDG_DATA_HOME"] ?? "data");
  try {
    // A malformed marker, directory or dangling symlink is still a hold.
    const held = (dir: string): boolean =>
      lstatSync(join(dir, holdFile), { throwIfNoEntry: false }) !== undefined;
    return held(local) || (configured !== local && held(configured));
  } catch {
    // If the marker cannot be inspected, startup is not safe.
    return true;
  }
}
