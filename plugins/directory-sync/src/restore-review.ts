import { createHash } from "node:crypto";
import { resolveEntityPlacement } from "@brains/entity-placement";
import type { ClassRuntimeState } from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { GitReconciliationService } from "./lib/git-reconciliation";
import { runtimeStateSyncBase } from "./lib/sync-base";

const pendingExport = z.object({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  operation: z.enum(["upsert", "delete"]),
  revision: z.string().min(1),
  contentHash: z.string().min(1).nullable(),
  content: z.string().nullable(),
  metadata: z.string().nullable(),
});

export interface ExportReview {
  summary: string;
  fingerprint?: string;
}

interface ReviewInput {
  snapshotId: string;
  configHash: string;
  state: ClassRuntimeState;
  pending: Iterable<unknown>;
  files: ReadonlyMap<string, string>;
  /** Links in the content, which the brain writes and deletes nothing through. */
  links: readonly { path: string; target: string }[];
  git?: ((args: string[]) => Promise<string>) | undefined;
}

/** Compare Git objects, not `git status`: no index refresh, checkout filters or network. */
async function localHistory({ git, state }: ReviewInput): Promise<{
  summary: string;
  evidence: unknown;
  staged: ReadonlySet<string>;
}> {
  const checkpoint = await new GitReconciliationService(state).getCheckpoint();
  if (!git)
    return {
      summary: checkpoint
        ? "Missing checkout for saved checkpoint"
        : "No local Git checkout",
      evidence: checkpoint ?? null,
      staged: new Set(),
    };
  const head = (await git(["rev-parse", "--revs-only", "HEAD"])).trim();
  const refs = await git(["for-each-ref", "--format=%(refname) %(objectname)"]);
  const index = await git(["ls-files", "--stage", "-z"]);
  if (
    index
      .split("\0")
      .some((entry) => entry && !/^\d+ [a-f0-9]+ 0\t/.test(entry))
  )
    throw new Error("Unmerged Git index");
  const staged = await git([
    "diff",
    "--cached",
    "--name-only",
    "--no-renames",
    "--no-ext-diff",
    "--no-textconv",
    "-z",
  ]);
  const relation = !head
    ? "No first commit"
    : !checkpoint
      ? "No saved checkpoint"
      : head === checkpoint.lastReconciledGitHead
        ? "HEAD matches checkpoint"
        : "HEAD differs from checkpoint";
  return {
    summary: `${relation}; ${staged ? "staged changes" : "no staged changes"}`,
    evidence: [checkpoint, head, refs, index],
    staged: new Set(staged.split("\0").filter(Boolean)),
  };
}

/** No registry or plugin startup. Only compare unambiguous Markdown candidates.
 * Never infer permission to overwrite from a hash or missing file. */
export async function reviewRestoredExports(
  input: ReviewInput,
): Promise<ExportReview> {
  const digest = createHash("sha256");
  const bind = (value: unknown): void => {
    digest.update(JSON.stringify(value)).update("\n");
  };
  bind([input.snapshotId, input.configHash]);
  const history = await localHistory(input);
  bind(history.evidence);
  // Bind the entire worktree, including ignored files, binary sidecars and
  // custom placements which cannot be interpreted without a live registry.
  for (const entry of input.files) bind(entry);
  for (const { path, target } of input.links) bind([path, target]);
  const base = runtimeStateSyncBase(input.state);
  const lines: string[] = [];
  for (const row of input.pending) {
    const intent = pendingExport.parse(row);
    const { entityType, entityId, operation, content, contentHash } = intent;
    if ((operation === "upsert") !== (content !== null && contentHash !== null))
      throw new Error("Pending export and entity disagree");
    const previous = await base.get(entityType, entityId);
    const bytes = await base.fileBytes(entityType, entityId);
    bind([intent, previous, bytes]);
    const path = resolveEntityPlacement(entityType, entityId, ".md", new Map());
    const file =
      path.writable &&
      !["image", "document", "translation"].includes(entityType)
        ? input.files.get(path.relativePath)
        : undefined;
    const comparison = !file
      ? "no standard Markdown file; inspect placement"
      : file === bytes
        ? "matches last synced file"
        : content !== null && file === computeContentHash(content)
          ? "matches stored source"
          : bytes
            ? "differs from last synced file"
            : "no recorded file hash";
    const details = [`${lines.length + 1}. ${operation}: ${comparison}`];
    if (operation === "upsert" && previous && previous !== contentHash)
      details.push("entity changed since sync");
    if (path.writable && history.staged.has(path.relativePath))
      details.push("staged Markdown change");
    lines.push(details.join("; "));
  }
  const summary = [
    `Pending exports: ${lines.length}. ${history.summary}.`,
    ...lines,
  ].join("\n");
  return lines.length
    ? { summary, fingerprint: digest.digest("hex") }
    : { summary };
}
