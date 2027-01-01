import { lstat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";

/** Whether a path itself is a symbolic link; false where nothing is. */
async function isLink(path: string): Promise<boolean> {
  return lstat(path).then(
    (found) => found.isSymbolicLink(),
    () => false,
  );
}

/**
 * The first symbolic link on the way from a folder to a path in it, the path
 * itself included, as `/`-separated names from the folder. Whoever fills a
 * folder can put a link there that leads anywhere; the folder itself may be
 * one, by the choice of whoever named it.
 */
export async function linkOnPath(
  folder: string,
  path: string,
): Promise<string | undefined> {
  const names = relative(resolve(folder), resolve(folder, path)).split(sep);
  const steps = names.map((_, index) => names.slice(0, index + 1).join("/"));
  // Nothing of the folder itself, or of what is outside it, is asked about.
  if (names[0] === "" || names[0] === "..") return undefined;
  const links = await Promise.all(
    steps.map((step) => isLink(join(folder, step))),
  );
  return steps.find((_, index) => links[index]);
}
