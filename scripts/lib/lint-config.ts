import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

/** A rule's setting: a severity, or a severity followed by its options. */
const ruleSettingSchema = z.union([
  z.string(),
  z.tuple([z.string()]).rest(z.unknown()),
]);
const rulesSchema = z.record(z.string(), ruleSettingSchema);

const lintOverrideSchema = z.object({
  files: z.array(z.string()),
  excludeFiles: z.array(z.string()).optional(),
  rules: rulesSchema.optional(),
});

/** The `[lint]` section of the root bunfig.toml, as far as the guard tests read it. */
const lintConfigSchema = z.object({
  lint: z.object({
    rules: rulesSchema,
    overrides: z.array(lintOverrideSchema),
  }),
});

export type LintRules = z.infer<typeof rulesSchema>;
export type LintOverride = z.infer<typeof lintOverrideSchema>;
export type LintConfig = z.infer<typeof lintConfigSchema>["lint"];

/** The repository's lint configuration, read from the root bunfig.toml. */
export async function readLintConfig(): Promise<LintConfig> {
  const path = new URL("../../bunfig.toml", import.meta.url);
  const toml: unknown = Bun.TOML.parse(await Bun.file(path).text());
  return lintConfigSchema.parse(toml).lint;
}

const lintMessageSchema = z.object({
  ruleId: z.string().nullable(),
  message: z.string(),
  fatal: z.boolean().optional(),
});
const lintResultSchema = z.array(
  z.object({ filePath: z.string(), messages: z.array(lintMessageSchema) }),
);

export type LintMessage = z.infer<typeof lintMessageSchema>;

/**
 * Lint one TypeScript snippet with only the given rules, as `bun lint` runs
 * them. The snippet sits in a project of its own whose config names those
 * rules and nothing else, so Bun adds none of its defaults.
 */
export async function lintSnippet(
  rules: LintRules,
  code: string,
): Promise<LintMessage[]> {
  const directory = await mkdtemp(join(tmpdir(), "lint-snippet-"));
  try {
    await writeFile(
      join(directory, "package.json"),
      '{"name":"lint-snippet","private":true}\n',
    );
    await writeFile(
      join(directory, "eslint.config.mjs"),
      `export default ${JSON.stringify([{ files: ["**/*.ts"], rules }])};\n`,
    );
    await writeFile(join(directory, "snippet.ts"), `${code}\n`);
    const child = Bun.spawn(
      ["bun", "lint", "--no-script", "-f", "json", "snippet.ts"],
      { cwd: directory, stdout: "pipe", stderr: "pipe" },
    );
    const [stdout, stderr] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (!stdout.trim()) {
      throw new Error(`bun lint printed no results: ${stderr}`);
    }
    return lintResultSchema
      .parse(JSON.parse(stdout))
      .flatMap((result) => result.messages);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
