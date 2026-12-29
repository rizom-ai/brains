import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  toSdkError,
  type SdkErrorCode,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { meetsPermission } from "../operator/contract-assertions";
import { routeOf } from "../operator/agent-capability";
import type { OperationCall, ReadOperation } from "../contracts/operation";

export function createReadOperation(
  binding: Pick<ReadOperation, "definition">,
  options: {
    publicId: string;
    shutdown: AbortSignal;
    logger: Logger;
    load(
      input: Record<string, unknown>,
      call: OperationCall,
      signal: AbortSignal,
    ): Promise<unknown>;
  },
): ReadOperation {
  const { definition } = binding;
  const name = `${options.publicId}_${definition.name}`;
  return {
    definition,
    agentRoute: routeOf(binding),
    async run(input, call): Promise<unknown> {
      const signal = call.signal
        ? AbortSignal.any([call.signal, options.shutdown])
        : options.shutdown;
      let stage: SdkErrorCode = "invalid_input";
      try {
        signal.throwIfAborted();
        if (
          !meetsPermission(
            call.userPermissionLevel ?? "public",
            definition.permission,
          )
        ) {
          throw new SdkError("permission_denied", {
            publicMessage: `${name} needs ${definition.permission} permission`,
          });
        }
        const parsed = definition.input.safeParse(input);
        if (!parsed.success) {
          throw new SdkError("invalid_input", {
            cause: parsed.error,
            publicMessage: formatZodIssues(parsed.error, {
              maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
            }),
          });
        }
        stage = "handler_failed";
        const output = await options.load(parsed.data, call, signal);
        // The loader may have ignored its signal. Never return stale data.
        signal.throwIfAborted();
        stage = "invalid_response";
        return definition.output.parse(output);
      } catch (error) {
        const failure = signal.aborted
          ? new SdkError("cancelled", { cause: error })
          : toSdkError(error, stage);
        options.logger.debug("Declared read failed", {
          operation: name,
          code: failure.code,
          error: getErrorMessage(error),
        });
        throw failure;
      }
    },
  };
}
