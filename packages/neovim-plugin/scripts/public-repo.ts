import { join } from "node:path";
import { z } from "@brains/utils/zod";

type ReleaseSchema = z.ZodObject<{
  version: z.ZodString;
  minBrainCli: z.ZodString;
  minBrain: z.ZodString;
  minBrainForConnect: z.ZodString;
}>;

const releaseSchema: ReleaseSchema = z.object({
  /** The plugin's own version, tagged `v<version>` in its repository. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** The oldest `@rizom/brain` whose `brain vault` has all the plugin uses. */
  minBrainCli: z.string(),
  /** The oldest brain whose drive syncs. */
  minBrain: z.string(),
  /** The oldest brain with Studio's Connect card for brain vault. */
  minBrainForConnect: z.string(),
});

/** The plugin's release record. */
export type Release = z.output<ReleaseSchema>;

/** The plugin's release record: its version and what it needs. */
export async function releaseOf(root: string): Promise<Release> {
  return releaseSchema.parse(await Bun.file(join(root, "release.json")).json());
}

/**
 * The files of the plugin's public repository, by path: what Neovim's
 * plugin managers install (`lua/`, `plugin/`, `doc/`), the public README and
 * the license. Tests, scripts and package files stay here.
 */
export async function publicRepoFiles(
  root: string,
): Promise<Record<string, string>> {
  const read = (path: string): Promise<string> =>
    Bun.file(join(root, path)).text();
  const runtime = await Promise.all(
    ["lua/**/*.lua", "plugin/**/*.lua", "doc/**/*.txt"].flatMap((pattern) =>
      [...new Bun.Glob(pattern).scanSync(root)].map(
        async (path): Promise<[string, string]> => [path, await read(path)],
      ),
    ),
  );
  return {
    ...Object.fromEntries(runtime),
    "README.md": await read("public/README.md"),
    // The repository's license, which is this package's.
    LICENSE: await read("../../LICENSE"),
  };
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const out = process.argv[2] ?? join(root, "dist", "public-repo");
  for (const [name, content] of Object.entries(await publicRepoFiles(root))) {
    await Bun.write(join(out, name), content);
  }
  console.log(`Wrote ${out}`);
}
