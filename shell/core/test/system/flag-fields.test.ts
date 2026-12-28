import { beforeEach, describe, expect, it } from "bun:test";
import type { BaseEntity } from "@brains/entity-service";
import { createTestEntity } from "@brains/entity-service/test";
import { setsFlagsOnly } from "../../src/system/flag-fields";
import { createMockSystemServices, postFrontmatter } from "./mock-services";

const PROSE = "What the third brain said of the budget";

describe("a change of flags and links alone", () => {
  let services: ReturnType<typeof createMockSystemServices>;
  const post: BaseEntity = createTestEntity("post", {
    id: "post",
    visibility: "restricted",
    groups: ["Board"],
  });

  beforeEach(() => {
    services = createMockSystemServices();
    services.addEntities([
      post,
      createTestEntity("image", { id: "lantern", content: "" }),
    ]);
    services.registerEntityTypes(["post"], { post: postFrontmatter });
  });

  const flagsOnly = (fields: Record<string, unknown>): Promise<boolean> =>
    setsFlagsOnly(services, post, { kind: "fields", fields });

  it.each([
    { visibility: "public" },
    { status: "published" },
    { groups: ["Board"] },
    { groups: [] },
    { coverImageId: "lantern", ogImageId: "lantern" },
    { coverImageId: null },
    { status: "draft", featured: true },
  ])("carries none of what was read: %p", async (fields) => {
    expect(await flagsOnly(fields)).toBe(true);
  });

  it.each([
    { visibility: PROSE },
    { status: PROSE },
    { groups: [PROSE] },
    { coverImageId: PROSE },
    { ogImageId: PROSE },
    // A real entry, and no image.
    { coverImageId: "post" },
    { excerpt: "Short" },
    { status: "published", excerpt: PROSE },
  ])("is not one that can hold text: %p", async (fields) => {
    expect(await flagsOnly(fields)).toBe(false);
  });

  it("reads a status its type does not list as text", async () => {
    const card = createTestEntity("card", { id: "card" });
    expect(
      await setsFlagsOnly(services, card, {
        kind: "fields",
        fields: { status: "done" },
      }),
    ).toBe(false);
  });
});
