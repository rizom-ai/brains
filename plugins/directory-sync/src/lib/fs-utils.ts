import { createHash } from "node:crypto";
import { access } from "fs/promises";

/** A file's SHA-256, hashed as a stream so its size never stalls a read. */
export async function fileDigest(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of Bun.file(filePath).stream()) hash.update(chunk);
  return hash.digest("hex");
}

/** Check if a path exists. */
export async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
