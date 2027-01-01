import * as platform from "node:path";

/** A path with no place in the folder: nothing is at it, and nothing goes there. */
export class OutsideFolderError extends Error {
  constructor(path: string) {
    super(`${path} is not in the folder`);
    this.name = "OutsideFolderError";
  }
}

/**
 * A vault path on disk. The brain names its files, so a path that could leave
 * the folder is refused: an empty name, `.` or `..`, a backslash, which
 * Windows reads as a folder, or a name such as `D:note.md`, which Windows
 * reads as a file on another drive.
 */
export function pathInFolder(
  root: string,
  path: string,
  /** The path rules of the system the folder is on. */
  paths: Pick<
    platform.PlatformPath,
    "isAbsolute" | "relative" | "resolve" | "sep"
  > = platform,
): string {
  const names = path.split("/");
  const at = paths.resolve(root, ...names);
  const inside = paths.relative(paths.resolve(root), at);
  if (
    names.some(
      (name) =>
        name === "" || name === "." || name === ".." || /[\\\0]/.test(name),
    ) ||
    inside === "" ||
    inside.startsWith(`..${paths.sep}`) ||
    inside === ".." ||
    paths.isAbsolute(inside)
  ) {
    throw new OutsideFolderError(path);
  }
  return at;
}
