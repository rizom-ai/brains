import { expect, test } from "bun:test";
import { join } from "node:path";

test("owner channel and thread choices apply before the real Discord adapter creates a thread", async () => {
  // The remaining interface tests replace the entire SDK with in-process mocks.
  const run = Bun.spawn(
    [process.execPath, join(import.meta.dir, "fixtures", "owner-discord.ts")],
    { stdout: "pipe", stderr: "inherit" },
  );
  const result = await new Response(run.stdout).json();
  expect(await run.exited).toBe(0);
  expect(result).toEqual([
    "thread:222222222222222222",
    "discord:guild:222222222222222222:444444444444444444",
    "discord:guild:222222222222222222",
  ]);
});
