import type { Tool } from "@brains/mcp-service";
import {
  buildServiceTool,
  type ServiceInputSchema,
  type ServiceSchema,
  type ServiceToolDefinition,
} from "./service-definition-contract";

/**
 * A first-party tool: a name the public `defineTool` refuses, as a class
 * named its tools, and whether it keeps that name bare.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-service-runtime).
 */

const firstPartyToolName = /^[a-z][a-z0-9_-]*$/u;

interface FirstPartyOptions {
  readonly bareName?: boolean | undefined;
  /** Answers in a shared place itself, at the place's level. See `Tool`. */
  readonly keepsToPlace?: Tool["keepsToPlace"];
  /** Checked only when the chat agent proposes this operation. */
  readonly agentRequest?: Tool["agentRequest"];
  /** What the chat agent is offered in one conversation. See `Tool`. */
  readonly turnView?: Tool["turnView"];
}

// Keep first-party options off the public service tool declaration.
const optionsByTool = new WeakMap<object, FirstPartyOptions>();

export function firstPartyOptions(tool: object): FirstPartyOptions | undefined {
  return optionsByTool.get(tool);
}

/**
 * A tool as `defineTool` declares one, whose local name may also carry an
 * underscore, as a first-party class's tools were named
 * (`atproto-registry_check_contracts`). The public `defineTool` keeps its
 * kebab-case rule. With `bareName`, the tool is registered under its name
 * as written, as a class that named its tool in full registered it
 * (`playbook_manage`), not prefixed with its service's id.
 */
export function firstPartyTool<
  const TName extends string,
  TInputSchema extends ServiceInputSchema,
  const TOutputSchema extends ServiceSchema,
>(
  definition: Omit<
    ServiceToolDefinition<TName, TInputSchema, TOutputSchema>,
    "kind"
  >,
  options: FirstPartyOptions = {},
): ServiceToolDefinition<TName, TInputSchema, TOutputSchema> {
  if (!firstPartyToolName.test(definition.name)) {
    throw new Error(
      `First-party tool name "${definition.name}" must start with a lowercase letter and contain only lowercase letters, numbers, hyphens and underscores`,
    );
  }
  const tool = buildServiceTool(definition);
  optionsByTool.set(tool, { ...options });
  return tool;
}
