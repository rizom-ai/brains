import { describe, expect, test } from "bun:test";
import { verifyReleaseTags } from "./verify-release-tags";

const version = "0.2.0-alpha.20";
const packages = [
  { dir: "brain", packageJson: { name: "@rizom/brain", version } },
  { dir: "site", packageJson: { name: "@rizom/site", version } },
  {
    dir: "internal",
    packageJson: { name: "@brains/internal", version, private: true },
  },
];

describe("release tag verification", () => {
  test("checks the chosen lane, not private or unchanged historical alphas", async () => {
    const checked: string[] = [];
    await verifyReleaseTags({
      packages: [
        ...packages,
        { dir: "ops", packageJson: { name: "@rizom/ops", version } },
      ],
      lane: "core",
      previousVersion: async (dir) =>
        dir === "ops" ? version : "0.2.0-alpha.19",
      tags: async (name) => {
        checked.push(name);
        return { alpha: version, latest: "0.1.0" };
      },
    });
    expect(checked).toEqual(["@rizom/brain"]);
  });

  test.each([
    { alpha: version, latest: version },
    { alpha: "0.2.0-alpha.1", latest: "0.1.0" },
    { latest: "0.1.0" },
  ])("rejects a new alpha with incorrect dist-tags %j", (tags) => {
    expect(
      verifyReleaseTags({
        packages,
        lane: "site",
        previousVersion: async () => undefined,
        tags: async () => tags,
        deadlineMs: 0,
      }),
    ).rejects.toThrow("@rizom/site");
  });

  test("a stable retry still requires latest to name the exact version", async () => {
    const stable = [
      { dir: "site", packageJson: { name: "@rizom/site", version: "0.2.0" } },
    ];
    expect(
      verifyReleaseTags({
        packages: stable,
        lane: "site",
        previousVersion: async () => "0.2.0",
        tags: async () => ({ latest: version }),
        deadlineMs: 0,
      }),
    ).rejects.toThrow("latest");
    const checked = await verifyReleaseTags({
      packages: stable,
      lane: "site",
      previousVersion: async () => "0.2.0",
      tags: async () => ({ latest: "0.2.0", alpha: version }),
    });
    expect(checked).toBe(1);
  });
});
