/** Dispatches a workflow on main, with GH_TOKEN allowed to do so. */
export async function dispatchOnMain(
  workflowFile: string,
  inputs: Record<string, string> = {},
): Promise<void> {
  const fields = Object.entries(inputs).flatMap(([name, value]) => [
    "-f",
    `${name}=${value}`,
  ]);
  const child = Bun.spawn(
    ["gh", "workflow", "run", workflowFile, "--ref", "main", ...fields],
    { stdout: "inherit", stderr: "inherit" },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0)
    throw new Error(`Dispatching ${workflowFile} failed (${exitCode}).`);
}
