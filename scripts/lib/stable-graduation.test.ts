import { describe, expect, test } from "bun:test";
import { verifyStableGraduation } from "./stable-graduation";
import type { Git } from "./version-commit";

const sha = "a".repeat(40);
const git: Git = async (args) => {
  const call = args.join(" ");
  const stdout = call.startsWith("log ")
    ? sha
    : call === `show ${sha}^:.changeset/pre.json`
      ? JSON.stringify({ mode: "exit", tag: "alpha" })
      : JSON.stringify({
          name: call.endsWith("site/package.json")
            ? "@rizom/site"
            : "@rizom/brain",
          version: "0.2.0",
        });
  return { exitCode: 0, stdout, stderr: "" };
};

describe("release from a descendant of the global stable version commit", () => {
  test.each(["@rizom/brain", "@rizom/site"])(
    "blocks ordinary versioning while %s is still alpha",
    (missing) => {
      expect(
        verifyStableGraduation(git, async (name) => ({
          latest: name === missing ? "0.2.0-alpha.201" : "0.2.0",
        })),
      ).rejects.toThrow(missing);
    },
  );

  test("reads the exit commit, not the next changeset or HEAD's current versions", async () => {
    const calls: string[] = [];
    const verified = await verifyStableGraduation(
      async (args) => {
        calls.push(args.join(" "));
        return git(args);
      },
      async () => ({ latest: "0.2.1" }),
    );
    expect(verified).toBe(true);
    expect(calls).toContain(`show ${sha}^:.changeset/pre.json`);
    expect(calls).toContain(`show ${sha}:packages/brain-cli/package.json`);
    expect(calls).toContain(`show ${sha}:packages/site/package.json`);
  });

  test("fails closed when the prerelease exit is not in history", () => {
    expect(
      verifyStableGraduation(
        async () => ({ exitCode: 0, stderr: "", stdout: "" }),
        async () => ({ latest: "0.2.0" }),
      ),
    ).rejects.toThrow("history");
  });
});
