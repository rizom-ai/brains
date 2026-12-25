import {
  aiProviderDeclinedMessage,
  type IAgentService,
  type ChatContext,
  type AgentResponse,
  type AgentTurnResponse,
} from "@brains/ai-service";
import type { IRuntimeUploadsNamespace } from "@brains/plugins";
import type { UserPermissionLevel } from "@brains/templates";
import { createExternalActorId } from "@brains/contracts";
import { randomUUID } from "crypto";

import type {
  ITestRunner,
  ILLMJudge,
  RequirementJudgeInput,
  TestRunnerOptions,
} from "./types";
import type {
  AgentTestCase,
  EvaluationResult,
  TurnResult,
  FailureDetail,
  EvalAttachment,
} from "./schemas";
import { MetricCollector } from "./metric-collector";
import { measureTurn, type TurnMeasure } from "./turn-meter";
import {
  evaluateCriteria,
  evaluateEfficiency,
  evaluateQualityThresholds,
  type ResponseSource,
} from "./criteria-evaluator";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import { definedFields } from "@brains/utils/strip-undefined";

type ChatAttachment = NonNullable<ChatContext["attachments"]>[number];
type AgentResponseCard = NonNullable<AgentResponse["cards"]>[number];
type ToolApprovalCard = Extract<AgentResponseCard, { kind: "tool-approval" }>;

/** An agent service that says whether a turn's tool calls reach it. */
function toolCallsUnobservable(agentService: IAgentService): boolean {
  return (
    "toolCallsObservable" in agentService &&
    agentService.toolCallsObservable === false
  );
}

const TOOL_CRITERIA = [
  "expectedTools",
  "expectedAnyTool",
  "toolCountRange",
] as const;

/** The criteria of a case that are scored from its tool calls. */
function toolCriteriaOf(testCase: AgentTestCase): string[] {
  const criteria = [
    testCase.successCriteria,
    ...testCase.turns.map((turn) => turn.successCriteria ?? {}),
  ];
  return [
    ...TOOL_CRITERIA.filter((name) =>
      criteria.some((criterion) => criterion[name] !== undefined),
    ),
    ...(testCase.efficiency?.maxToolCalls !== undefined
      ? ["maxToolCalls"]
      : []),
  ];
}

/** The sources a reply shows beside its answer, from its sources cards. */
function responseSources(response: AgentResponse): ResponseSource[] {
  return (response.cards ?? []).flatMap((card) =>
    card.kind === "sources"
      ? card.sources.map(({ id, url }) => ({ id, ...definedFields({ url }) }))
      : [],
  );
}

function isToolApprovalCard(card: AgentResponseCard): card is ToolApprovalCard {
  return card.kind === "tool-approval";
}

function sanitizeEvalToolArgs(
  toolName: string,
  args: unknown,
): Record<string, unknown> {
  if (!isRecord(args)) return {};

  const { confirmationToken: _confirmationToken, ...argsWithoutToken } = args;
  if (!toolName.startsWith("system_")) return argsWithoutToken;

  const { confirmed: _confirmed, ...rest } = argsWithoutToken;
  return rest;
}

function getApprovalSignature(input: {
  toolName: string;
  args?: unknown;
  input?: unknown;
}): string {
  const args = input.args ?? input.input;
  return JSON.stringify({
    toolName: input.toolName,
    args: sanitizeEvalToolArgs(input.toolName, args),
  });
}

function dedupeApprovalIds(
  approvals: Array<{
    id: string;
    toolName: string;
    args?: unknown;
    input?: unknown;
  }>,
): string[] {
  const bySignature = new Map<string, string>();
  for (const approval of approvals) {
    const signature = getApprovalSignature(approval);
    if (!bySignature.has(signature)) {
      bySignature.set(signature, approval.id);
    }
  }
  return [...bySignature.values()];
}

function getRuntimeUploadNamespace(refKind: string): string | null {
  return refKind === "upload" ? "upload" : null;
}

function toAttachmentContent(attachment: EvalAttachment): Buffer {
  return attachment.kind === "text"
    ? Buffer.from(attachment.content, "utf8")
    : Buffer.from(attachment.dataBase64, "base64");
}

/**
 * Runs individual test cases against an agent service
 */
export class TestRunner implements ITestRunner {
  private readonly agentService: IAgentService;
  private readonly llmJudge: ILLMJudge | null;
  private readonly runtimeUploads: IRuntimeUploadsNamespace | null;

  constructor(
    agentService: IAgentService,
    llmJudge?: ILLMJudge,
    runtimeUploads?: IRuntimeUploadsNamespace,
  ) {
    this.agentService = agentService;
    this.llmJudge = llmJudge ?? null;
    this.runtimeUploads = runtimeUploads ?? null;
  }

  /**
   * Run a single test case (agent-based test cases only). An agent call that
   * throws, such as a turn the protocol under evaluation refuses, fails this
   * case alone: the rest of the run goes on.
   */
  async runTest(
    testCase: AgentTestCase,
    options: TestRunnerOptions = {},
  ): Promise<EvaluationResult> {
    try {
      return await this.runTestTurns(testCase, options);
    } catch (error) {
      const actual = getErrorMessage(error);
      return {
        testCaseId: testCase.id,
        testCaseName: testCase.name,
        passed: false,
        timestamp: new Date().toISOString(),
        turnResults: [],
        totalMetrics: MetricCollector.createFresh().getTotalMetrics(),
        qualityScores: undefined,
        failures: [
          {
            criterion: "agentCall",
            expected: "the agent answers every turn",
            actual,
            message: `The agent call failed: ${actual}`,
          },
        ],
        efficiencyPassed: true,
        efficiencyFailures: undefined,
      };
    }
  }

  private async runTestTurns(
    testCase: AgentTestCase,
    options: TestRunnerOptions,
  ): Promise<EvaluationResult> {
    // A case scored from tool calls the service cannot see would fail for
    // the wrong reason, so it is refused before it runs.
    const toolCriteria = toolCallsUnobservable(this.agentService)
      ? toolCriteriaOf(testCase)
      : [];
    if (toolCriteria.length > 0) {
      throw new Error(
        `This agent service cannot observe tool calls, which this case checks: ${toolCriteria.join(", ")}`,
      );
    }
    const conversationId = randomUUID();
    const collector = MetricCollector.createFresh();
    const turnResults: TurnResult[] = [];
    const failures: FailureDetail[] = [];
    const unjudgedRequirements: string[] = [];

    const baseContext = this.buildChatContext(testCase);
    let pendingApprovalIds: string[] = [];
    let previousAttachments: ChatAttachment[] = [];
    let lastSources: ResponseSource[] = [];
    const toolOrder: TurnMeasure["toolOrder"] = [];
    let completeOrder = true;

    for (let i = 0; i < testCase.turns.length; i++) {
      const turn = testCase.turns[i];
      if (!turn) continue;
      const attachments = this.buildTurnAttachments(turn, previousAttachments);
      if (turn.attachments !== undefined) {
        await this.seedRuntimeUploads(turn.attachments);
        previousAttachments = attachments;
      }

      collector.startTurn();
      const pendingApprovalIdsBeforeTurn = pendingApprovalIds;
      const turnContext = this.buildTurnChatContext(
        baseContext,
        turn,
        attachments,
      );
      const approvalId =
        turn.confirmPendingAction !== undefined
          ? this.resolveApprovalId(turn, pendingApprovalIds)
          : undefined;
      if (turn.confirmPendingAction !== undefined && !approvalId) {
        failures.push(unresolvedApprovalFailure(i, pendingApprovalIds));
      }
      const measured = await measureTurn((): Promise<AgentTurnResponse> =>
        turn.confirmPendingAction === undefined
          ? this.agentService.chat(
              turn.userMessage,
              conversationId,
              turnContext,
            )
          : approvalId
            ? this.agentService.confirmPendingAction(
                conversationId,
                turn.confirmPendingAction,
                approvalId,
                turn.forPlaybook
                  ? { ...turnContext, forPlaybook: true }
                  : turnContext,
              )
            : Promise.resolve(
                unresolvedApprovalResponse(i, pendingApprovalIds),
              ),
      );
      const response = measured.value;
      pendingApprovalIds = this.extractPendingApprovalIds(response);
      const metrics = {
        ...collector.endTurn({
          usage: observedProviderUsage(measured, response),
          referenceTokens: observedReferenceTokens(measured, response),
          toolResults: this.collectToolCallsForMetrics(
            response,
            turn.confirmPendingAction !== undefined
              ? pendingApprovalIdsBeforeTurn
              : [],
          ),
        }),
        ...(measured.calls > 0 && { modelCalls: measured.modelCalls }),
      };

      const toolCalls = collector.getToolCallsForTurn(i);
      // Pair the observed trace with this turn before combining evidence.
      // A missing call and an extra call in different turns must not cancel
      // out. If the tool sequences disagree, don't guess the correspondence.
      const observed = measured.toolOrder;
      const matchedOrder =
        observed.length === toolCalls.length &&
        toolCalls.every(
          ({ toolName }, index) => observed[index]?.toolName === toolName,
        )
          ? observed
          : [];
      // An unrecorded prerequisite can otherwise disappear from the case's
      // single-call count, even if every later turn has complete evidence.
      if (matchedOrder !== observed) completeOrder = false;
      toolOrder.push(...matchedOrder);
      lastSources = responseSources(response);
      // A turn the agent could not answer fails on that, once: its text is the
      // error, so holding it to the turn's criteria would only restate it.
      if (response.error !== undefined) {
        const failure = erroredTurnFailure(i, response);
        turnResults.push({
          turnIndex: i,
          userMessage: turn.userMessage,
          assistantResponse: response.text,
          toolCalls,
          metrics,
          criteriaResults: [
            {
              criterion: failure.criterion,
              passed: false,
              details: failure.message,
            },
          ],
        });
        failures.push(failure);
        continue;
      }
      const turnCriteriaResults = turn.successCriteria
        ? evaluateCriteria(
            turn.successCriteria,
            {
              text: response.text,
              sources: lastSources,
              toolOrder: matchedOrder,
            },
            toolCalls,
          )
        : [];

      turnResults.push({
        turnIndex: i,
        userMessage: turn.userMessage,
        assistantResponse: response.text,
        toolCalls,
        metrics,
        criteriaResults: turnCriteriaResults.map((result) => ({
          criterion: result.criterion,
          passed: result.passed,
          details: result.message,
        })),
      });

      failures.push(...turnCriteriaResults.filter((result) => !result.passed));

      const judged = await this.judgeResponseRequirements(
        turn.successCriteria?.responseCriteria,
        {
          userMessage: turn.userMessage,
          response: response.text,
          toolCalls,
        },
        options,
      );
      failures.push(...judged.failures);
      unjudgedRequirements.push(...judged.unjudged);
    }

    const finalCriteriaFailures = evaluateCriteria(
      testCase.successCriteria,
      {
        text: turnResults.at(-1)?.assistantResponse ?? "",
        sources: lastSources,
        toolOrder: completeOrder ? toolOrder : [],
      },
      collector.getAllToolCalls(),
    ).filter((result) => !result.passed);
    failures.push(...finalCriteriaFailures);

    const lastTurn = turnResults.at(-1);
    const judgedOverall = await this.judgeResponseRequirements(
      testCase.successCriteria.responseCriteria,
      {
        userMessage: lastTurn?.userMessage ?? "",
        response: lastTurn?.assistantResponse ?? "",
        toolCalls: lastTurn?.toolCalls ?? [],
      },
      options,
    );
    failures.push(...judgedOverall.failures);
    unjudgedRequirements.push(...judgedOverall.unjudged);

    const totalMetrics = collector.getTotalMetrics();
    const efficiencyFailures = evaluateEfficiency(testCase, totalMetrics);

    const qualityScores =
      this.llmJudge && !options.skipLLMJudge
        ? ((await this.llmJudge.scoreConversation(testCase, turnResults)) ??
          undefined)
        : undefined;

    if (qualityScores) {
      failures.push(
        ...evaluateQualityThresholds(testCase.successCriteria, qualityScores),
      );
    }

    const passed = failures.length === 0 && efficiencyFailures.length === 0;

    return {
      testCaseId: testCase.id,
      testCaseName: testCase.name,
      passed,
      timestamp: new Date().toISOString(),
      turnResults,
      totalMetrics,
      qualityScores,
      failures,
      efficiencyPassed: efficiencyFailures.length === 0,
      efficiencyFailures:
        efficiencyFailures.length > 0 ? efficiencyFailures : undefined,
      ...(unjudgedRequirements.length > 0 ? { unjudgedRequirements } : {}),
    };
  }

  /**
   * Judge a reply's response requirements. Without a judge (skipped,
   * unavailable, or an incomplete verdict) they are reported as unjudged,
   * never counted as met.
   */
  private async judgeResponseRequirements(
    requirements: string[] | undefined,
    turn: Omit<RequirementJudgeInput, "requirements">,
    options: TestRunnerOptions,
  ): Promise<{ failures: FailureDetail[]; unjudged: string[] }> {
    if (!requirements?.length) return { failures: [], unjudged: [] };
    const verdicts =
      this.llmJudge && !options.skipLLMJudge
        ? await this.llmJudge.judgeRequirements({ ...turn, requirements })
        : null;
    if (!verdicts) return { failures: [], unjudged: requirements };
    return {
      failures: verdicts
        .filter((verdict) => !verdict.met)
        .map((verdict) => ({
          criterion: "responseCriteria",
          expected: verdict.requirement,
          actual: verdict.reason,
          message: `Reply does not meet: ${verdict.requirement}`,
        })),
      unjudged: [],
    };
  }

  private collectToolCallsForMetrics(
    response: AgentTurnResponse,
    existingPendingApprovalIds: string[] = [],
  ): Array<{
    toolName: string;
    args?: Record<string, unknown>;
    result?: unknown;
  }> {
    const existingPendingApprovalIdSet = new Set(existingPendingApprovalIds);
    const newPendingConfirmations =
      response.pendingConfirmations?.filter(
        (confirmation) => !existingPendingApprovalIdSet.has(confirmation.id),
      ) ?? [];

    return [
      ...(response.toolResults?.map((toolResult, index) => ({
        toolName: toolResult.toolName,
        args: sanitizeEvalToolArgs(toolResult.toolName, toolResult.args),
        result:
          toolResult.error !== undefined
            ? {
                success: false,
                // An approved action comes first; the room was not told why
                // it broke off.
                error:
                  (index === 0 ? response.failureCause : undefined) ??
                  toolResult.error.message,
                ...(toolResult.error.code !== undefined
                  ? { code: toolResult.error.code }
                  : {}),
              }
            : toolResult.data,
      })) ?? []),
      ...newPendingConfirmations.map((confirmation) => ({
        toolName: confirmation.toolName,
        args: sanitizeEvalToolArgs(confirmation.toolName, confirmation.args),
        result: { needsConfirmation: true },
      })),
    ];
  }

  private resolveApprovalId(
    turn: AgentTestCase["turns"][number],
    pendingApprovalIds: string[],
  ): string | undefined {
    if (turn.approvalId) return turn.approvalId;
    if (pendingApprovalIds.length !== 1) return undefined;
    return pendingApprovalIds[0];
  }

  private extractPendingApprovalIds(response: AgentResponse): string[] {
    const approvalCards =
      response.cards?.filter(
        (card): card is ToolApprovalCard =>
          isToolApprovalCard(card) && card.state === "approval-requested",
      ) ?? [];
    if (approvalCards.length > 0) {
      return dedupeApprovalIds(
        approvalCards.map((card) => ({
          id: card.id,
          toolName: card.toolName,
          input: card.input,
        })),
      );
    }
    if (
      response.pendingConfirmations &&
      response.pendingConfirmations.length > 0
    ) {
      return dedupeApprovalIds(response.pendingConfirmations);
    }
    return [];
  }

  private buildChatContext(testCase: AgentTestCase): ChatContext {
    const userPermissionLevel: UserPermissionLevel =
      testCase.setup?.permissionLevel ?? "admin";
    const interfaceType = testCase.setup?.interfaceType ?? "evaluation";

    return {
      userPermissionLevel,
      ...(testCase.setup?.audience && { audience: testCase.setup.audience }),
      ...(testCase.setup?.isAnchor !== undefined
        ? { isAnchor: testCase.setup.isAnchor }
        : {}),
      interfaceType,
      // A turn has a speaker, as on every interface. Without one, its tool
      // calls are the brain's own agent's, and work they queue runs at the
      // agent's grant, not the case's permission level. A turn that names
      // its own actor replaces this one.
      actor: {
        identity: {
          kind: "external",
          externalActorId: createExternalActorId("evaluation", "operator"),
        },
        interfaceType,
        role: "user",
      },
      ...(testCase.setup?.channelId
        ? { channelId: testCase.setup.channelId }
        : {}),
      ...(testCase.setup?.channelName
        ? { channelName: testCase.setup.channelName }
        : {}),
    };
  }

  private buildTurnAttachments(
    turn: AgentTestCase["turns"][number],
    previousAttachments: ChatAttachment[],
  ): ChatAttachment[] {
    const explicitAttachments = (turn.attachments ?? []).map((attachment) =>
      this.toChatAttachment(attachment),
    );
    return [
      ...(turn.reusePreviousAttachments ? previousAttachments : []),
      ...explicitAttachments,
    ];
  }

  private toChatAttachment(attachment: EvalAttachment): ChatAttachment {
    if (attachment.kind === "text") {
      return {
        kind: "text",
        filename: attachment.filename,
        mediaType: attachment.mediaType,
        content: attachment.content,
        ...(attachment.sizeBytes !== undefined
          ? { sizeBytes: attachment.sizeBytes }
          : {}),
        ...(attachment.source !== undefined
          ? { source: attachment.source }
          : {}),
      };
    }

    const data = new Uint8Array(Buffer.from(attachment.dataBase64, "base64"));
    return {
      kind: "file",
      filename: attachment.filename,
      mediaType: attachment.mediaType,
      data,
      sizeBytes: attachment.sizeBytes ?? data.byteLength,
      ...definedFields({ source: attachment.source }),
    };
  }

  private async seedRuntimeUploads(
    attachments: EvalAttachment[],
  ): Promise<void> {
    if (!this.runtimeUploads) return;

    for (const attachment of attachments) {
      const source = attachment.source;
      if (!source) continue;
      const namespace = getRuntimeUploadNamespace(source.kind);
      if (!namespace) continue;

      await this.runtimeUploads
        .scoped({
          namespace,
          refKind: source.kind,
          routePath: "",
          createId: () => source.id,
        })
        .save({
          filename: attachment.filename,
          mediaType: attachment.mediaType,
          content: toAttachmentContent(attachment),
        });
    }
  }

  private buildTurnChatContext(
    baseContext: ChatContext,
    turn: AgentTestCase["turns"][number],
    attachments: ChatAttachment[],
  ): ChatContext {
    const context: ChatContext = { ...baseContext };
    const turnContext = turn.context;

    if (turnContext) {
      if (turnContext.userPermissionLevel !== undefined) {
        context.userPermissionLevel = turnContext.userPermissionLevel;
      }
      if (turnContext.isAnchor !== undefined) {
        context.isAnchor = turnContext.isAnchor;
      }
      if (turnContext.interfaceType !== undefined) {
        context.interfaceType = turnContext.interfaceType;
      }
      if (turnContext.channelId !== undefined) {
        context.channelId = turnContext.channelId;
      }
      if (turnContext.channelName !== undefined) {
        context.channelName = turnContext.channelName;
      }
      if (turnContext.actor !== undefined) {
        context.actor = turnContext.actor;
      }
      if (turnContext.source !== undefined) {
        context.source = turnContext.source;
      }
    }

    return attachments.length > 0 ? { ...context, attachments } : context;
  }

  /**
   * Create a fresh test runner instance
   */
  static createFresh(
    agentService: IAgentService,
    llmJudge?: ILLMJudge,
    runtimeUploads?: IRuntimeUploadsNamespace,
  ): TestRunner {
    return new TestRunner(agentService, llmJudge, runtimeUploads);
  }
}

function unresolvedApprovalMessage(
  turnIndex: number,
  pendingApprovalIds: string[],
): string {
  return (
    `Turn ${turnIndex}: cannot resolve approvalId for confirmPendingAction. ` +
    `Provide turn.approvalId explicitly when 0 or multiple confirmations are pending ` +
    `(pending=${pendingApprovalIds.length}).`
  );
}

/** A confirming turn with no single pending approval to confirm. */
function unresolvedApprovalFailure(
  turnIndex: number,
  pendingApprovalIds: string[],
): FailureDetail {
  return {
    criterion: "confirmPendingAction",
    expected: "Exactly one pending approval id or an explicit approvalId",
    actual: pendingApprovalIds,
    message: unresolvedApprovalMessage(turnIndex, pendingApprovalIds),
  };
}

/** The reply a confirming turn gets when there is nothing to confirm. */
function unresolvedApprovalResponse(
  turnIndex: number,
  pendingApprovalIds: string[],
): AgentResponse {
  return {
    text: unresolvedApprovalMessage(turnIndex, pendingApprovalIds),
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    toolResults: [],
  };
}

/** Basic MCP carries no usage on the wire. In process the SDK still reports
 * calls. Use only complete counts; never replace or add to an agent's usage. */
function observedProviderUsage(
  measured: TurnMeasure,
  { usage }: AgentResponse,
): AgentResponse["usage"] {
  if (
    usage.totalTokens ||
    usage.promptTokens ||
    usage.completionTokens ||
    !measured.calls
  )
    return usage;
  let promptTokens = 0;
  let completionTokens = 0;
  for (const { inputTokens, outputTokens } of measured.modelCalls) {
    if (inputTokens === undefined || outputTokens === undefined) return usage;
    promptTokens += inputTokens;
    completionTokens += outputTokens;
  }
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}

/**
 * A turn's reference count, when its model calls were seen: a turn whose
 * model usage shows calls the meter never saw ran elsewhere (a remote
 * brain), and has none.
 */
function observedReferenceTokens(
  measured: TurnMeasure,
  response: AgentResponse,
): number | undefined {
  return measured.calls === 0 && response.usage.totalTokens > 0
    ? undefined
    : measured.referenceTokens;
}

/** The one failure of a turn that ended in an error, a provider decline by name. */
function erroredTurnFailure(
  turnIndex: number,
  response: AgentTurnResponse,
): FailureDetail {
  const declined = response.error === aiProviderDeclinedMessage;
  // The room is told only that it failed; a report says why.
  const error = declined
    ? aiProviderDeclinedMessage
    : (response.failureCause ?? response.error ?? "Unknown error");
  return {
    criterion: declined ? "providerDeclined" : "agentError",
    expected: "A turn the agent answers",
    actual: error,
    message: declined
      ? `Turn ${turnIndex}: the AI provider declined the request`
      : `Turn ${turnIndex}: the agent failed: ${error}`,
  };
}
