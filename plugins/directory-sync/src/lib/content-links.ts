import { linkOnPath } from "@brains/utils/linked-path";
import { pathExists } from "./fs-utils";
import { resolveInSyncPath, toSyncRelativePath } from "./path-utils";

export { linkOnPath } from "@brains/utils/linked-path";

/**
 * Whoever can push to the content repository can commit a symbolic link, and
 * the checkout holds it as one. Following it would read, write, rename or
 * remove files anywhere on the server, so nothing in the content folder is
 * reached through one. The content folder itself may be a link: the operator
 * chose it.
 */
export class LinkedPathError extends Error {
  /** The link, relative to the content folder. */
  readonly link: string;

  constructor(link: string) {
    super(
      `${link} is a symbolic link, and links in the content folder are not followed. Put the files themselves there, or remove the link.`,
    );
    this.name = "LinkedPathError";
    this.link = link;
  }
}

/**
 * Stop before paths are read, written or removed: each must be in the content
 * folder, with no link on the way to it.
 */
export async function refuseLinks(
  syncPath: string,
  ...filePaths: string[]
): Promise<void> {
  for (const filePath of filePaths) {
    const path = toSyncRelativePath(syncPath, filePath);
    if (path.split("/")[0] === "..")
      throw new Error(`${path} is not in the content folder`);
    const link = await linkOnPath(syncPath, filePath);
    if (link !== undefined) throw new LinkedPathError(link);
  }
}

/**
 * Whether something is at a path. A link is, and so is whatever stands behind
 * one: it is not looked at, and must not be taken for a removed file.
 */
export async function isPresent(
  syncPath: string,
  filePath: string,
): Promise<boolean> {
  return (
    (await linkOnPath(syncPath, filePath)) !== undefined ||
    pathExists(resolveInSyncPath(syncPath, filePath))
  );
}
