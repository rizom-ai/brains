type Output = Pick<Bun.BuildMetafile["outputs"][string], "bytes" | "imports">;

/** Bun names every import from the output root, including imports of shared chunks. */
export function checkStudioBundle(
  outputs: Record<string, Output>,
  script: string,
  stylesheet: string,
): { initialJs: number; totalJs: number; css: number } {
  const visited = new Set<string>();
  let initialJs = 0;
  function include(path: string): void {
    if (visited.has(path)) return;
    const output = outputs[path];
    if (!output) throw new Error(`Missing Studio bundle output: ${path}`);
    visited.add(path);
    initialJs += output.bytes;
    for (const dependency of output.imports) {
      if (dependency.kind !== "dynamic-import") include(dependency.path);
    }
  }
  include(`./${script}`);
  const totalJs = Object.values(outputs).reduce(
    (sum, file) => sum + file.bytes,
    0,
  );
  const css = Buffer.byteLength(stylesheet);
  for (const [asset, bytes, limit] of [
    ["initial JavaScript", initialJs, 1_000_000],
    ["all JavaScript", totalJs, 7_000_000],
    ["CSS", css, 300_000],
  ] as const) {
    if (bytes > limit) {
      throw new Error(
        `Studio ${asset} is ${bytes} bytes, over the ${limit} byte budget`,
      );
    }
  }
  return { initialJs, totalJs, css };
}
