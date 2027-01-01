import { describe, expect, it } from "bun:test";
import { notePlugin } from "./note-plugin";

/** What a note's document states, as the brain reads it. */
function read(header: string): Record<string, unknown> | undefined {
  return notePlugin().adapter.fromMarkdown(`---\n${header}\n---\nFirst line\n`)
    .metadata;
}

describe("a note's header fields", () => {
  it("are read each on its own: one of another kind takes no other with it", () => {
    expect(read("title: Plan\nstatus: done")).toMatchObject({ title: "Plan" });
    expect(read("title: Plan\nstatus: done")).not.toHaveProperty("status");
    expect(read("title: 2026\nstatus: failed\nerror: No model")).toMatchObject({
      title: "First line",
      status: "failed",
      error: "No model",
    });
  });
});
