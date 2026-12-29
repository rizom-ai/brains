import { type Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { toolResponseSchema, type Tool, type ToolResponse } from "./types";

interface ToolResponseValidationContext {
  pluginId: string;
  toolName: string;
  logger: Logger;
}

function invalidToolResponse(toolName: string): ToolResponse {
  return {
    success: false,
    error: `Tool ${toolName} returned an invalid response shape`,
  };
}

type ToolExecutionResponse =
  { success: true; data: ToolResponse } | { success: false; error: string };

function invalidEnvelopeResponse(toolName: string): ToolExecutionResponse {
  return {
    success: false,
    error: `Tool ${toolName} returned an invalid message response envelope`,
  };
}

/**
 * Envelope shape returned by message-bus handlers for `plugin:*:tool:execute`.
 * Success branch carries the raw tool response in `data`; error branch is the
 * bus-level failure (e.g. tool not found, payload invalid). Anything else
 * (missing `success`, `noop`, wrong types) is rejected by the union.
 */
const toolExecutionEnvelopeSchema = z.union([
  z.looseObject({ success: z.literal(true) }),
  z.object({ success: z.literal(false), error: z.string() }),
]);

function hasEnvelopeData(value: {
  success: true;
}): value is { success: true; data: unknown } {
  return Object.prototype.hasOwnProperty.call(value, "data");
}

export function normalizeToolResponse(
  raw: unknown,
  context: ToolResponseValidationContext,
): ToolResponse {
  const parsed = toolResponseSchema.safeParse(raw);

  if (
    parsed.success &&
    "success" in parsed.data &&
    parsed.data.success === true &&
    !Object.prototype.hasOwnProperty.call(parsed.data, "data")
  ) {
    context.logger.error("Tool returned non-compliant response", {
      pluginId: context.pluginId,
      toolName: context.toolName,
      issues: [{ path: ["data"], message: "Required" }],
    });
    return invalidToolResponse(context.toolName);
  }

  if (parsed.success) {
    return parsed.data;
  }

  context.logger.error("Tool returned non-compliant response", {
    pluginId: context.pluginId,
    toolName: context.toolName,
    issues: parsed.error.issues,
  });

  return invalidToolResponse(context.toolName);
}

export function normalizeToolExecutionMessageResponse(
  response: unknown,
  context: ToolResponseValidationContext,
): ToolExecutionResponse {
  const parsed = toolExecutionEnvelopeSchema.safeParse(response);

  if (!parsed.success) {
    context.logger.error("Tool returned non-compliant message response", {
      pluginId: context.pluginId,
      toolName: context.toolName,
      response,
    });
    return invalidEnvelopeResponse(context.toolName);
  }

  if (!parsed.data.success) {
    return { success: false, error: parsed.data.error };
  }

  if (!hasEnvelopeData(parsed.data)) {
    context.logger.error("Tool returned non-compliant message response", {
      pluginId: context.pluginId,
      toolName: context.toolName,
      response,
    });
    return invalidEnvelopeResponse(context.toolName);
  }

  return {
    success: true,
    data: normalizeToolResponse(parsed.data.data, context),
  };
}

export function wrapToolWithResponseValidation(
  pluginId: string,
  tool: Tool,
  logger: Logger,
): Tool {
  const checked =
    (handler: Tool["handler"]): Tool["handler"] =>
    async (input, context): Promise<ToolResponse> =>
      normalizeToolResponse(await handler(input, context), {
        pluginId,
        toolName: tool.name,
        logger,
      });
  const { agentVariant } = tool;
  return {
    ...tool,
    handler: checked(tool.handler),
    ...(agentVariant && {
      agentVariant: (level): ReturnType<typeof agentVariant> => {
        const view = agentVariant(level);
        return view && { ...view, handler: checked(view.handler) };
      },
    }),
  };
}
