import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  toSdkError,
  type SdkErrorCode,
} from "@brains/contracts";
import {
  createConfirmationGate,
  type Tool,
  type ToolResponse,
} from "@brains/mcp-service";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { z } from "@brains/utils/zod";
import type { ReadOperation } from "../contracts/operation";
import { toolDefinition } from "../internal/tool-definition";
import type { ServiceCalls } from "./service-calls";
import type { AnyServiceToolDefinition } from "./service-definition-contract";
import { firstPartyOptions } from "./first-party-tool";

/** The MCP tools a service package serves, each run as its caller. */

const confirmationTokenField = "_rizomConfirmationToken";

function toolConfirmationToken(input: unknown): string | undefined {
  if (input === null || typeof input !== "object") return undefined;
  const token = Reflect.get(input, confirmationTokenField);
  return typeof token === "string" ? token : undefined;
}

/** The service a tool is served for. */
export interface ToolOwner {
  readonly publicId: string;
  readonly calls: ServiceCalls;
  readonly logger: () => Logger;
}

/** A tool its class built, run with the call the brain hands it, as its caller. */
export function serviceToolAsWritten(tool: Tool, calls: ServiceCalls): Tool {
  return {
    ...tool,
    handler: (input, toolContext): Promise<ToolResponse> =>
      calls.toolContext.run(toolContext, () =>
        calls.run(calls.toolCall(toolContext), () =>
          Promise.resolve(tool.handler(input, toolContext)),
        ),
      ),
  };
}

export function runtimeServiceTool(
  owner: ToolOwner,
  definition: AnyServiceToolDefinition,
): Tool & { [toolDefinition]: AnyServiceToolDefinition } {
  const options = firstPartyOptions(definition);
  const name = options?.bareName
    ? definition.name
    : `${owner.publicId}_${definition.name}`;
  const confirmations = createConfirmationGate({
    label: definition.name,
    requestNoun: "the operation",
  });
  return {
    [toolDefinition]: definition,
    ...(options?.agentRequest && { agentRequest: options.agentRequest }),
    ...(options?.turnView && { turnView: options.turnView }),
    ...(options?.keepsToPlace && { keepsToPlace: options.keepsToPlace }),
    name,
    description: definition.description,
    inputSchema: definition.confirmation
      ? {
          ...definition.input.shape,
          [confirmationTokenField]: z.string().optional(),
        }
      : definition.input.shape,
    outputSchema: definition.output,
    visibility: definition.permission ?? "admin",
    sideEffects:
      definition.sideEffects ?? (definition.confirmation ? "writes" : "none"),
    handler: async (rawInput, toolContext): Promise<ToolResponse> => {
      // What a failure is, if nothing more specific says: refused input
      // until the tool runs, a failed handler while it does, and an
      // invalid response once it has answered.
      let stage: SdkErrorCode = "invalid_input";
      try {
        if (toolContext.signal?.aborted) throw new SdkError("cancelled");
        const token = toolConfirmationToken(rawInput);
        if (token !== undefined) {
          const gateError = confirmations.validateConfirmed(token, rawInput);
          if (gateError) return gateError;
          const record = {
            ...z.record(z.string(), z.unknown()).parse(rawInput),
          };
          delete record[confirmationTokenField];
          rawInput = record;
        }
        // Refused input says what to fix: the issues describe the caller's
        // own call against the tool's published schema.
        const parsedInput = definition.input.safeParse(rawInput);
        if (!parsedInput.success) {
          throw new SdkError("invalid_input", {
            cause: parsedInput.error,
            publicMessage: formatZodIssues(parsedInput.error, {
              maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
            }),
          });
        }
        const input = parsedInput.data;
        if (token === undefined && definition.confirmation) {
          return {
            needsConfirmation: true,
            toolName: name,
            summary:
              typeof definition.confirmation === "function"
                ? definition.confirmation(input)
                : definition.confirmation,
            args: confirmations.buildArgs((confirmationToken) => ({
              ...z.record(z.string(), z.unknown()).parse(input),
              [confirmationTokenField]: confirmationToken,
            })),
          };
        }

        stage = "handler_failed";
        const output = await owner.calls.toolContext.run(toolContext, () =>
          owner.calls.run(owner.calls.toolCall(toolContext), () =>
            Promise.resolve(
              definition.execute({
                input,
                signal: toolContext.signal ?? new AbortController().signal,
              }),
            ),
          ),
        );
        stage = "invalid_response";
        return {
          success: true,
          data: definition.output.parse(output),
        };
      } catch (error) {
        // The caller is told the failure's public form, as an SdkError
        // publishes it; the diagnostic stays with the brain.
        const failure = toSdkError(
          error,
          toolContext.signal?.aborted ? "cancelled" : stage,
        ).toJSON();
        owner.logger().debug("Declared tool failed", {
          tool: name,
          code: failure.code,
          error: getErrorMessage(error),
        });
        return { success: false, error: failure.message, code: failure.code };
      }
    },
  };
}

/** A contribution still has its own direct MCP tool, not a second agent route. */
export function serviceReadTool(
  publicId: string,
  operation: ReadOperation,
): Tool {
  const { definition } = operation;
  return {
    name: `${publicId}_${definition.name}`,
    description: definition.description,
    inputSchema: definition.input.shape,
    outputSchema: definition.output,
    visibility: definition.permission,
    sideEffects: "none",
    // A plugin's own state: syncs, queues and inboxes move in the background.
    changesByItself: true,
    ...(operation.agentRoute && { agentTool: false }),
    handler: async (input, context): Promise<ToolResponse> => {
      try {
        return { success: true, data: await operation.run(input, context) };
      } catch (error) {
        const failure = toSdkError(error).toJSON();
        return { success: false, error: failure.message, code: failure.code };
      }
    },
  };
}
