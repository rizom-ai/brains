import type { StudioApi } from "./api";

export interface StartProposal {
  id: string;
  hash: string;
  grouping: string;
  field: string;
  value: string;
  title: string;
  goal: string;
  carrier: string;
  visibility: "shared" | "restricted" | null;
  cards: { title: string; keep: boolean }[];
}
type Writes = {
  [K in "updateEntity" | "runWorkspaceAction"]: (
    ...args: Parameters<StudioApi[K]>
  ) => Promise<unknown>;
} & {
  fetchEntity(
    type: string,
    id: string,
  ): Promise<{
    contentHash: string;
    body: string;
    frontmatter: Record<string, unknown>;
  }>;
  createEntity(
    input: Parameters<StudioApi["createEntity"]>[0],
  ): Promise<{ entityId: string }>;
};

/** One confirmed attempt. Never replay ambiguous writes or undo someone else's edits. */
export async function startOpportunityProject(
  api: Writes,
  plan: StartProposal,
  confirmed: () => boolean,
): Promise<string> {
  const { id, hash, field, title, goal, grouping, value, carrier, visibility } =
    plan;
  const cards = plan.cards.filter((card) => card.keep);
  if (
    !confirmed() ||
    !value.trim() ||
    !title.trim() ||
    !goal.trim() ||
    (cards.length && !visibility) ||
    cards.some((card) => !card.title.trim())
  )
    throw new Error("Review the project and selected tasks first.");
  const current = await api.fetchEntity("opportunity", id);
  const existing = current.frontmatter[field];
  if (
    !confirmed() ||
    current.contentHash !== hash ||
    current.frontmatter["status"] !== "watch" ||
    (existing !== undefined && (!Array.isArray(existing) || existing.length))
  )
    throw new Error(
      "The opportunity changed. Open it again before starting a project.",
    );
  let project: string | undefined;
  let linked = false;
  let saved = 0;
  try {
    project = (
      await api.createEntity({
        entityType: "project",
        frontmatter: {
          title,
          goal,
          grouping,
          value,
          phase: "active",
          visibility: "restricted",
          ...(carrier ? { carrier: [`user:${carrier}`] } : {}),
        },
      })
    ).entityId;
    if (!confirmed()) throw new Error("Account changed");
    await api.updateEntity({
      entityType: "opportunity",
      id,
      baseContentHash: hash,
      body: current.body,
      frontmatter: { ...current.frontmatter, status: "in", [field]: [value] },
    });
    linked = true;
    for (const card of cards) {
      if (!confirmed()) throw new Error("Account changed");
      await api.runWorkspaceAction("action-board:board", {
        actionId: "create",
        input: {
          title: card.title,
          project: value,
          expectedVisibility: visibility,
        },
      });
      saved++;
    }
    return project;
  } catch {
    throw new Error(
      !project
        ? "Could not confirm creation. Check Projects for this value before trying again."
        : !linked
          ? "The brief was created. Check the opportunity link before continuing. No tasks were requested."
          : `Project started. Confirmed ${saved} of ${cards.length} tasks. Check the Board before adding any missing tasks.`,
    );
  }
}
