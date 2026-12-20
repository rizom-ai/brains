import { describe, expect, it } from "bun:test";
import { sharingWrite } from "../src/service/entity-sharing";

describe("an interactive write to a shareable record", () => {
  it("runs after every earlier write to the same record, whichever plugin sends it", async () => {
    const steps: string[] = [];
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const card = { entityType: "action-item", id: "renew" };
    const board = sharingWrite(card, async () => {
      steps.push("board read");
      await held;
      steps.push("board write");
    });
    const studio = sharingWrite(card, async () => {
      steps.push("studio write");
    });
    const other = sharingWrite({ ...card, id: "other" }, async () => {
      steps.push("other write");
    });
    await other;
    expect(steps).toEqual(["board read", "other write"]);
    release();
    await Promise.all([board, studio]);
    expect(steps).toEqual([
      "board read",
      "other write",
      "board write",
      "studio write",
    ]);
  });
});
