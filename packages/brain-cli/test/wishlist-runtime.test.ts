import { afterEach, describe, expect, test } from "bun:test";
import wishlistPackage from "@brains/wishlist";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * The declared wish on the brain's own entity store. A wish has no publish
 * lifecycle: its status tracks demand, and no status counts as published.
 * Every published-only reader, as a public caller's system_list,
 * system_search and guest Ask read, finds none, so a wish's body never
 * reaches the public. Only the Dashboard's Top Wishes shows public wishes,
 * as its fixed projection.
 */

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

describe("wishes on the brain's entity store", () => {
  test("no published-only public read finds a wish, whatever its status", async () => {
    const opened = await declaredEntityStore(
      wishlistPackage,
      "@brains/wishlist",
      "wishlist",
      { projectionSource: false, projectionSourceRole: "excluded" },
    );
    stores.push(opened);
    const statuses = ["new", "planned", "in-progress", "done", "declined"];
    for (const status of statuses) {
      await opened.service.createEntity({
        entity: {
          id: `wish-${status}`,
          entityType: "wish",
          content: `Unmet request for the ${status} wish`,
          metadata: {
            title: `Wish ${status}`,
            status,
            priority: "medium",
            requested: 1,
            slug: `wish-${status}`,
          },
          visibility: "public",
        },
      });
    }
    const publicPublished = {
      filter: { visibilityScope: "public" as const },
      publishedOnly: true,
    };

    expect(
      await opened.service.listEntities({
        entityType: "wish",
        options: publicPublished,
      }),
    ).toEqual([]);
    expect(
      await opened.service.countEntities({
        entityType: "wish",
        options: publicPublished,
      }),
    ).toBe(0);
    expect(
      await opened.service.search({
        query: "Unmet request",
        options: {
          types: ["wish"],
          visibilityScope: "public",
          publishedOnly: true,
        },
      }),
    ).toEqual([]);
    // Unfiltered by publish status the wishes are there, so the reads above
    // are empty because of the gate, not an empty store.
    expect(
      await opened.service.countEntities({
        entityType: "wish",
        options: { filter: { visibilityScope: "public" } },
      }),
    ).toBe(statuses.length);
  });
});
