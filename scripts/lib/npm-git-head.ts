/**
 * The commit npm records as a published version's source (its `gitHead`);
 * none for a version npm does not have. npm answers E404 for those.
 */
export async function npmGitHead(
  name: string,
  version: string,
): Promise<string | undefined> {
  const child = Bun.spawn(["npm", "view", `${name}@${version}`, "gitHead"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0) {
    if (`${stdout}${stderr}`.includes("E404")) return undefined;
    throw new Error(`npm view ${name}@${version} failed: ${stderr.trim()}`);
  }
  const gitHead = stdout.trim();
  return gitHead === "" ? undefined : gitHead;
}
