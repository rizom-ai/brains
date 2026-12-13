import { describe, expect, test } from "bun:test";
import { siteDefinitionSchema } from "@rizom/site/internal";
import site from "../src";

describe("the paperstage site package", () => {
  // A brain refuses to boot a site this validator rejects.
  test("is a valid site definition", () => {
    const result = siteDefinitionSchema.safeParse(site);

    expect(result.error?.issues ?? []).toEqual([]);
  });
});
