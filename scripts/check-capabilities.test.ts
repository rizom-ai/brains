import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { runProcessOrThrow } from "@brains/utils/run-process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
  type CatalogFacts,
  type PullRequestChanges,
  capabilityPackagesFromSource,
  checkCapabilities,
  collectPullRequestChanges,
  collectRepositoryFacts,
} from "./check-capabilities";
import type { CatalogFile } from "./capability-catalog";
import {
  fixtureCatalog,
  fixtureFacts,
  withEdit,
  withFile,
  withoutFile,
} from "./check-capabilities.fixtures";

const repositoryRoot = join(import.meta.dir, "..");

function check(
  files: CatalogFile[],
  facts: CatalogFacts = fixtureFacts(),
  changes?: PullRequestChanges,
): string[] {
  return checkCapabilities({ files, facts, changes });
}

/** The single issue a broken fixture raises. */
function onlyIssue(issues: string[]): string {
  expect(issues).toHaveLength(1);
  return issues[0] ?? "";
}

/** Every issue names the broken entry; returns them joined. */
function issuesNaming(issues: string[], entry: string): string {
  expect(issues.length).toBeGreaterThan(0);
  for (const issue of issues) {
    expect(issue).toContain(entry);
  }
  return issues.join("\n");
}

function factsWith(edit: (facts: CatalogFacts) => CatalogFacts): CatalogFacts {
  return edit(fixtureFacts());
}

describe("checkCapabilities", () => {
  it("passes the fixture catalog", () => {
    expect(check(fixtureCatalog())).toEqual([]);
  });

  describe("schema and ids", () => {
    it("fails a file whose frontmatter does not parse against the schema", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            "maturity: Shipped",
            "maturity: Beta",
          ),
        ),
      );
      expect(issue).toContain("a01-edit-in-a-browser.md");
      expect(issue).toContain("maturity");
    });

    it("fails a capability with no packages that is not a service", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a06-hosted-by-rizom.md",
            "service: https://rizom.work\n",
            "",
          ),
        ),
      );
      expect(issue).toContain("a06-hosted-by-rizom.md");
      expect(issue).toContain("service");
    });

    it("fails a Partly there item that names no capability covering it", () => {
      const issue = onlyIssue(
        check(withEdit("c01-ask-the-team.md", "covers: [A2]\n", "")),
      );
      expect(issue).toContain("c01-ask-the-team.md");
      expect(issue).toContain("covers");
    });

    it("fails a file the catalog does not know", () => {
      const issue = onlyIssue(check(withFile("notes.md", "# Notes\n")));
      expect(issue).toContain("notes.md");
    });

    it("fails a file whose name disagrees with its id", () => {
      const files = fixtureCatalog().map((file) =>
        file.name === "a02-search.md"
          ? { ...file, name: "a07-search.md" }
          : file,
      );
      const issue = onlyIssue(check(files));
      expect(issue).toContain("A2 (a07-search.md)");
      expect(issue).toContain("a02-");
    });

    it("fails a duplicate id", () => {
      const duplicate = fixtureCatalog().find(
        (file) => file.name === "a02-search.md",
      );
      const issues = check(
        withFile("a02-search-again.md", duplicate?.content ?? ""),
      );
      const issue = onlyIssue(issues);
      expect(issue).toContain("A2");
      expect(issue).toContain("duplicate");
    });

    it("fails an entry that reuses a retired id", () => {
      const issue = onlyIssue(
        check(
          withFile(
            "a05-reused.md",
            `---
id: A5
theme: Ownership and control
title: Reused
canDo: Reuse an id
feature: Nothing
packages:
  - "@brains/studio"
bundles: [web]
docs: []
maturity: Shipped
checkedAt: 0.2.0-alpha.843
---
`,
          ),
        ),
      );
      expect(issue).toContain("A5 (a05-reused.md)");
      expect(issue).toContain("retired");
    });

    it("fails an id that disappeared without being retired", () => {
      const issue = onlyIssue(check(withoutFile("a03-contact-form.md")));
      expect(issue).toContain("A3");
      expect(issue).toContain("retired.md");
    });
  });

  describe("packages and bundles", () => {
    it("fails a package that is not in the workspace", () => {
      const issue = onlyIssue(
        check(
          fixtureCatalog(),
          factsWith((facts) => ({
            ...facts,
            workspacePackages: new Set(
              [...facts.workspacePackages].filter(
                (name) => name !== "@brains/entity-service",
              ),
            ),
          })),
        ),
      );
      expect(issue).toContain("A2 (a02-search.md)");
      expect(issue).toContain("@brains/entity-service");
      expect(issue).toContain("workspace");
    });

    it("fails a renamed package", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            '"@brains/studio"',
            '"@brains/cms"',
          ),
        ),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("@brains/cms");
    });

    it("fails a bundle that does not contain or configure the packages", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            "bundles: [web]",
            "bundles: [web, chat]",
          ),
        ),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("chat");
    });

    it("fails when the package moves out of the declared bundle", () => {
      const issues = check(
        fixtureCatalog(),
        factsWith((facts) => ({
          ...facts,
          bundles: facts.bundles.map((bundle) =>
            bundle.id === "web"
              ? { ...bundle, members: new Set(["@brains/webdav"]) }
              : bundle.id === "chat"
                ? {
                    ...bundle,
                    members: new Set([
                      "@brains/conversation-memory",
                      "@brains/studio",
                    ]),
                  }
                : bundle,
          ),
        })),
      );
      expect(issuesNaming(issues, "A1 (a01-edit-in-a-browser.md)")).toContain(
        "chat",
      );
    });

    it("fails an unknown bundle", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            "bundles: [web]",
            "bundles: [web, studio]",
          ),
        ),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("studio");
    });

    it("fails add-on for a package that a bundle contains", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            "bundles: [web]",
            "bundles: [web, add-on]",
          ),
        ),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("add-on");
    });

    it("fails a missing add-on for a package no bundle contains", () => {
      const issues = check(
        withEdit("a03-contact-form.md", "bundles: [add-on]", "bundles: [web]"),
      );
      expect(issuesNaming(issues, "A3 (a03-contact-form.md)")).toContain(
        "add-on",
      );
    });

    it("fails built-in for a capability whose packages a bundle switches on", () => {
      const issues = check(
        withEdit(
          "a01-edit-in-a-browser.md",
          "bundles: [web]",
          "bundles: [built-in]",
        ),
      );
      expect(issuesNaming(issues, "A1 (a01-edit-in-a-browser.md)")).toContain(
        "web",
      );
    });

    it("fails built-in beside a bundle", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a02-search.md",
            "bundles: [built-in]",
            "bundles: [built-in, web]",
          ),
        ),
      );
      expect(issue).toContain("A2 (a02-search.md)");
      expect(issue).toContain("web");
    });
  });

  describe("docs and plans", () => {
    it("fails a doc slug that is not in the docs manifest", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "a01-edit-in-a-browser.md",
            "docs: [docs/studio]",
            "docs: [docs/cms]",
          ),
        ),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("docs/cms");
    });

    it("fails a plan removed from docs/plans", () => {
      const issues = check(
        fixtureCatalog(),
        factsWith((facts) => ({ ...facts, plans: new Set() })),
      );
      expect(issues).toHaveLength(2);
      expect(issues[0]).toContain("C1 (c01-ask-the-team.md)");
      expect(issues[1]).toContain("C2 (c02-live-web-search.md)");
      expect(issues[0]).toContain("docs/plans/ask-the-team.md");
    });
  });

  describe("references", () => {
    it("fails a solution that names an unknown capability", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "s1-team-memory.md",
            "capabilities: [A1, A2, A4]",
            "capabilities: [A1, A2, A4, A9]",
          ),
        ),
      );
      expect(issue).toContain("S1 (s1-team-memory.md)");
      expect(issue).toContain("A9");
    });

    it("fails a solution that names an unknown trigger", () => {
      const issue = onlyIssue(
        check(
          withEdit("s1-team-memory.md", "triggers: [T1]", "triggers: [T1, T7]"),
        ),
      );
      expect(issue).toContain("S1 (s1-team-memory.md)");
      expect(issue).toContain("T7");
    });

    it("fails a planned item that covers an unknown capability", () => {
      const issue = onlyIssue(
        check(withEdit("c01-ask-the-team.md", "covers: [A2]", "covers: [A12]")),
      );
      expect(issue).toContain("C1 (c01-ask-the-team.md)");
      expect(issue).toContain("A12");
    });

    it("fails prose that mentions a retired id", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "c01-ask-the-team.md",
            "Search (A2) covers part of it",
            "Search (A2) and A5 cover part of it",
          ),
        ),
      );
      expect(issue).toContain("C1 (c01-ask-the-team.md)");
      expect(issue).toContain("A5");
      expect(issue).toContain("retired");
    });

    it("fails a range in prose that reaches unknown and retired ids", () => {
      const issues = check(withEdit("README.md", "A1–A2", "A1–A7"));
      expect(issues).toHaveLength(2);
      const joined = issuesNaming(issues, "README.md");
      expect(joined).toContain("A5");
      expect(joined).toContain("A7");
    });
  });

  describe("solution deliverables", () => {
    it("fails a solution marked Yes that names a Pilot capability", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "s1-team-memory.md",
            "capabilities: [A1, A2, A4]",
            "capabilities: [A1, A2, A3, A4]",
          ),
        ),
      );
      expect(issue).toContain("S1 (s1-team-memory.md)");
      expect(issue).toContain("A3");
      expect(issue).toContain("Pilot");
    });

    it("passes the same solution with a pilot caveat", () => {
      const files = withEdit(
        "s1-team-memory.md",
        "capabilities: [A1, A2, A4]",
        "capabilities: [A1, A2, A3, A4]",
      ).map((file) =>
        file.name === "s1-team-memory.md"
          ? {
              ...file,
              content: file.content.replace(
                'deliverable: "Yes"',
                "deliverable: Yes, with a pilot caveat",
              ),
            }
          : file,
      );
      expect(check(files)).toEqual([]);
    });

    it("fails a solution marked Yes whose optional capability is a Pilot", () => {
      const issue = onlyIssue(
        check(
          withEdit(
            "s1-team-memory.md",
            "capabilities: [A6]",
            "capabilities: [A3]",
          ),
        ),
      );
      expect(issue).toContain("S1 (s1-team-memory.md)");
      expect(issue).toContain("A3");
    });
  });

  describe("re-confirmation", () => {
    const changeset = {
      file: ".changeset/core--studio-tabs.md",
      packages: ["@brains/studio"],
    };

    it("fails a changeset for a package whose capability did not change", () => {
      const issue = onlyIssue(
        check(fixtureCatalog(), fixtureFacts(), {
          changedFiles: new Set([changeset.file, "plugins/studio/src/a.ts"]),
          changesets: [changeset],
        }),
      );
      expect(issue).toContain("A1 (a01-edit-in-a-browser.md)");
      expect(issue).toContain("@brains/studio");
      expect(issue).toContain(".changeset/core--studio-tabs.md");
      expect(issue).toContain("checkedAt");
    });

    it("passes when the capability changed in the same pull request", () => {
      expect(
        check(fixtureCatalog(), fixtureFacts(), {
          changedFiles: new Set([
            changeset.file,
            "docs/capabilities/a01-edit-in-a-browser.md",
          ]),
          changesets: [changeset],
        }),
      ).toEqual([]);
    });

    it("passes a changeset that touches no catalog package", () => {
      expect(
        check(fixtureCatalog(), fixtureFacts(), {
          changedFiles: new Set([".changeset/core--brain.md"]),
          changesets: [
            { file: ".changeset/core--brain.md", packages: ["@rizom/brain"] },
          ],
        }),
      ).toEqual([]);
    });
  });
});

describe("capabilityPackagesFromSource", () => {
  it("maps each capability and interface id to the packages its entry names", async () => {
    const source = `
import studioPackage from "@brains/studio";

function newsletterPlugins(config: unknown): unknown[] {
  const metadata = { name: "@brains/newsletter" };
  return [config, metadata];
}

export const brain = defineBrain({
  name: "brain",
  capabilities: [
    packageCapability("studio", "@brains/studio", studioPackage),
    [
      "topics",
      (config) => [
        ...instantiate(topicsPackage, config, { name: "@brains/topics" }),
        ...instantiate(mapPackage, {}, { name: "@brains/knowledge-map" }),
      ],
      undefined,
    ],
    ["newsletter", newsletterPlugins, undefined],
  ],
  interfaces: [packageInterface("mcp", "@brains/mcp", mcpInterface, () => ({}))],
});
`;

    expect(await capabilityPackagesFromSource(source)).toEqual(
      new Map([
        ["studio", new Set(["@brains/studio"])],
        ["topics", new Set(["@brains/topics", "@brains/knowledge-map"])],
        ["newsletter", new Set(["@brains/newsletter"])],
        ["mcp", new Set(["@brains/mcp"])],
      ]),
    );
  });

  it("fails an entry that names no package", async () => {
    await expect(
      capabilityPackagesFromSource(`defineBrain({
  capabilities: [["mystery", factory, undefined]],
  interfaces: [],
});`),
    ).rejects.toThrow("mystery");
  });
});

describe("collectRepositoryFacts", () => {
  it("reads the bundles, packages, docs and plans of this repository", async () => {
    const facts = await collectRepositoryFacts(repositoryRoot);
    const bundle = (id: string): CatalogFacts["bundles"][number] | undefined =>
      facts.bundles.find((candidate) => candidate.id === id);

    expect(facts.workspacePackages.has("@rizom/brain")).toBe(true);
    expect(bundle("web")?.members.has("@brains/studio")).toBe(true);
    expect(bundle("core")?.members.has("@brains/knowledge-map")).toBe(true);
    expect(bundle("team")?.configures.has("@brains/conversation-memory")).toBe(
      true,
    );
    expect(facts.capabilityPackages.has("@brains/seminar")).toBe(true);
    expect(facts.capabilityPackages.has("@brains/entity-service")).toBe(false);
    expect(facts.docs.has("docs/studio")).toBe(true);
    expect(facts.docs.has("guides/team")).toBe(true);
    expect(facts.plans.has("docs/plans/team-posture-capabilities.md")).toBe(
      true,
    );
  });
});

describe("collectPullRequestChanges", () => {
  let repo: string;

  async function git(...args: string[]): Promise<void> {
    await runProcessOrThrow(["git", ...args], {
      cwd: repo,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "Test",
        GIT_AUTHOR_EMAIL: "test@example.com",
        GIT_COMMITTER_NAME: "Test",
        GIT_COMMITTER_EMAIL: "test@example.com",
      },
    });
  }

  function write(path: string, content: string): void {
    const target = join(repo, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  beforeEach(async () => {
    repo = mkdtempSync(join(tmpdir(), "capability-changes-"));
    await git("init", "--quiet", "--initial-branch=main");
    write("docs/capabilities/a01-edit.md", "---\nid: A1\n---\n");
    write(
      ".changeset/core--old.md",
      '---\n"@brains/core": patch\n---\n\nOld\n',
    );
    await git("add", ".");
    await git("commit", "--quiet", "-m", "base");
    await git("switch", "--quiet", "-c", "feature");
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it("reads the branch's changesets and changed files against the merge base", async () => {
    write(
      ".changeset/core--studio.md",
      '---\n"@brains/studio": patch\n---\n\nStudio tabs\n',
    );
    await git("add", ".");
    await git("commit", "--quiet", "-m", "studio");
    write("docs/capabilities/a01-edit.md", "---\nid: A1\nchanged: yes\n---\n");
    write(
      ".changeset/site--untracked.md",
      '---\n"@rizom/site": patch\n---\n\nSite\n',
    );

    expect(
      await collectPullRequestChanges({ cwd: repo, baseRef: "main" }),
    ).toEqual({
      kind: "changes",
      changes: {
        changedFiles: new Set([
          ".changeset/core--studio.md",
          ".changeset/site--untracked.md",
          "docs/capabilities/a01-edit.md",
        ]),
        changesets: [
          { file: ".changeset/core--studio.md", packages: ["@brains/studio"] },
          { file: ".changeset/site--untracked.md", packages: ["@rizom/site"] },
        ],
      },
    });
  });

  it("ignores changesets the branch removed", async () => {
    rmSync(join(repo, ".changeset/core--old.md"));

    expect(
      await collectPullRequestChanges({ cwd: repo, baseRef: "main" }),
    ).toEqual({
      kind: "changes",
      changes: {
        changedFiles: new Set([".changeset/core--old.md"]),
        changesets: [],
      },
    });
  });

  it("reports a base it cannot resolve", async () => {
    expect(
      await collectPullRequestChanges({ cwd: repo, baseRef: "origin/main" }),
    ).toEqual({
      kind: "unavailable",
      reason: "cannot resolve origin/main",
    });
  });
});
