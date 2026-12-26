import { toolSuccessSchema } from "@brains/mcp-service";
import { isPeerMessageTool } from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import type {
  PendingConfirmation,
  StructuredChatCard,
  ToolResultData,
} from "./agent-types";
import {
  buildAttachmentCardFromToolData,
  toolResultFrom,
} from "./agent-results";
import {
  buildEntityMemoryRefs,
  savedItems,
  type EntityMemoryRef,
} from "./entity-memory-refs";
import { withAnswerSources } from "./answer-sources";
import { asRecord, readString } from "@brains/utils/record-fields";

const failedToolOutputSchema = z.looseObject({
  success: z.literal(false),
});

/** A batch can run successfully without applying its only change. */
const unappliedActionSchema = z.object({
  done: z.literal(0),
  skipped: z.number(),
  failed: z.number(),
  results: z.tuple([
    z.object({ status: z.enum(["skipped", "failed"]), message: z.string() }),
  ]),
});

function statementFromConfirmationSummary(summary: string): string {
  return summary.trim().replace(/[?？]+$/u, "");
}

const INTERNAL_CONFIRMATION_FIELDS = new Set([
  "confirmed",
  "confirmationToken",
  "keptHereFor",
  "contentHash",
]);

export function toApprovalCardInput(
  args: unknown,
): Record<string, unknown> | undefined {
  const parsedArgs = asRecord(args);
  if (!parsedArgs) return undefined;
  return Object.fromEntries(
    Object.entries(parsedArgs).filter(
      ([key]) => !INTERNAL_CONFIRMATION_FIELDS.has(key),
    ),
  );
}

export interface ConfirmedActionResult {
  resultText: string;
  toolResult: ToolResultData;
  cards: StructuredChatCard[];
  entityMemoryRefs: EntityMemoryRef[];
}

/**
 * Assemble the user-facing outcome of a confirmed tool execution:
 * the completion/failure text, the tool result, the approval card (plus an
 * attachment card when the tool produced one), and the entity memory note.
 */
export function buildConfirmedActionResult(
  pendingConfirmation: PendingConfirmation,
  result: unknown,
): ConfirmedActionResult {
  const successResult = toolSuccessSchema.safeParse(result);
  const unapplied = unappliedActionSchema.safeParse(successResult.data?.data);
  const failed =
    unapplied.success || failedToolOutputSchema.safeParse(result).success;
  const prefix = failed ? "Failed" : "Completed";
  const errorMessage = unapplied.success
    ? unapplied.data.results[0].message
    : failed
      ? (readString(result, "error") ?? readString(result, "message"))
      : undefined;
  const actionLabel = statementFromConfirmationSummary(
    failed
      ? pendingConfirmation.summary
      : (pendingConfirmation.completionSummary ?? pendingConfirmation.summary),
  );
  // What the action verified, such as what storage now holds after a write.
  const detail = errorMessage ?? successResult.data?.completionDetail;
  const peer = isPeerMessageTool(pendingConfirmation.toolName);
  const resultText = peer
    ? failed
      ? (errorMessage ?? "No reply received.")
      : `${actionLabel}\n\n${detail ?? ""}`
    : detail
      ? `${prefix}: ${actionLabel}\n\n${detail}`
      : `${prefix}: ${actionLabel}`;
  const approvalInput = toApprovalCardInput(pendingConfirmation.args);
  const pendingArgs = peer ? approvalInput : asRecord(pendingConfirmation.args);
  // Recorded the way any turn records a tool's result, so a confirmed write
  // reads like one the agent made without asking.
  const outcome = toolResultFrom({
    toolResult: {
      toolCallId: pendingConfirmation.toolCallId ?? pendingConfirmation.id,
      toolName: pendingConfirmation.toolName,
      output: result,
    },
    args: pendingArgs,
    links: undefined,
  });
  const toolResult = outcome?.result ?? {
    toolName: pendingConfirmation.toolName,
  };
  const approvalCard: StructuredChatCard = {
    kind: "tool-approval",
    id: pendingConfirmation.id,
    ...(pendingConfirmation.toolCallId
      ? { toolCallId: pendingConfirmation.toolCallId }
      : {}),
    toolName: pendingConfirmation.toolName,
    ...(approvalInput ? { input: approvalInput } : {}),
    summary: pendingConfirmation.summary,
    ...(peer &&
      pendingConfirmation.preview !== undefined && {
        preview: pendingConfirmation.preview,
      }),
    ...(pendingConfirmation.completionSummary !== undefined
      ? { completionSummary: pendingConfirmation.completionSummary }
      : {}),
    state: failed ? "output-error" : "output-available",
    output: result,
    ...(failed ? { error: errorMessage ?? "Action failed" } : {}),
  };
  // A save of several files shows each saved file's attachment.
  const attachmentCards = successResult.success
    ? [successResult.data.data, ...savedItems(successResult.data.data)].flatMap(
        (data) => buildAttachmentCardFromToolData(data) ?? [],
      )
    : [];
  const cards: StructuredChatCard[] = [approvalCard, ...attachmentCards];
  const entityMemoryRefs = successResult.success
    ? buildEntityMemoryRefs([toolResult])
    : [];

  return {
    resultText,
    toolResult,
    cards:
      peer && !failed && outcome
        ? withAnswerSources(
            cards,
            outcome.sources.map(({ citation }) => citation),
          )
        : cards,
    entityMemoryRefs,
  };
}
