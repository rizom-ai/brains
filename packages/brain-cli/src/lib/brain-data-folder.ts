import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { linkOnPath } from "@brains/utils/linked-path";

/** What a type's folder in the content directory holds. */
export interface BrainDataFolder {
  /** The names in it that are no symbolic links. */
  names: string[];
  /** The symbolic links in it, or the folder itself when it is one. */
  links: string[];
}

/**
 * List a type's folder. Whoever can push to the content repository can put a
 * link there that leads to any file on the server, so none is followed.
 */
export async function listBrainDataFolder(
  root: string,
  folder: string,
): Promise<BrainDataFolder> {
  const link = await linkOnPath(root, folder);
  if (link !== undefined) return { names: [], links: [link] };
  const entries = await readdir(join(root, folder), {
    withFileTypes: true,
  }).catch(() => []);
  return {
    names: entries
      .filter((entry) => !entry.isSymbolicLink())
      .map(({ name }) => name),
    links: entries
      .filter((entry) => entry.isSymbolicLink())
      .map(({ name }) => `${folder}/${name}`)
      .sort(),
  };
}

/** How the offline commands name the links they refused; nothing without any. */
export function describeLinks(links: readonly string[]): string[] {
  return links.length === 0
    ? []
    : [
        `symbolic link(s), not followed: ${links.join(", ")}. Put the files themselves there, or remove the links.`,
      ];
}
