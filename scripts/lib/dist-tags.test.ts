import { describe, expect, test } from "bun:test";
import { distTagProblem, verifyDistTags } from "./dist-tags";

describe("distTagProblem", () => {
  test("a prerelease line before any stable release owns latest", () => {
    expect(
      distTagProblem("0.2.0-alpha.2", {
        versions: ["0.2.0-alpha.1", "0.2.0-alpha.2"],
        distTags: { latest: "0.2.0-alpha.2" },
      }),
    ).toBeUndefined();
    expect(
      distTagProblem("0.2.0-alpha.2", {
        versions: ["0.2.0-alpha.1", "0.2.0-alpha.2"],
        distTags: { latest: "0.2.0-alpha.1" },
      }),
    ).toContain("latest");
  });

  test("a stable release takes latest", () => {
    expect(
      distTagProblem("0.2.0", {
        versions: ["0.2.0-alpha.9", "0.2.0"],
        distTags: { latest: "0.2.0", alpha: "0.2.0-alpha.9" },
      }),
    ).toBeUndefined();
    expect(
      distTagProblem("0.2.0", {
        versions: ["0.2.0-alpha.9", "0.2.0"],
        distTags: { latest: "0.2.0-alpha.9" },
      }),
    ).toContain("latest");
  });

  test("a prerelease after a stable release leaves latest on the stable line", () => {
    const versions = ["0.2.0", "0.3.0-alpha.0"];
    expect(
      distTagProblem("0.3.0-alpha.0", {
        versions,
        distTags: { latest: "0.2.0", alpha: "0.3.0-alpha.0" },
      }),
    ).toBeUndefined();
    expect(
      distTagProblem("0.3.0-alpha.0", {
        versions,
        distTags: { latest: "0.3.0-alpha.0", alpha: "0.3.0-alpha.0" },
      }),
    ).toContain("stable");
    expect(
      distTagProblem("0.3.0-alpha.0", {
        versions,
        distTags: { latest: "0.2.0", alpha: "0.2.0-alpha.9" },
      }),
    ).toContain("alpha");
  });
});

/** A registry that answers each request with the next packument in turn. */
function registry(
  ...packuments: unknown[]
): (input: string | URL | Request) => Promise<Response> {
  const answers = [...packuments];
  return async () => Response.json(answers.shift() ?? packuments.at(-1));
}

const noWait = { sleep: async (): Promise<void> => {} };

describe("verifyDistTags", () => {
  const target = { name: "@rizom/brain", version: "0.2.0" };

  test("waits while the registry still serves the tags from before the publish", async () => {
    const before = {
      versions: { "0.2.0-alpha.9": {} },
      "dist-tags": { latest: "0.2.0-alpha.9" },
    };
    const after = {
      versions: { "0.2.0-alpha.9": {}, "0.2.0": {} },
      "dist-tags": { latest: "0.2.0" },
    };
    await verifyDistTags(target, {
      ...noWait,
      fetch: registry(before, after),
    });
  });

  test("fails when the published version sits on the wrong tags", async () => {
    const wrong = {
      versions: { "0.2.0": {}, "0.3.0-alpha.0": {} },
      "dist-tags": { latest: "0.3.0-alpha.0", alpha: "0.3.0-alpha.0" },
    };
    const failure = await verifyDistTags(
      { name: "@rizom/brain", version: "0.3.0-alpha.0" },
      { ...noWait, fetch: registry(wrong), deadlineMs: 0 },
    ).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(String(failure)).toContain("@rizom/brain@0.3.0-alpha.0");
  });
});
