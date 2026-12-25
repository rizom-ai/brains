import { createHash } from "node:crypto";
import generatedFiles from "./generated-files.json" with { type: "json" };

/**
 * The SHA-256 of every version of each deploy file that `brain init --deploy`
 * and `brains-ops init` have generated, by its path in the generated repo.
 * `bun run deploy-scripts:sync` appends the current versions; never remove an
 * entry, or repos still holding that version stop being upgraded.
 */
export type GeneratedFileHistory = Record<string, readonly string[]>;

export const generatedFileHistory: GeneratedFileHistory = generatedFiles;

export function hashGeneratedFile(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Whether a file is exactly what this or an earlier version generated, so
 * replacing it loses nothing. Any other content may be the operator's: an
 * added secret, an edited script. Resemblance to a template proves nothing.
 */
export function isGeneratedCopy(path: string, content: string): boolean {
  return (
    generatedFileHistory[path]?.includes(hashGeneratedFile(content)) ?? false
  );
}
