import { onTestFinished } from "bun:test";

/**
 * A process that stands in for the homeserver's until the test ends: it runs
 * `onBackup` when it gets the signal that asks for a backup. Returns its PID
 * once it listens.
 */
export async function startHomeserverProcess(
  onBackup: string,
): Promise<number> {
  const child = Bun.spawn(
    [
      process.execPath,
      "-e",
      `process.on("SIGUSR2", () => { Bun.spawnSync(["bash", "-c", process.argv[1]]); });
setInterval(() => {}, 1000);
console.log("listening");`,
      onBackup,
    ],
    { stdin: "ignore", stdout: "pipe", stderr: "ignore" },
  );
  onTestFinished(async () => {
    child.kill("SIGKILL");
    await child.exited;
  });
  await child.stdout.getReader().read();
  return child.pid;
}
