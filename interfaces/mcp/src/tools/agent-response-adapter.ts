import type { ToolResponse } from "@brains/sdk/internal/interface-runtime";
import type {
  AgentResponse,
  PendingConfirmation,
  ToolApprovalCard,
  ToolResultData,
} from "@brains/contracts";
import { isRecord } from "@brains/utils/is-record";
import { isPeerMessageTool } from "@brains/contracts/chat";

interface ReadYourWritesHandle {
  toolName: string;
  entityType?: string;
  entityId?: string;
  jobId?: string;
}

function getStringProperty(
  record: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  const value = record?.[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function getReadYourWritesHandle(
  toolResult: ToolResultData,
): ReadYourWritesHandle | undefined {
  const data = isRecord(toolResult.data) ? toolResult.data : undefined;
  const args = toolResult.args;
  const entityId =
    getStringProperty(data, "entityId") ?? getStringProperty(data, "id");
  const jobId = toolResult.jobId ?? getStringProperty(data, "jobId");
  const entityType =
    getStringProperty(args, "entityType") ?? getStringProperty(args, "type");

  if (!entityId && !jobId) {
    return undefined;
  }

  return {
    toolName: toolResult.toolName,
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    ...(jobId ? { jobId } : {}),
  };
}

function getReadYourWritesHandles(
  toolResults: ToolResultData[] | undefined,
): ReadYourWritesHandle[] {
  return (
    toolResults
      ?.map(getReadYourWritesHandle)
      .filter(
        (handle): handle is ReadYourWritesHandle => handle !== undefined,
      ) ?? []
  );
}

function approvalRequest(
  confirmation: PendingConfirmation,
  conversationId: string,
): Extract<ToolResponse, { needsConfirmation: true }> {
  return {
    needsConfirmation: true,
    toolName: confirmation.toolName,
    summary: confirmation.summary,
    ...(confirmation.completionSummary
      ? { completionSummary: confirmation.completionSummary }
      : {}),
    ...(confirmation.preview ? { preview: confirmation.preview } : {}),
    args: {
      approvalId: confirmation.id,
      conversationId,
      ...(confirmation.toolCallId
        ? { toolCallId: confirmation.toolCallId }
        : {}),
      // The client displays the server's summary and preview. Only the
      // confirmation coordinator needs the one-shot peer delivery token.
      ...(!isPeerMessageTool(confirmation.toolName) && {
        originalArgs: confirmation.args,
      }),
    },
  };
}

export function agentResponseToToolResponse(
  response: AgentResponse,
  options: { conversationId: string; approvalId?: string },
): ToolResponse {
  // A refusal can carry the still-pending action internally. Do not send its
  // arguments or preview back to someone who can no longer approve it.
  if (response.approvalState) {
    return {
      success: false,
      code: `approval_${response.approvalState}`,
      error: response.text,
    };
  }
  if (response.error !== undefined) {
    return {
      success: false,
      error: response.error,
      ...(options.approvalId && { code: "approval_failed" }),
    };
  }

  // Only the decision's own result determines its outcome. A follow-up turn
  // can have unrelated tool failures or ask for another approval.
  const decision = response.cards?.find(
    (card): card is ToolApprovalCard =>
      card.kind === "tool-approval" &&
      (!options.approvalId || card.id === options.approvalId) &&
      (card.state === "output-error" ||
        card.state === "output-denied" ||
        card.state === "output-available"),
  );
  const failure =
    options.approvalId && !decision
      ? response.toolResults?.[0]?.error
      : undefined;
  if (decision?.state === "output-error" || failure) {
    return {
      success: false,
      code: "approval_failed",
      error: decision?.error ?? failure?.message ?? response.text,
    };
  }
  const outcome = decision
    ? ({
        approvalState:
          decision.state === "output-denied" ? "cancelled" : "approved",
      } as const)
    : {};
  const [first, ...others] = response.pendingConfirmations ?? [];
  if (first) {
    return {
      ...approvalRequest(first, options.conversationId),
      ...outcome,
      ...(response.text ? { text: response.text } : {}),
      ...(others.length && {
        additionalConfirmations: others.map((item) =>
          approvalRequest(item, options.conversationId),
        ),
      }),
    };
  }

  // The raw tool results are the agent's working material (search hits,
  // entity bodies); the reply carries the answer and handles to what it wrote.
  const readYourWrites = getReadYourWritesHandles(response.toolResults);

  return {
    success: true,
    data: {
      text: response.text,
      conversationId: options.conversationId,
      ...outcome,
      ...(readYourWrites.length > 0 ? { readYourWrites } : {}),
    },
  };
}
