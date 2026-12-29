import { afterEach, describe, expect, it } from "bun:test";
import type { HttpResponse } from "../src";
import { openBrain, PASSWORD, USERNAME, type TestBrain } from "../src/test";

let brain: TestBrain | undefined;
afterEach(async () => brain?.close());

/** A mounted drive's request: no sync client's headers. */
function mounted(
  on: TestBrain,
  method: string,
  headers: Record<string, string> = {},
  text?: string,
): Promise<HttpResponse> {
  return on.fetch({
    url: "https://brain.example/dav/tea.md",
    method,
    headers: {
      Authorization: `Basic ${btoa(`${USERNAME}:${PASSWORD}`)}`,
      ...headers,
    },
    ...(text !== undefined && { body: new TextEncoder().encode(text) }),
  });
}

describe("a note emptied before it is written, on a mounted drive", () => {
  it("keeps its text in the store until the new text arrives", async () => {
    brain = await openBrain();
    await brain.write("note", "tea", "# Tea\n\nSteep it.\n");
    const before = (await brain.get("note", "tea"))?.content;
    const read = await mounted(brain, "GET");
    const headers = { "If-Match": read.headers["etag"] ?? "" };

    expect((await mounted(brain, "PUT", headers, "")).status).toBe(204);
    expect((await brain.get("note", "tea"))?.content).toBe(before);

    const text = "# Tea\n\nThree minutes.\n";
    expect((await mounted(brain, "PUT", headers, text)).status).toBe(204);
    expect((await brain.get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
  });
});
