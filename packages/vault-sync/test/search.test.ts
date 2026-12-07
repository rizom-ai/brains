import { afterEach, describe, expect, it } from "bun:test";
import type { HttpResponse } from "../src";
import { connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

/**
 * A sync client searches the brain: by meaning where it keeps an index, by
 * words where it does not (the test brain keeps none). Each entry found
 * comes as its file, marked when this vault holds it.
 */
describe("searching the brain", () => {
  it("finds entries by their words, and says which the vault holds", async () => {
    synced = await fresh();
    await synced.brain.write(
      "note",
      "tea",
      "# Tea\n\nSteep green tea for three minutes.\n",
    );
    await synced.brain.write(
      "note",
      "coffee",
      "# Coffee\n\nGrind the beans.\n",
    );
    await connect(synced);

    const answer = await synced.engine.search("green tea", 5);

    expect(answer.status).toBe("ok");
    if (answer.status !== "ok") return;
    const tea = answer.entries.find((entry) => entry.path === "tea.md");
    expect(tea).toMatchObject({ entityType: "note", inVault: true });
    expect(answer.entries.map((entry) => entry.path)).not.toContain(
      "coffee.md",
    );
  });

  it("says when the brain is from before it could be searched", async () => {
    synced = await fresh();
    await connect(synced);
    const reachable = synced.brain.fetch;
    synced.brain.fetch = async (request): Promise<HttpResponse> =>
      request.url.includes("/.brain/search")
        ? { status: 404, headers: {}, body: new Uint8Array() }
        : reachable(request);

    expect(await synced.engine.search("tea", 5)).toEqual({
      status: "old-brain",
    });
  });
});
