import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isNotFoundError } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";

/**
 * The one checked-in statement of the line stable releases stay on:
 * `{ "line": "0.2" }` allows 0.2.x. Moving to the next line is an edit here,
 * reviewed like any other.
 */
export const RELEASE_LINE_FILE = ".changeset/release-line.json";

const releaseLineSchema = z.strictObject({
  line: z.string().regex(/^\d+\.\d+$/u, "expected major.minor, such as 0.2"),
});

/** The intended line, `major.minor`; throws when none is stated, or not as one. */
export async function readReleaseLine(root: string): Promise<string> {
  const text = await readFile(join(root, RELEASE_LINE_FILE), "utf8").catch(
    (error: unknown) => {
      if (!isNotFoundError(error)) throw error;
      throw new Error(
        `${RELEASE_LINE_FILE} is missing: a stable release needs its intended line, such as { "line": "0.2" }`,
      );
    },
  );
  const stated = releaseLineSchema.safeParse(JSON.parse(text));
  if (!stated.success) {
    throw new Error(
      `${RELEASE_LINE_FILE} is invalid: ${z.prettifyError(stated.error)}`,
    );
  }
  return stated.data.line;
}
