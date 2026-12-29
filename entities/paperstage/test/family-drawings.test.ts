import { describe, expect, it } from "bun:test";
import { inStageFamily } from "../src/lib/family-drawings";

/** A reader that holds the paperstage pieces named. */
function reader(ids: string[]): (id: string) => Promise<boolean> {
  return async (id) => ids.includes(id);
}

describe("a published talk's pictures on its stage", () => {
  it("shows each picture's drawing in the stage's family where there is one", async () => {
    const images = {
      "org-tree": "/images/org-tree.png",
      "pit-bin": "/images/pit-bin.png",
    };
    const entities = reader(["org-tree--flat", "pit-bin--cut-paper"]);
    expect(await inStageFamily(images, entities, "flat")).toEqual({
      "org-tree": "/paperstage/drawn/org-tree--flat.svg",
      "pit-bin": "/images/pit-bin.png",
    });
    expect(await inStageFamily(images, entities, null)).toEqual({
      "org-tree": "/images/org-tree.png",
      "pit-bin": "/paperstage/drawn/pit-bin--cut-paper.webp",
    });
  });
});
