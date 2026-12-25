import { createHash } from "node:crypto";
import generatedFiles from "./generated-files.json" with { type: "json" };

/**
 * The SHA-256 of every version of each file that `brain init --deploy`
 * and `brains-ops init` have generated, by its path in the generated repo.
 * A standalone workflow is hashed without its secret names, the only part of
 * a generated file that differs per brain.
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

const secretsBlock =
  /(?:^ {10}([A-Z][A-Z0-9_]*): \$\{\{ secrets\.\1 \}\}\n)+/gm;
const bootstrapSecrets = /(const bootstrapSecrets = new Set\()(\[.*\])(\);)/;

/**
 * A standalone workflow without the secret names it takes from the brain's
 * `.env.schema`, which makes a version's workflow the same for every brain.
 */
export function withoutSecretNames(workflow: string): string {
  return workflow
    .replace(secretsBlock, "__SECRETS__\n")
    .replace(bootstrapSecrets, "$1__BOOTSTRAP_SECRETS__$3");
}

/**
 * `isGeneratedCopy` for a standalone workflow. The secrets it passes must all
 * be in `next`, the copy that would replace it, or replacing it loses one the
 * operator added. Every generated step passes the same secrets, so a workflow
 * whose steps differ was edited.
 */
export function isGeneratedWorkflow(
  path: string,
  current: string,
  next: string,
): boolean {
  const [secrets = "", ...others] = current.match(secretsBlock) ?? [];
  const passed = secretNames(secrets);
  const kept = new Set(secretNames(next.match(secretsBlock)?.[0] ?? ""));
  const bootstrap = bootstrapSecrets.exec(current)?.[2] ?? "[]";
  return (
    others.every((block) => block === secrets) &&
    passed.every((name) => kept.has(name)) &&
    ["[]", JSON.stringify(passed)].includes(bootstrap) &&
    isGeneratedCopy(path, withoutSecretNames(current))
  );
}

function secretNames(block: string): string[] {
  return [...block.matchAll(/^ {10}([A-Z][A-Z0-9_]*):/gm)].flatMap(
    ([, name]) => name ?? [],
  );
}
