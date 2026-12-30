/** Whether npm serves this version. It answers E404 for one it does not have. */
export async function npmServes(
  name: string,
  version: string,
): Promise<boolean> {
  const child = Bun.spawn(["npm", "view", `${name}@${version}`, "version"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0 && !`${stdout}${stderr}`.includes("E404"))
    throw new Error(`npm view ${name}@${version} failed: ${stderr.trim()}`);
  return stdout.trim() === version;
}
