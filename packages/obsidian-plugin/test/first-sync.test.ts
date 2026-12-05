import { describe, expect, it } from "bun:test";
import type { FirstSyncPlan } from "@brains/vault-sync";
import { ownFilesWarning } from "../src/obsidian/first-sync";

const plan = (parts: Partial<FirstSyncPlan>): FirstSyncPlan => ({
  download: [],
  upload: [],
  agreed: [],
  replace: [],
  localOnly: [],
  ...parts,
});

describe("the first sync, in a vault that already holds notes of its own", () => {
  it("warns that they go to the brain, and suggests an empty vault", () => {
    const warning = ownFilesWarning(
      plan({ download: ["tea.md"], upload: ["diary.md", "ideas.md"] }),
    );

    expect(warning).toContain("already holds 2 files of its own");
    expect(warning).toContain("go to your brain");
    expect(warning).toContain("new, empty vault");
  });

  it("counts a file that differs from the brain's as the vault's own", () => {
    expect(ownFilesWarning(plan({ replace: ["tea.md"] }))).toContain(
      "already holds 1 file of its own",
    );
  });

  it("says nothing for an empty vault, or one that holds the brain's files already", () => {
    expect(ownFilesWarning(plan({ download: ["tea.md"] }))).toBeUndefined();
    expect(ownFilesWarning(plan({ agreed: ["tea.md"] }))).toBeUndefined();
  });

  it("says nothing of files that stay in the vault only", () => {
    expect(
      ownFilesWarning(
        plan({ localOnly: [{ path: "drafts/a.md", reason: "folder" }] }),
      ),
    ).toBeUndefined();
  });
});
