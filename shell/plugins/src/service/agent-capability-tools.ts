import { SdkError, toSdkError } from "@brains/contracts";
import {
  actingPermissionLevel,
  runAtPlaceLevel,
  type Tool,
  type ToolResponse,
} from "@brains/mcp-service";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import type { AgentCapabilityRegistry } from "../agent-capability-registry";
import { hasOperationInput } from "../operator/agent-capability";
import { actionResponse, createActTool } from "./action-tool";

const member = z.strictObject({ member: z.string() });
const selection = member.extend({ params: z.unknown() });
const connection = z.strictObject({ connection: z.string() });
const disconnect = connection.extend({
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
});

/** Only build projections after all providers register. No transport handler
 * is stored in the registry or used to call the underlying service. */
export function createAgentCapabilityTools(
  registry: AgentCapabilityRegistry,
): Tool[] {
  const names = new Set(registry.describe("admin").map(({ tool }) => tool));
  // These contributions extend existing system tools rather than creating one.
  names.delete("system_capacity");
  names.delete("system_analytics");
  return Array.from(names, (name) => {
    const project = (level: UserPermissionLevel): Tool | undefined => {
      const members = registry.members(name, level);
      const [first] = members;
      if (!first) return undefined;
      if (first.kind === "action" && name !== "system_disconnect") {
        const actions = members.flatMap(({ route, kind, operation }) =>
          kind === "action"
            ? [
                {
                  ...operation,
                  definition: { ...operation.definition, name: route.member },
                },
              ]
            : [],
        );
        return createActTool(
          name,
          actions,
          actions,
          `${first.route.description} `,
        );
      }
      const keys = z.enum(members.map(({ route }) => route.member));
      const fields = first.operation.definition.input;
      const parameterized = hasOperationInput(fields);
      const inputSchema: Tool["inputSchema"] =
        name === "system_disconnect"
          ? { ...disconnect.shape, connection: keys }
          : name === "system_connections"
            ? { connection: keys }
            : parameterized
              ? { member: keys, params: fields }
              : { member: keys };
      const description = [
        first.route.description,
        ...members.map(
          ({ route, operation }) =>
            `- ${route.member}: ${operation.definition.description}`,
        ),
      ].join("\n");
      return {
        name,
        inputSchema,
        description,
        visibility: "public",
        sideEffects: first.kind === "action" ? "writes" : "none",
        ...(first.kind === "read" && { changesByItself: true }),
        keepsToPlace: true,
        handler: async (raw, call): Promise<ToolResponse> => {
          try {
            const request =
              name === "system_disconnect"
                ? disconnect.parse(raw)
                : name === "system_connections"
                  ? connection.parse(raw)
                  : parameterized
                    ? selection.parse(raw)
                    : member.parse(raw);
            const key =
              "connection" in request ? request.connection : request.member;
            const selected = registry
              .members(
                name,
                first.kind === "action"
                  ? actingPermissionLevel(call)
                  : (call.userPermissionLevel ?? "public"),
              )
              .find(({ route }) => route.member === key);
            if (!selected) throw new SdkError("permission_denied");
            if (selected.kind === "read") {
              const input = "params" in request ? request.params : {};
              return {
                success: true,
                data: await selected.operation.run(input, call),
              };
            }
            const { confirmationToken } = disconnect.parse(raw);
            const { operation } = selected;
            return await runAtPlaceLevel(
              operation.definition.permission,
              call,
              async (given) => {
                const outcome = await operation.run(
                  { items: [{}], confirmationToken },
                  given,
                );
                const result = actionResponse(name, key, outcome);
                if (
                  outcome.kind === "confirmation" &&
                  "needsConfirmation" in result
                ) {
                  result.args = {
                    connection: key,
                    confirmed: true,
                    confirmationToken: outcome.token,
                  };
                }
                return result;
              },
            );
          } catch (error) {
            const failure = toSdkError(error, "invalid_input").toJSON();
            return {
              success: false,
              error: failure.message,
              code: failure.code,
            };
          }
        },
      };
    };
    const base = project("admin");
    if (!base) throw new Error(`No providers for ${name}`);
    const tool: Tool = {
      ...base,
      directMcpExposure: "none",
      inputSchemaFor: (level) => project(level)?.inputSchema,
      descriptionFor: (level) => project(level)?.description ?? "",
      agentVariant: (level) => {
        const view = project(level);
        if (!view) return null;
        const { description, inputSchema, handler } = view;
        return (
          view.agentVariant?.(level) ?? { description, inputSchema, handler }
        );
      },
    };
    return tool;
  });
}
