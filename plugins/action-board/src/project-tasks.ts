import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  isActionItemRevision,
  updateActionItemPlan,
} from "@brains/action-items";
import type { planAction, takeAction } from "./board-actions";
import { NOT_A_MEMBER, type BoardScope, type MoveOutcome } from "./board-scope";
import { assignedTo } from "./card-queries";
import {
  cardProjects,
  definedProjectGrouping,
  projectMembers,
} from "./projects";

/** Sets what a member's own task in a project commits to, waits for and leads to. */
export async function planTask(
  { context, deps, members }: BoardScope,
  caller: OperatorCaller | null,
  input: z.output<(typeof planAction)["input"]>,
): Promise<MoveOutcome> {
  if (!caller) throw new SdkError("unauthenticated");
  const denied = new SdkError("conflict", {
    publicMessage:
      "Refresh the project. Check task ownership, dependencies and milestone.",
  });
  const { project, id, revision, commitment, dependsOn, milestone } = input;
  const definition = await definedProjectGrouping(
    context,
    deps.projectGrouping,
  );
  if (
    !definition ||
    !(await members()).some((m) => m.id === caller.actor.id) ||
    new Set(dependsOn).size !== dependsOn.length
  )
    throw denied;
  const { view, canUpdate } = await context.cardReach(caller);
  if (!canUpdate)
    throw new SdkError("permission_denied", {
      publicMessage: "You cannot change these tasks.",
    });
  const cards = await projectMembers(context, {
    grouping: definition.key,
    value: project,
    view,
  });
  const byId = new Map(cards.map((c) => [c.id, c]));
  const card = byId.get(id);
  if (
    !card ||
    !isActionItemRevision(card, revision) ||
    card.metadata.assignedTo?.length !== 1 ||
    !assignedTo(card, `user:${caller.actor.id}`) ||
    ["done", "dropped"].includes(card.metadata.status)
  )
    throw denied;
  // Never copy a private reference into a wider audience or follow a missing edge as if complete.
  const todo = [...dependsOn],
    seen = new Set<string>();
  while (todo.length) {
    const key = todo.pop();
    if (!key || key === id) throw denied;
    if (seen.has(key)) continue;
    seen.add(key);
    const dependency = byId.get(key);
    if (
      dependency?.visibility !== "shared" ||
      card.visibility !== "shared" ||
      dependency.metadata.status === "dropped"
    )
      throw denied;
    todo.push(...(dependency.metadata.dependsOn ?? []));
  }
  if (milestone) {
    if (card.visibility !== "shared" || !definition.types.includes("milestone"))
      throw denied;
    let offset = 0;
    for (;;) {
      const page = await context.groupings.queryGroupingMembers({
        grouping: definition.key,
        value: project,
        entityTypes: ["milestone"],
        // Only a shared one can be linked, whatever they read.
        visibilityScope: view.visibilityScope,
        limit: 100,
        offset,
        sort: "updated-desc",
      });
      const item = page.entities.find((row) => row.id === milestone);
      if (item) {
        if (
          item.visibility !== "shared" ||
          item.metadata["status"] === "cancelled"
        )
          throw denied;
        break;
      }
      offset += page.entities.length;
      if (!page.entities.length || offset >= page.total) throw denied;
    }
  }
  const result = await updateActionItemPlan(
    { entityService: context.entityService, ...view },
    {
      id,
      revision,
      planning: { commitment, dependsOn, milestone },
    },
  );
  if (result.status !== "written") throw denied;
  return {};
}

/** Gives an unassigned task in a project to the member who takes it. */
export async function takeTask(
  { context, deps, members }: BoardScope,
  caller: OperatorCaller | null,
  input: z.output<(typeof takeAction)["input"]>,
): Promise<MoveOutcome> {
  if (!caller) throw new SdkError("unauthenticated");
  const { view, canUpdate } = await context.cardReach(caller);
  if (!canUpdate)
    throw new SdkError("permission_denied", {
      publicMessage: "You cannot change these tasks.",
    });
  const member = (await members()).find((m) => m.id === caller.actor.id);
  if (!member)
    throw new SdkError("permission_denied", {
      publicMessage: NOT_A_MEMBER,
    });
  const definition = await definedProjectGrouping(
    context,
    deps.projectGrouping,
  );
  const card = await context.entityService.getEntity(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      id: input.id,
      ...view,
    },
    actionItemSchema,
  );
  const unavailable = new SdkError("conflict", {
    publicMessage: "This task was taken or changed. Refresh to see who has it.",
  });
  if (
    !card ||
    !definition ||
    card.metadata.status !== "open" ||
    card.metadata.assignedTo?.length ||
    !cardProjects(card, definition.field).includes(input.project)
  )
    throw unavailable;
  const result = await updateActionItemPlan(
    { entityService: context.entityService, ...view },
    {
      id: card.id,
      revision: card.contentHash,
      assignee: { id: `user:${member.id}`, name: member.name },
    },
  );
  if (result.status !== "written") throw unavailable;
  return {};
}
