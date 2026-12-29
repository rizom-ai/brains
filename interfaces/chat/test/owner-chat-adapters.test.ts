import { expect, test } from "bun:test";
import { join } from "node:path";

test("the real Slack adapter only dispatches the approved app, workspace and channels", async () => {
  const run = Bun.spawn(
    [process.execPath, join(import.meta.dir, "fixtures", "owner-slack.ts")],
    { stdout: "pipe", stderr: "inherit" },
  );
  const result = await new Response(run.stdout).json();
  expect(await run.exited).toBe(0);
  expect(result).toEqual({ routed: ["T1:A1:C1"], acknowledgements: 5 });
});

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
