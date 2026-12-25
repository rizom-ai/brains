import {
  AttachmentCardDataSchema,
  StructuredChatCardSchema,
  type AssistantTurn,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { EntityLinks } from "./entity-citation";
import { guestCitations } from "./guest-citations";
import { definedFields } from "@brains/utils/strip-undefined";
import { isPeerMessageTool } from "@brains/contracts/chat";
import { getErrorMessage } from "@brains/utils/error";
import { stableJson } from "@brains/utils/hash";
import { isPlainRecord } from "@brains/utils/predicates";
import {
  toolConfirmationSchema,
  toolErrorSchema,
  toolResponseSchema,
  toolSuccessSchema,
} from "@brains/mcp-service";
import type {
  BrainAgentResult,
  EntityReadForm,
  PendingConfirmation,
  StructuredChatCard,
  ToolResultData,
} from "./agent-types";
import { namedNoteIndex } from "./note-matching";
import { searchToolDataSchema } from "./tool-data-schemas";
import {
  broadScope,
  buildToolSourceCitations,
  buildToolSourcesCard,
  narrowSearchFallback,
  selectAnswerSources,
  type SourceCandidate,
} from "./answer-sources";

const toolCallArgsSchema = z.record(z.string(), z.unknown());
const sdkToolErrorSchema = z.object({
  type: z.literal("tool-error"),
  toolCallId: z.string(),
  toolName: z.string(),
  input: z.unknown(),
  error: z.unknown(),
});
const jobIdSchema = z.looseObject({ jobId: z.string() });

/** Choose a record for static guidance only. Never reorder the tool output. */
export function searchRecordForReminder(
  output: unknown,
  question: string,
):
  | {
      entity: { id: string; entityType: string; content?: string | undefined };
      index: number;
    }
  | undefined {
  const result = toolSuccessSchema.safeParse(output);
  if (!result.success) return undefined;
  const hits = searchToolDataSchema.safeParse(result.data.data).data?.results;
  const first = hits?.[0];
  if (!hits || !first) return undefined;
  const index = namedNoteIndex(hits, question);
  return { entity: hits[index]?.entity ?? first.entity, index };
}

const structuredChatCardParserSchema = z.custom<StructuredChatCard>(
  (value) => StructuredChatCardSchema.safeParse(value).success,
  "expected structured chat card",
);
const toolDataCardsSchema = z.object({
  cards: z.array(structuredChatCardParserSchema),
});
const toolStatePromptDataSchema = z.object({
  currentState: z.object({
    prompt: z.string().min(1).optional(),
  }),
});
const attachmentToolDataSchema = z
  .object({
    documentId: z.string().min(1).optional(),
    entityId: z.string().min(1).optional(),
    attachment: AttachmentCardDataSchema,
  })
  .transform((data, ctx) => {
    // A card is addressed by whichever id the tool supplied. Resolving it here
    // makes "no id" a parse failure and gives the parsed value a non-optional
    // attachmentId, so callers need no second check.
    const attachmentId = data.documentId ?? data.entityId;
    if (attachmentId === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "attachment needs a documentId or entityId",
      });
      return z.NEVER;
    }
    return { attachmentId, attachment: data.attachment };
  });

/** Human-readable noun for an attachment's media type, for card copy. */
function describeAttachmentMedia(mediaType: string): string {
  if (mediaType === "application/pdf") return "PDF";
  const [type, subtype] = mediaType.split("/");
  if (type === "image") return "image";
  if (subtype) return subtype.toUpperCase();
  return "artifact";
}

function buildQueuedAttachmentDescription(
  mediaLabel: string,
  attachmentType?: string,
): string {
  if (attachmentType === "uploaded") {
    return `Uploaded ${mediaLabel} save has been queued. This artifact will open once the job completes.`;
  }
  return `${mediaLabel} generation has been queued. This artifact will open once the job completes.`;
}

export function buildToolResultPromptFallback(
  toolResults: ToolResultData[],
): string | undefined {
  for (const toolResult of toolResults) {
    const parsed = toolStatePromptDataSchema.safeParse(toolResult.data);
    if (parsed.success && parsed.data.currentState.prompt) {
      return parsed.data.currentState.prompt;
    }
  }
  return undefined;
}

/**
 * The reply for a turn whose model text is empty after a failed tool call:
 * the latest tool error, so the caller is not left with a blank answer.
 */
export function buildToolErrorFallback(
  toolResults: ToolResultData[],
): string | undefined {
  const failed = [...toolResults].reverse().find((result) => result.error);
  return failed?.error
    ? `I couldn't complete that: ${failed.error.message}`
    : undefined;
}

export function buildAttachmentCardFromToolData(
  data: unknown,
): StructuredChatCard | undefined {
  const jobIdParsed = jobIdSchema.safeParse(data);
  const attachmentParsed = attachmentToolDataSchema.safeParse(data);
  if (!attachmentParsed.success) return undefined;

  const { attachmentId, attachment } = attachmentParsed.data;
  const source = attachment.source;
  const mediaLabel = describeAttachmentMedia(attachment.mediaType);
  const queuedDescription = buildQueuedAttachmentDescription(
    mediaLabel,
    source?.attachmentType,
  );
  return {
    kind: "attachment",
    id: `attachment:${attachmentId}`,
    title: attachment.filename ?? `Generated ${mediaLabel}`,
    // Only describe the work as queued when there is a job backing it;
    // an already-materialized attachment arrives without a jobId.
    ...definedFields({
      jobId: jobIdParsed.success ? jobIdParsed.data.jobId : undefined,
      description: jobIdParsed.success ? queuedDescription : undefined,
    }),
    attachment: {
      mediaType: attachment.mediaType,
      url: attachment.url,
      ...definedFields({
        downloadUrl: attachment.downloadUrl,
        previewUrl: attachment.previewUrl,
        filename: attachment.filename,
        sizeBytes: attachment.sizeBytes,
        source: source && definedFields(source),
      }),
    },
  };
}

export interface ExtractedResults {
  guestAnswer?: string;
  toolResults: ToolResultData[];
  pendingConfirmations: PendingConfirmation[];
  cards: StructuredChatCard[];
  totalToolCalls: number;
}

type AgentStep = BrainAgentResult["steps"][number];
type StepToolResult = AgentStep["toolResults"][number];
type ToolCallArgs = Map<string, Record<string, unknown>>;

/** A step's record-shaped call arguments, by the id of the call that sent them. */
export function toolCallArgs(step: AgentStep): ToolCallArgs {
  return new Map(
    step.toolCalls.flatMap((call) => {
      if (!call.toolCallId) return [];
      const parsed = toolCallArgsSchema.safeParse(call.input);
      return parsed.success ? [[call.toolCallId, parsed.data] as const] : [];
    }),
  );
}

export interface StepFailures {
  results: ToolResultData[];
  /** The calls that failed, whose results are not counted again. */
  callIds: Set<string>;
}

/**
 * SDK validation can reject a call before our handler runs; execution
 * exceptions likewise appear in content rather than toolResults. Keep
 * both as attempted calls so retries cannot turn failures invisible.
 */
export function stepFailures(
  step: AgentStep,
  args: ToolCallArgs,
): StepFailures {
  const rejected = step.toolCalls.filter(
    (call) => call.invalid === true || call.error !== undefined,
  );
  const callIds = new Set(rejected.map((call) => call.toolCallId));
  const results: ToolResultData[] = rejected.map((call) => ({
    toolName: call.toolName,
    ...definedFields({ args: args.get(call.toolCallId) }),
    error: {
      code: "invalid_tool_call",
      message: getErrorMessage(call.error, "SDK rejected the tool call"),
    },
  }));
  for (const part of step.content ?? []) {
    const parsed = sdkToolErrorSchema.safeParse(part);
    if (!parsed.success || callIds.has(parsed.data.toolCallId)) continue;
    const failure = parsed.data;
    callIds.add(failure.toolCallId);
    const input = toolCallArgsSchema.safeParse(failure.input);
    results.push({
      toolName: failure.toolName,
      ...definedFields({
        args: input.success ? input.data : args.get(failure.toolCallId),
      }),
      error: {
        code: "tool_execution_failed",
        message: getErrorMessage(failure.error, "Tool execution failed"),
      },
    });
  }
  return { results, callIds };
}

export interface RequestedConfirmation {
  confirmation: PendingConfirmation;
  card: StructuredChatCard;
}

/** Compare what approval would run, not the wording or the fresh token a
 * retry receives. Keep the original arguments intact for the actual replay. */
function actionKey({ toolName, args }: PendingConfirmation): string {
  if (!isPlainRecord(args)) return stableJson([toolName, args]);
  const {
    confirmed: _confirmed,
    confirmationToken: _token,
    _rizomConfirmationToken: _serviceToken,
    ...action
  } = args;
  return stableJson([toolName, action]);
}

/**
 * A tool's request for approval, as the confirmation the turn holds and the
 * card that shows it; both carry the same id and copy.
 */
export function confirmationFrom(params: {
  toolResult: StepToolResult;
  /** What the call sent, shown on the card. */
  args: Record<string, unknown> | undefined;
  /** An ambiguous provider ID cannot identify the input on the card. */
  reusedCallId?: boolean;
}): RequestedConfirmation | undefined {
  const { toolResult } = params;
  const parsed = toolConfirmationSchema.safeParse(toolResult.output);
  if (!parsed.success) return undefined;
  const request = parsed.data;
  // Provider call IDs can repeat across turns. Only a fresh server ID
  // may authorize this proposal, even if the same action is requested again.
  const peer = isPeerMessageTool(request.toolName);
  const id = `approval:${peer ? "peer-" : ""}${crypto.randomUUID()}`;
  const shared = {
    id,
    toolName: request.toolName,
    summary: request.summary,
    ...definedFields({
      toolCallId: peer || params.reusedCallId ? id : toolResult.toolCallId,
      completionSummary: request.completionSummary,
      preview: request.preview,
    }),
  };
  return {
    confirmation: { ...shared, args: request.args },
    card: {
      kind: "tool-approval",
      ...shared,
      state: "approval-requested",
      ...definedFields({
        input: peer ? { message: request.preview } : params.args,
      }),
    },
  };
}

export interface ToolOutcome {
  result: ToolResultData;
  cards: StructuredChatCard[];
  sources: SourceCandidate[];
}

/**
 * A tool's output as the turn records it: its result, the cards it shows and
 * the sources it read. A cached repeat records nothing.
 */
export function toolResultFrom(params: {
  toolResult: StepToolResult;
  args: Record<string, unknown> | undefined;
  links: EntityLinks | undefined;
  /** How an entity type's reads hand its content back. */
  readForm?: EntityReadForm | undefined;
}): ToolOutcome | undefined {
  const { toolName, output } = params.toolResult;
  const parsed = toolResponseSchema.safeParse(output);
  if (!parsed.success) return { result: { toolName }, cards: [], sources: [] };

  const success = toolSuccessSchema.safeParse(parsed.data);
  if (success.success && success.data.cached === true) return undefined;

  const failure = toolErrorSchema.safeParse(parsed.data);
  const data =
    success.success && success.data.data != null
      ? success.data.data
      : undefined;
  const job = jobIdSchema.safeParse(data);
  const result: ToolResultData = {
    toolName,
    ...definedFields({
      args: params.args,
      error: failure.success
        ? {
            message: failure.data.error,
            ...definedFields({ code: failure.data.code }),
          }
        : undefined,
      data,
      jobId: job.success ? job.data.jobId : undefined,
    }),
  };
  if (data === undefined) return { result, cards: [], sources: [] };

  const structuredCards = toolDataCardsSchema.safeParse(data);
  const attachmentCard = buildAttachmentCardFromToolData(data);
  return {
    result,
    cards: [
      ...(structuredCards.success ? structuredCards.data.cards : []),
      ...(attachmentCard ? [attachmentCard] : []),
    ],
    sources: buildToolSourceCitations({
      toolName,
      data,
      args: params.args,
      links: params.links,
      readForm: params.readForm,
    }),
  };
}

export function extractToolResults(
  steps: BrainAgentResult["steps"],
  /** The answer, when known: its sources are the results it names. */
  answer?: string,
  /** Where the site shows entities, so a source links to its page. */
  links?: EntityLinks,
  /** How an entity type's reads hand its content back, so a source quotes its text. */
  readForm?: EntityReadForm,
  /** Present only on a public visitor turn. */
  guestQuestion?: string,
): ExtractedResults {
  const toolResults: ToolResultData[] = [];
  const cards: StructuredChatCard[] = [];
  const sourceCandidates: SourceCandidate[] = [];
  const pendingConfirmations: PendingConfirmation[] = [];
  let totalToolCalls = 0;

  for (const step of steps) {
    totalToolCalls += step.toolCalls.length;
    const args = toolCallArgs(step);
    const failures = stepFailures(step, args);
    toolResults.push(...failures.results);

    const requestedActions = new Set<string>();
    const callCounts = new Map<string, number>();
    for (const { toolCallId } of step.toolResults) {
      callCounts.set(toolCallId, (callCounts.get(toolCallId) ?? 0) + 1);
    }
    for (const toolResult of step.toolResults) {
      if (failures.callIds.has(toolResult.toolCallId)) continue;
      if (toolResult.output === null) continue;
      const callArgs = args.get(toolResult.toolCallId);

      const reusedCallId = callCounts.get(toolResult.toolCallId) !== 1;
      const requested = confirmationFrom({
        toolResult,
        args: reusedCallId ? undefined : callArgs,
        reusedCallId,
      });
      if (requested) {
        const { confirmation, card } = requested;
        // Every outgoing peer message requires its own decision, even a repeat.
        if (!isPeerMessageTool(confirmation.toolName)) {
          const key = actionKey(confirmation);
          if (requestedActions.has(key)) continue;
          requestedActions.add(key);
        }
        pendingConfirmations.push(confirmation);
        cards.push(card);
        continue;
      }

      const outcome = toolResultFrom({
        toolResult,
        args: callArgs,
        links,
        readForm,
      });
      if (!outcome) continue;
      cards.push(...outcome.cards);
      if (
        answer &&
        toolResult.toolName === "system_search" &&
        broadScope.safeParse(callArgs?.["scope"]).success
      )
        narrowSearchFallback(outcome.sources, callArgs?.["query"], answer);
      sourceCandidates.push(...outcome.sources);
      toolResults.push(outcome.result);
    }

    // The record ends at the step that asked for approval.
    if (pendingConfirmations.length > 0) break;
  }

  const citations =
    guestQuestion !== undefined && answer !== undefined
      ? guestCitations(answer, sourceCandidates, links)
      : undefined;
  const sourcesCard = buildToolSourcesCard(
    selectAnswerSources(
      sourceCandidates,
      citations?.prose ?? answer,
      guestQuestion === undefined
        ? undefined
        : {
            question: guestQuestion,
            links,
            cited: citations?.cited,
          },
    ),
  );
  if (sourcesCard) cards.push(sourcesCard);

  return {
    ...(citations && { guestAnswer: citations.render(cards) }),
    toolResults,
    pendingConfirmations,
    cards,
    totalToolCalls,
  };
}

const runResultSchema = z.object({
  activeRun: z
    .object({ id: z.string().min(1), status: z.enum(["active", "completed"]) })
    .optional(),
  completedReview: z
    .object({ id: z.string().min(1), status: z.literal("completed") })
    .optional(),
});

/**
 * The tools a turn called, in call order, each by name and whether it
 * answered; a refused or failed call keeps its public error code. Arguments
 * and results stay out: they can hold private content.
 */
export function buildTurnToolCalls(
  toolResults: ToolResultData[],
): NonNullable<AssistantTurn["toolCalls"]> {
  return toolResults.slice(0, 50).map((result) => {
    const runs =
      result.toolName === "playbook_manage" && !result.error
        ? runResultSchema.safeParse(result.data).data
        : undefined;
    const action = result.args?.["action"];
    // A follow-up on a completed review must not fall through to the
    // only other active run in the conversation.
    const checkedRunId =
      action === "status" &&
      (result.args?.["playbookId"] || result.args?.["runId"])
        ? runs?.activeRun?.id
        : action === "start"
          ? runs?.completedReview?.id
          : undefined;
    return {
      toolName: result.toolName,
      ok: result.error === undefined,
      ...definedFields({
        code: result.error?.code,
        startedRunId:
          action === "start" && runs?.activeRun?.status === "active"
            ? runs.activeRun.id
            : undefined,
        checkedRunId,
      }),
    };
  });
}
