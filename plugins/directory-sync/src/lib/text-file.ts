import { readFile } from "node:fs/promises";
import { toSyncRelativePath } from "./path-utils";

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * A text file in another encoding than UTF-8, as older Windows programs write
 * them. Read as UTF-8 its letters come out damaged, and an export would then
 * write the damaged text over the file, so it is neither read nor replaced.
 */
export class NotUtf8Error extends Error {
  constructor(path: string) {
    super(
      `${path} is not UTF-8 text, so it cannot be read and is left as it is. Save the file as UTF-8, without NUL characters, in the program that wrote it.`,
    );
    this.name = "NotUtf8Error";
  }
}

function decoded(bytes: Uint8Array): string | undefined {
  try {
    return decoder.decode(bytes);
  } catch {
    return undefined;
  }
}

/**
 * A text file as its author wrote it. UTF-16 without its mark is valid UTF-8
 * with a NUL beside each letter, and a stored text ends at the first NUL, so
 * a file with one is refused too.
 */
export async function readTextFile(
  syncPath: string,
  filePath: string,
): Promise<string> {
  const bytes = await readFile(filePath);
  const text = bytes.includes(0) ? undefined : decoded(bytes);
  if (text === undefined)
    throw new NotUtf8Error(toSyncRelativePath(syncPath, filePath));
  return text;
}
