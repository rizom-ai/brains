import { relative, resolve, sep } from "node:path";

/** Package directories relative to the build's working directory. Keep this
 * inventory beside a prebuilt UI, outside its publicly served assets. */
export function bundledPackages(
  metafile: Bun.BuildMetafile | undefined,
): string[] {
  if (!metafile)
    throw new Error("Expected a bundle metafile for third-party notices");
  const directories = new Set<string>();
  for (const output of Object.values(metafile.outputs)) {
    for (const [input, contribution] of Object.entries(output.inputs)) {
      if (contribution.bytesInOutput === 0) continue;
      // The last node_modules accounts for nested versions and scopes.
      const parts = resolve(input).split(sep);
      const index = parts.lastIndexOf("node_modules");
      if (index < 0) continue;
      const end = index + (parts[index + 1]?.startsWith("@") ? 3 : 2);
      directories.add(relative(process.cwd(), parts.slice(0, end).join(sep)));
    }
  }
  return [...directories].sort();
}
