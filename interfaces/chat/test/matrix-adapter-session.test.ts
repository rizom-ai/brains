import { describe, expect, it } from "bun:test";
import { join } from "node:path";

/** The state rows the patched adapter leaves, from a process of its own. */
async function rowsAfterSaving(mode: "encrypted" | "plain"): Promise<string> {
  const run = Bun.spawn(
    [
      "bun",
      join(import.meta.dir, "fixtures", "matrix-adapter-session.ts"),
      mode,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const output = await new Response(run.stdout).text();
  expect(await run.exited).toBe(0);
  return output;
}

describe("the patched Matrix adapter's saved session", () => {
  it("is not kept when the bot chats on a fresh encrypted device each start, and one kept before is removed", async () => {
    const rows = await rowsAfterSaving("encrypted");

    expect(rows).not.toContain("syt_");
  });

  it("is kept without encryption, where the bot reuses it across starts", async () => {
    const rows = await rowsAfterSaving("plain");

    expect(rows).toContain("syt_new_session");
  });
});

describe("the patched Matrix adapter's rooms", () => {
  it("are direct chats by who is in them, and are reported once joined, or not", async () => {
    const run = Bun.spawn(
      ["bun", join(import.meta.dir, "fixtures", "matrix-adapter-rooms.ts")],
      { stdout: "pipe", stderr: "ignore" },
    );
    const lines = (await new Response(run.stdout).text()).trim().split("\n");
    expect(await run.exited).toBe(0);
    expect(JSON.parse(lines.at(-1) ?? "")).toEqual({
      direct: [true, false, false],
      events: [
        "join !new:brain.test",
        "joined !new:brain.test",
        "join !direct:brain.test",
        "the list is refused",
        "joined !direct:brain.test",
        "failed !closed:brain.test",
      ],
    });
  });
});

describe("the patched Matrix adapter's reactions", () => {
  it("can be taken back by an adapter that did not send them", async () => {
    const run = Bun.spawn(
      ["bun", join(import.meta.dir, "fixtures", "matrix-adapter-reaction.ts")],
      { stdout: "pipe", stderr: "pipe" },
    );
    const asked = await new Response(run.stdout).json();
    expect(await run.exited).toBe(0);
    expect(asked).toEqual([
      ["send", "!room:brain.test", "m.reaction"],
      ["redact", "!room:brain.test", "$reaction"],
    ]);
  });
});
