import { z } from "@brains/utils/zod";
import { type StudioPaletteAction } from "../types/studio-workspace";
import { type StudioWorkspaceAgentAction } from "../contracts/studio-workspace-contracts";
import type { OperatorSchema } from "./operator-context-contract";
import { type AnyWorkspaceActionDefinition } from "./workspace-action-definition-contract";

/** What a workspace offers the brain's agent and Studio's palette. */

/**
 * Whether the brain's agent may run an action: not one that sends a browser
 * away, and not one its package keeps from the agent.
 */
export function offeredToAgent(action: AnyWorkspaceActionDefinition): boolean {
  return action.agent !== false && action.launch === undefined;
}

/** An action as the agent reads it in a workspace's catalog. */
export function agentActionOf(
  action: AnyWorkspaceActionDefinition,
): StudioWorkspaceAgentAction {
  return {
    name: action.name,
    label: action.label,
    ...(action.permission ? { permission: action.permission } : {}),
    confirmation: action.confirmation?.kind ?? "none",
    ...(action.confirmation?.kind === "static"
      ? { confirmationMessage: action.confirmation.message }
      : {}),
    ...(action.destructive ? { destructive: true as const } : {}),
    inputSchema: agentJsonSchema(action.input),
  };
}

/**
 * A schema as the agent is told it: the JSON schema of what it accepts. A
 * part JSON schema cannot say is left open, for the schema itself to judge.
 */
export function agentJsonSchema(
  schema: OperatorSchema,
): Record<string, unknown> {
  try {
    const { $schema: _dialect, ...described } = z.toJSONSchema(schema, {
      io: "input",
      unrepresentable: "any",
    });
    return described;
  } catch {
    return {};
  }
}

/** The actions a workspace offers in Studio's ⌘K palette, as Studio lists them. */
export function paletteActionsOf(
  actions: readonly AnyWorkspaceActionDefinition[],
): {
  paletteActions?: StudioPaletteAction[];
} {
  const offered = actions
    .filter((action) => action.palette === true)
    .map((action) => ({
      name: action.name,
      label: action.label,
      ...(action.permission ? { permission: action.permission } : {}),
      // One that needs input or a confirmation opens its page with its form.
      ...(!action.input.safeParse({}).success || action.confirmation
        ? { opens: true as const }
        : {}),
    }));
  return offered.length > 0 ? { paletteActions: offered } : {};
}
