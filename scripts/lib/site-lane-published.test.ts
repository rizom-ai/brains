import { describe, expect, test } from "bun:test";
import {
  missingSiteLanePackages,
  siteLanePackages,
  type PublishedLookup,
} from "./site-lane-published";

function workspace(
  name: string,
  version = "1.0.0",
  extra: { private?: boolean } = {},
): { packageJson: { name: string; version: string; private?: boolean } } {
  return { packageJson: { name, version, ...extra } };
}

/** A registry that holds exactly the given name@version pairs. */
function registry(published: string[]): PublishedLookup {
  const held = new Set(published);
  return async (name, version) => held.has(`${name}@${version}`);
}

describe("the site lane's published packages", () => {
  test("are the public site and theme packages at their workspace versions", () => {
    expect(
      siteLanePackages([
        workspace("@rizom/site", "0.2.0"),
        workspace("@rizom/site-docs", "0.2.0"),
        workspace("@rizom/theme-default", "0.3.0"),
        workspace("@rizom/theme-private", "0.1.0", { private: true }),
        workspace("@rizom/brain", "0.2.0"),
        workspace("@brains/site-engine", "0.1.0"),
      ]),
    ).toEqual([
      { name: "@rizom/site", version: "0.2.0" },
      { name: "@rizom/site-docs", version: "0.2.0" },
      { name: "@rizom/theme-default", version: "0.3.0" },
    ]);
  });

  test("a published site package with an unpublished theme is incomplete", async () => {
    const lane = siteLanePackages([
      workspace("@rizom/site", "0.2.0"),
      workspace("@rizom/theme-default", "0.3.0"),
    ]);
    expect(
      await missingSiteLanePackages(lane, registry(["@rizom/site@0.2.0"])),
    ).toEqual([{ name: "@rizom/theme-default", version: "0.3.0" }]);
  });

  test("nothing is missing when every package is on the registry", async () => {
    const lane = siteLanePackages([
      workspace("@rizom/site", "0.2.0"),
      workspace("@rizom/theme-default", "0.3.0"),
    ]);
    expect(
      await missingSiteLanePackages(
        lane,
        registry(["@rizom/site@0.2.0", "@rizom/theme-default@0.3.0"]),
      ),
    ).toEqual([]);
  });

  test("an older version of a package does not count as published", async () => {
    const lane = siteLanePackages([workspace("@rizom/theme-default", "0.3.0")]);
    expect(
      await missingSiteLanePackages(
        lane,
        registry(["@rizom/theme-default@0.2.0"]),
      ),
    ).toEqual([{ name: "@rizom/theme-default", version: "0.3.0" }]);
  });
});
