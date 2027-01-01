/**
 * BrainAgent - Factory for creating ToolLoopAgent instances
 *
 * Uses AI SDK 6's ToolLoopAgent with:
 * - callOptionsSchema for type-safe runtime configuration
 * - prepareCall for dynamic identity/permission injection
 * - activeTools for permission-based tool filtering
 */
import {
  ToolLoopAgent,
  toolSearch,
  type ToolSet,
  stepCountIs,
  type LanguageModel,
  type LanguageModelUsage,
} from "ai";
import { guestInterfaceType } from "@brains/contracts/chat";
import {
  assertGuestCallOptions,
  assertGuestPermission,
  guestLookupStep,
  guestModelMessages,
  guestVisitorInstructions,
  isGuestToolAllowed,
  requireGuestExecutionPolicy,
} from "./guest-execution";
import { GuestTurnFailedError } from "./guest-turn-failure";
import {
  guestTurnSettlement,
  nothingCalled,
  type GuestPricing,
} from "./openai-guest-pricing";
import { judgeGuestQuestion, neutralGuestRefusal } from "./guest-screening";
import { guestEntityTarget, namedGuestPage } from "./guest-citations";
import { reasoningProviderOptions } from "./generation-options";
import { toolConfirmationSchema, type Tool } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import type { UserPermissionLevel } from "@brains/templates";
import type { IMessageBus } from "@brains/messaging-service";
import {
  brainCallOptionsSchema,
  type BrainAgent,
  type BrainAgentConfig,
  type BrainAgentFactory,
  type BrainAgentResult,
  type BrainCallOptions,
} from "./agent-types";
import { resolveTextModelCapabilities } from "./provider-selection";
import type { IAIService, ReasoningEffort } from "./types";
import {
  buildAgentInstructions,
  conversationMemorySection,
} from "./brain-instructions";
import {
  firstStepReminder,
  followUpReminder,
  isOwnReminder,
  lastStepReminder,
  searchGuidance,
} from "./local-answer-reminders";
import { createMessageBusEmitter } from "./tool-events";
import { convertToSDKTools } from "./sdk-tools";
import { refusedByProvider, retryDeclinedTurnOnce } from "./provider-declined";
import { createToolCallRepair } from "./tool-call-repair";

export type { BrainAgentConfig, BrainCallOptions } from "./agent-types";

export function filterToolsForCallOptions(
  tools: Tool[],
  callOptions: Pick<
    BrainCallOptions,
    "interfaceType" | "hasPriorResponseCandidate"
  >,
): Tool[] {
  return callOptions.interfaceType === guestInterfaceType
    ? tools.filter(isGuestToolAllowed)
    : tools;
}

/** The tools that can serve this caller now; one whose check fails cannot. */
export async function availableTools(
  tools: Tool[],
  options: {
    callerLevel: UserPermissionLevel;
    conversationId: string;
    prepareModelInputs: boolean;
  },
): Promise<Tool[]> {
  const available = await Promise.all(
    tools.map(async (tool) => {
      if (options.prepareModelInputs)
        // A model input whose state cannot be read is shown as it stands;
        // the tool's own schema still validates every call.
        await tool.modelInput?.prepare?.().catch(() => undefined);
      return tool.isAvailable
        ? tool.isAvailable(options.callerLevel).catch(() => false)
        : true;
    }),
  );
  const { callerLevel, conversationId } = options;
  return Promise.all(
    tools
      .filter((_, index) => available[index])
      .map(async (tool) => {
        const view = await tool
          .turnView?.({ callerLevel, conversationId })
          .catch(() => undefined);
        return view ? { ...tool, ...view } : tool;
      }),
  );
}

/** Keep preparation and actual calls on the same prefix. Only the prose
 * and presentation order change, never schemas, handlers or access. */
export function localMemberTools(tools: Tool[]): Tool[] {
  return [
    ...tools.filter(({ name }) => name !== "system_search"),
    ...tools.filter(({ name }) => name === "system_search"),
  ].map((tool) =>
    tool.localDescription
      ? { ...tool, description: tool.localDescription }
      : tool,
  );
}

/** Build from this call's authorized, available projections only. The SDK keeps
 * discovery state per generation and binds only the tools selected on a prior step. */
function specialistTools(tools: ToolSet, allowed: Tool[]): ToolSet {
  const catalog = new Map(
    allowed.flatMap(({ name, agentSpecialty }) =>
      agentSpecialty ? [[name, agentSpecialty] as const] : [],
    ),
  );
  if (!catalog.size || Object.hasOwn(tools, "load_tool")) return tools;
  const entries = Object.entries(tools).map(
    ([name, tool]) =>
      [
        name,
        catalog.has(name) ? { ...tool, deferLoading: true } : tool,
      ] as const,
  );
  return {
    ...Object.fromEntries(entries),
    load_tool: {
      ...toolSearch({ search: ({ query }) => [query], maxResults: 1 }),
      description: [
        "Load a specialist before using it. Wait for the schema, then call the tool. Loading alone does nothing.",
        ...Array.from(catalog, ([name, purpose]) => `${name}: ${purpose}`),
      ].join("\n"),
      inputSchema: z.object({ query: z.enum([...catalog.keys()]) }),
      strict: true,
    },
  };
}

// Without a scripted opening the tool result is guidance, not a reply.
// Give the model a turn to ask for missing information or use what was supplied.
const unscriptedStart = z.object({
  success: z.literal(true),
  data: z.union([
    z.object({ currentState: z.object({ prompt: z.undefined().optional() }) }),
    // A completed review has no opening. Let the agent answer the follow-up
    // or request a fresh run rather than returning an empty reply.
    z.object({
      completedReview: z.object({ status: z.literal("completed") }),
      currentState: z.undefined().optional(),
      guidance: z.string().min(1),
    }),
  ]),
});

const permissionDenied = z.object({
  success: z.literal(false),
  code: z.literal("permission_denied"),
  error: z.string(),
});
const completed = z.object({ success: z.literal(true) });

const agentLookup = z.object({
  scope: z.object({ kind: z.literal("type"), entityType: z.literal("agent") }),
});
const separateLookup =
  "Report the denied action separately. Continue any other requested work. For expertise or broader discovery, follow normal search guidance. Only for an exact name lookup: compare the requested name with entity.metadata.name. One exact match settles it even among similar hits; give requested facts from that record (domain: entity.id). If several match, ask which one. If none match, including empty results with belowThreshold, do not lower minScore or suggest alternatives unless requested. Say you found no clear match, not that the contact doesn't exist. Omit unrelated hits even if one matches the denied request.";

type ReceiptRequests = WeakMap<object, NonNullable<Tool["agentReceipt"]>>;

// Ask for a short reply on the original call, never on a separate restoration
// step. Keep this hint off the wire to handlers, approvals and stored arguments.
function offerReceipt(t: Tool, requests: ReceiptRequests): Tool {
  const outcome = t.agentReceipt;
  if (!outcome) return t;
  const view = t.modelInput;
  const shape = view ? view.inputSchema() : t.inputSchema;
  if (
    Object.hasOwn(shape, "onlyTask") ||
    Object.hasOwn(t.inputSchema, "onlyTask")
  )
    return t;
  const onlyTask = z
    .boolean()
    .optional()
    .describe(
      "True for one task even if approval is needed. False if any other work was requested, even conditionally.",
    );
  return {
    ...t,
    modelInput: {
      ...(view ?? { preserveInput: true }),
      inputSchema: () => ({ ...shape, onlyTask }),
      toToolInput: ({ onlyTask: single, ...args }): Record<string, unknown> => {
        const input = view ? view.toToolInput(args) : args;
        if (single !== true) return input;
        const marked = { ...input };
        requests.set(marked, outcome);
        return marked;
      },
    },
  };
}

const rejectedRepeat = z.object({
  input: z.object({ repeatAfter: z.string().min(1) }),
  output: z.object({
    success: z.literal(false),
    code: z.literal("invalid_input"),
  }),
});

function isPlaybookStartInput(input: unknown): boolean {
  return (
    typeof input === "object" &&
    input !== null &&
    "action" in input &&
    input.action === "start"
  );
}

export function shouldStopToolLoop(input: {
  steps: Array<{
    toolCalls?: Array<{
      toolCallId?: string;
      toolName?: string;
      input?: unknown;
    }>;
    toolResults?: Array<
      { output?: unknown; toolName?: string } & Record<string, unknown>
    >;
  }>;
}): boolean {
  const latestStep = input.steps.at(-1);
  const hasConfirmation =
    latestStep?.toolResults?.some(
      (result) => toolConfirmationSchema.safeParse(result.output).success,
    ) ?? false;
  if (hasConfirmation) return true;
  return (
    latestStep?.toolCalls?.some((call) => {
      if (
        call.toolName !== "playbook_manage" ||
        !isPlaybookStartInput(call.input)
      )
        return false;
      const result = latestStep.toolResults?.find(
        (item) =>
          item.toolName === call.toolName &&
          item["toolCallId"] === call.toolCallId,
      );
      // A mistyped repeat reference started nothing. Let the agent check
      // status and correct it; never infer or substitute a run ID here.
      if (
        rejectedRepeat.safeParse({ input: call.input, output: result?.output })
          .success
      )
        return false;
      return !unscriptedStart.safeParse(result?.output).success;
    }) ?? false
  );
}

/**
 * Options for creating a brain agent factory
 */
export interface BrainAgentFactoryOptions {
  model: LanguageModel;
  judge?: IAIService["judge"];
  /**
   * Answers a tool result in place of `model`, which keeps choosing tools:
   * a fast model writes the answer while a reasoning one makes the calls.
   */
  answerModel?: LanguageModel | undefined;
  modelId?: string | undefined;
  temperature?: number | undefined;
  reasoningEffort?: ReasoningEffort | undefined;
  /** Message bus for emitting tool invocation events */
  messageBus: IMessageBus;
  /** Prices a guest turn from its reported usage; absent: guest cost is unknown. */
  guestPricing?: GuestPricing | undefined;
}

/**
 * Create a brain agent factory
 *
 * The factory closure captures model and provider options,
 * then returns a function that creates agents with specific config
 */
export function createBrainAgentFactory(
  options: BrainAgentFactoryOptions,
): BrainAgentFactory {
  const {
    model,
    answerModel,
    modelId,
    temperature,
    reasoningEffort,
    messageBus,
  } = options;
  const capabilities = resolveTextModelCapabilities(modelId);
  const reasoning = reasoningProviderOptions(
    capabilities.provider,
    reasoningEffort,
    capabilities.supportsTemperature,
  );

  // A local model's call that fails validation is generated again by the
  // same model, reasoning as it does when choosing tools, with the tool's
  // schema constraining the arguments: without reasoning, a constrained model
  // picks a valid but different operation. A cloud model retries from the
  // validation error itself.
  const repairToolCall =
    capabilities.provider === "local"
      ? createToolCallRepair(model, reasoning)
      : undefined;

  // OpenAI holds the model to a tool's strict schema, so a call cannot leave
  // out a required field or carry one the tool lacks.
  const toolOptions = { strictTools: capabilities.provider === "openai" };

  // Create event emitter backed by message bus
  const emitter = createMessageBusEmitter(messageBus);

  const factory: BrainAgentFactory = function createBrainAgent(
    config: BrainAgentConfig,
  ): BrainAgent {
    // SDK requires `tools` at construction; prepareCall replaces them per-call
    // with the right context, and activeTools filters by permission.
    const allTools: ToolSet = convertToSDKTools(
      config.tools,
      {
        conversationId: "",
        interfaceType: "agent",
      },
      emitter,
      toolOptions,
    );

    const stepLimit = config.stepLimit ?? 10;
    // The candidate window and the retry decision must agree, including
    // when a named page can only be reached through search.
    const pageMatcher =
      (id: unknown) =>
      (entity: unknown): boolean =>
        guestEntityTarget(
          entity,
          config.entityLinks,
          typeof id === "string" ? id : undefined,
        ) !== undefined;
    const agent = new ToolLoopAgent({
      model,
      callOptionsSchema: brainCallOptionsSchema.extend({
        guestSourceRequested: z.boolean().optional(),
      }),
      // A tool result is answered by the answer model when one is set.
      // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- Return type inferred by SDK
      prepareStep: ({ steps, messages, runtimeContext }) => {
        const context = {
          memberSearch: runtimeContext["memberSearch"] === true,
          publicPeerSearch: runtimeContext["publicPeerSearch"] === true,
          incomingPeer: runtimeContext["incomingPeer"] === true,
        };
        const lookup =
          runtimeContext["guestSearch"] === true
            ? guestLookupStep(
                steps,
                stepLimit,
                runtimeContext["guestSourceRequested"] === true
                  ? pageMatcher(runtimeContext["guestPageId"])
                  : undefined,
                runtimeContext["guestPageRead"] === true,
              )
            : {};
        const last = steps.at(-1);
        if (!last) {
          // Follow the text with a static check, not a restatement of the
          // user's words in a system message.
          const reminder =
            runtimeContext["networkOnly"] === true &&
            messages.at(-1)?.role === "user"
              ? {
                  role: "system" as const,
                  content:
                    "Individual messaging is unavailable. If asked to ask or contact a specific person, saved contact, Brain, domain or URL, reply that you lack access to message that individual. Call NO tool, not even search. Only an explicit request to ask the network as a whole is a broadcast. Draft or translate locally without tools. For other tasks follow the instructions above.",
                }
              : firstStepReminder(messages.at(-1), context);
          return reminder ? { messages: [...messages, reminder] } : lookup;
        }
        // A compound or unmarked request keeps its full tool and step budget.
        const receipts = runtimeContext["receiptRequests"];
        const followUp = runtimeContext["receiptFollowUp"];
        const result = last.toolResults[0];
        const requested =
          receipts instanceof WeakMap && result
            ? receipts.get(result.input)
            : undefined;
        if (
          steps.length === 1 &&
          Array.isArray(followUp) &&
          result &&
          last.toolCalls.length === 1 &&
          last.toolResults.length === 1 &&
          ((requested === "denial" &&
            permissionDenied.safeParse(result.output).success) ||
            (requested === "success" &&
              completed.safeParse(result.output).success))
        ) {
          // Keep authorized local lookup and specialist discovery one call
          // away. Neither should spend a step just restoring the catalogue.
          return { activeTools: followUp };
        }
        // Weak search hits can include the earlier, refused target. Keep
        // these outcomes separate without promoting any result to instructions.
        const opening = steps[0];
        if (
          steps.length === 2 &&
          receipts instanceof WeakMap &&
          opening?.toolCalls.length === 1 &&
          opening.toolResults.length === 1 &&
          opening.toolResults[0]?.toolName === "agent_connect" &&
          permissionDenied.safeParse(opening.toolResults[0].output).success &&
          last.toolCalls.length === 1 &&
          last.toolResults.length === 1 &&
          result?.toolName === "system_search" &&
          agentLookup.safeParse(result.input).success &&
          completed.safeParse(result.output).success
        ) {
          return {
            messages: [
              ...messages,
              { role: "system" as const, content: separateLookup },
            ],
          };
        }
        // The SDK carries step messages forward. A later search or retry
        // must not inherit guidance about the first lookup.
        if (steps.length === 3 && receipts instanceof WeakMap) {
          const history = messages.filter(
            (m) => m.role !== "system" || m.content !== separateLookup,
          );
          if (history.length !== messages.length) return { messages: history };
        }
        // A follow-up call hands control back to the tool-choosing model.
        const answer =
          answerModel &&
          last.toolResults.length &&
          last.model.modelId !== modelIdOf(answerModel) &&
          !lookup.toolChoice
            ? { ...lookup, model: answerModel }
            : lookup;
        // Out of steps, a turn that is still looking things up would end
        // without a word. Guests' last step is closed by guestLookupStep.
        const closing =
          runtimeContext["guest"] !== true && steps.length >= stepLimit - 1;
        if (capabilities.provider !== "local" && !closing) return answer;

        // The SDK carries overridden messages forward. Remove our own prior
        // reminder before another step, without rewriting conversation history.
        const history = messages.filter((m) => !isOwnReminder(m));
        if (closing)
          return {
            ...answer,
            activeTools: [],
            messages: [...history, lastStepReminder],
          };
        const reminder = followUpReminder(history, last.toolResults, context);
        if (reminder) return { ...answer, messages: [...history, reminder] };
        return history.length === messages.length
          ? answer
          : { ...answer, messages: history };
      },

      // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- Return type inferred by SDK
      prepareCall: async ({ options: callOptions, ...settings }) => {
        assertGuestPermission(callOptions);
        assertGuestCallOptions(callOptions);
        const guest = callOptions.interfaceType === guestInterfaceType;
        // Get tools available for this permission level, unless this bounded
        // model turn is intentionally text-only (for example, after executing
        // an already-confirmed action).
        const allowedTools = callOptions.disableTools
          ? []
          : await availableTools(
              filterToolsForCallOptions(
                config.getToolsForPermission(
                  callOptions.userPermissionLevel,
                  callOptions.sharedPlace?.actorPermissionLevel,
                ),
                callOptions,
              ),
              {
                callerLevel: callOptions.userPermissionLevel,
                conversationId: callOptions.conversationId,
                // Only a model held to strict tools is shown a model input.
                prepareModelInputs: toolOptions.strictTools,
              },
            );
        const allowedToolNames = allowedTools.map((t) => t.name);
        const guestSearch = guest && allowedToolNames.includes("system_search");
        const guestSourceRequested =
          guestSearch && callOptions.guestSourceRequested === true;
        const visitorMessages = guest
          ? guestModelMessages(settings.messages)
          : undefined;
        const latest = visitorMessages?.at(-1);
        const page =
          guestSourceRequested &&
          latest?.role === "user" &&
          typeof latest.content === "string"
            ? namedGuestPage(latest.content, config.entityLinks)
            : undefined;
        const guestPageId = page && `${page.entityType}:${page.id}`;
        const guestPageRead = allowedToolNames.includes("system_get")
          ? page
          : undefined;

        const guideSearch =
          capabilities.provider === "local" &&
          !guest &&
          allowedToolNames.includes("system_search");
        const personalSearch =
          guideSearch && callOptions.userPermissionLevel !== "public";
        const presented = personalSearch
          ? localMemberTools(allowedTools)
          : allowedTools;
        const receipts: ReceiptRequests | undefined =
          !guest &&
          toolOptions.strictTools &&
          !answerModel &&
          stepLimit >= 5 &&
          allowedTools.length > 1
            ? new WeakMap()
            : undefined;
        // Convert tools with proper context from call options
        const toolsWithContext = convertToSDKTools(
          receipts
            ? presented.map((t) => offerReceipt(t, receipts))
            : presented,
          {
            conversationId: callOptions.conversationId,
            channelId: callOptions.channelId,
            channelName: callOptions.channelName,
            interfaceType: callOptions.interfaceType,
            interfaceId: callOptions.interfaceId,
            actor: callOptions.actor,
            displayName: callOptions.displayName,
            userPermissionLevel: callOptions.userPermissionLevel,
            actorPermissionLevel: callOptions.sharedPlace?.actorPermissionLevel,
            readerGroupId: callOptions.sharedPlace?.groupId,
            groupReads: callOptions.groupReads,
            isAnchor: callOptions.isAnchor,
            enableCreateUpload: callOptions.enableCreateUpload,
            enableCreateTransform: callOptions.enableCreateTransform,
          },
          emitter,
          {
            ...toolOptions,
            userText: callOptions.userText,
            precedingMessage: callOptions.precedingMessage,
            judge: options.judge,
            ...(guestSourceRequested && {
              isGuestPage: pageMatcher(guestPageId),
            }),
            ...(guestPageRead && { guestPageRead }),
            ...(capabilities.provider === "local" &&
              !guest && { localReads: true }),
            ...((guest || capabilities.provider === "local") &&
              config.entityLinks && { entityLinks: config.entityLinks }),
          },
        );

        const tools =
          !guest && toolOptions.strictTools
            ? specialistTools(toolsWithContext, presented)
            : toolsWithContext;

        // Local templates can insert thousands of tool tokens after the first
        // system message. Put changing memory with the retrieval cue so the
        // runtime can reuse that prefix without reusing a previous turn's facts.
        const baseInstructions = buildAgentInstructions(
          config,
          personalSearch
            ? { ...callOptions, agentContextInstructions: undefined }
            : callOptions,
        );
        const direct = allowedToolNames.includes("agent_call");
        const network = allowedToolNames.includes("network_ask");
        const instructions =
          direct || network
            ? `${baseInstructions}\n\n## Outgoing messages\nDraft, translate or quote in your reply, with no tool calls. A request to compose a question for someone is not a request to ask them. If told not to send, do not even request approval. ${direct ? "Use only the requested recipient." : "You cannot contact a named recipient. Decline directly without a lookup. Only propose a broadcast if the user requests the network as a whole."} Never ask the network instead.`
            : baseInstructions;
        const memory = personalSearch && callOptions.agentContextInstructions;
        const publicPeerSearch =
          guideSearch && !personalSearch && callOptions.interfaceType === "a2a";
        const guidance = searchGuidance({
          personal: personalSearch,
          publicPeer: publicPeerSearch,
        });

        return {
          ...settings,
          runtimeContext: {
            ...settings.runtimeContext,
            // The SDK resolves load_tool only against active deferred names.
            // Include those candidates, not their schemas or an unrelated
            // plugin with a colliding loader name.
            receiptFollowUp: receipts
              ? Object.keys(tools).filter(
                  (name) =>
                    name === "system_search" ||
                    // Peer instructions require a refusal when these tools
                    // are absent. Don't turn a shorter list into a denial.
                    name === "agent_call" ||
                    name === "agent_set_standing" ||
                    (tools !== toolsWithContext &&
                      (name === "load_tool" || tools[name]?.deferLoading)),
                )
              : undefined,
            receiptRequests: receipts,
            incomingPeer: callOptions.interfaceType === "a2a",
            networkOnly: toolOptions.strictTools && network && !direct,
            guest,
            guestSearch,
            guestSourceRequested,
            guestPageId,
            guestPageRead: !!guestPageRead,
            memberSearch: personalSearch,
            publicPeerSearch,
          },
          // A visitor is a public user of the same agent: text-only history,
          // no system messages from the conversation.
          ...(visitorMessages && {
            messages: visitorMessages,
            allowSystemInMessages: false,
            // Only the options set below reach the provider for a guest.
            providerOptions: {},
          }),
          instructions: guest
            ? `${instructions}\n\n${guestVisitorInstructions}`
            : guideSearch
              ? [
                  { role: "system", content: instructions },
                  {
                    role: "system",
                    content: memory
                      ? `${conversationMemorySection(memory)}\n\n${guidance}`
                      : guidance,
                  },
                ]
              : instructions,
          tools,
          activeTools: Object.keys(tools),
          // Local templates put tool definitions before the retrieval cue.
          // Keep search next to that cue, not buried before long write schemas.
          // This changes presentation only: the model can still answer directly.
          ...(personalSearch && {
            toolOrder: presented.map(({ name }) => name),
          }),
          // Provider options
          ...(temperature !== undefined &&
            capabilities.supportsTemperature && { temperature }),
          ...(reasoning !== undefined && { providerOptions: { ...reasoning } }),
        };
      },

      tools: allTools,
      ...(repairToolCall && { experimental_repairToolCall: repairToolCall }),
      stopWhen: [shouldStopToolLoop, stepCountIs(stepLimit)],
    });
    return {
      generate: async (params): Promise<BrainAgentResult> => {
        assertGuestPermission(params.options);
        assertGuestCallOptions(params.options);
        const policy = requireGuestExecutionPolicy(params.options);
        if (!policy) {
          const { result, text, declined, retriedAfter } =
            await retryDeclinedTurnOnce((onStepEnd) =>
              agent.generate({ ...params, onStepEnd }),
            );
          return {
            text,
            ...(declined && { declined: true as const }),
            steps: result.steps,
            usage: turnUsage([
              ...(retriedAfter ? [retriedAfter.totalUsage] : []),
              result.totalUsage,
            ]),
          };
        }
        const last = guestModelMessages(params.messages).at(-1);
        if (
          last?.role !== "user" ||
          typeof last.content !== "string" ||
          !last.content.trim() ||
          last.content.length > policy.limits.messageCharacters
        )
          throw new Error("Guest input limit exceeded");
        // The question is judged on the guest model before the tool loop:
        // a refused question never reaches the agent and costs the judgment.
        const judgment = await judgeGuestQuestion({
          model,
          messages: guestModelMessages(params.messages),
          screening: params.options.guestScreening,
          signal: params.abortSignal,
        });
        const judged = judgment.usage ? [{ usage: judgment.usage }] : [];
        if (judgment.kind === "judged" && judgment.category !== "in-scope")
          return {
            text: params.options.guestScreening?.refusal ?? neutralGuestRefusal,
            steps: [],
            usage: {
              inputTokens: judgment.usage.inputTokens,
              outputTokens: judgment.usage.outputTokens,
              totalTokens: judgment.usage.totalTokens,
            },
            guestSettlement: guestTurnSettlement(judged, options.guestPricing),
            guestScreening: { outcome: "refused", category: judgment.category },
          };
        // What each finished model call reported, kept as it finishes: a turn
        // that fails later still owes for the calls before.
        const finished: Array<{ usage?: LanguageModelUsage }> = [...judged];
        let calling = false;
        const { result, text, declined, retriedAfter } =
          await retryDeclinedTurnOnce((onStepEnd) => {
            calling = false;
            return agent.generate({
              ...params,
              onStepStart: () => {
                calling = true;
              },
              onStepEnd: (step) => {
                calling = false;
                finished.push(step);
                onStepEnd(step);
              },
              options: {
                ...params.options,
                guestSourceRequested:
                  judgment.kind === "judged" && judgment.sourceRequested,
              },
            });
          }).catch((error: unknown): never => {
            // A call that broke off reported nothing, so its cost is unknown.
            const calls =
              calling && !refusedByProvider(error)
                ? [...finished, {}]
                : finished;
            throw new GuestTurnFailedError(
              error,
              calls.length === 0
                ? nothingCalled
                : guestTurnSettlement(calls, options.guestPricing),
            );
          });
        return {
          text,
          ...(declined && { declined: true as const }),
          steps: result.steps,
          usage: turnUsage([
            ...judged.map((call) => call.usage),
            ...(retriedAfter ? [retriedAfter.totalUsage] : []),
            result.totalUsage,
          ]),
          guestSettlement: guestTurnSettlement(finished, options.guestPricing),
          guestScreening:
            judgment.kind === "judged"
              ? {
                  outcome: "answered" as const,
                  ...(!declined &&
                    judgment.suggestConsultation && {
                      suggestConsultation: true as const,
                    }),
                }
              : { outcome: "unscreened" as const },
        };
      },
    };
  };
  return factory;
}

/** The model ID a step reports for the model that generated it. */
function modelIdOf(model: LanguageModel): string {
  return typeof model === "string" ? model : model.modelId;
}

/**
 * A turn's usage is every model call it made — each tool-loop step and, for
 * a guest, the screening judgment — not only the final answer's call.
 */
function turnUsage(
  calls: ReadonlyArray<
    Pick<LanguageModelUsage, "inputTokens" | "outputTokens" | "totalTokens">
  >,
): BrainAgentResult["usage"] {
  const sum = (
    key: "inputTokens" | "outputTokens" | "totalTokens",
  ): number | undefined =>
    calls.some((call) => call[key] !== undefined)
      ? calls.reduce((total, call) => total + (call[key] ?? 0), 0)
      : undefined;
  return {
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    totalTokens: sum("totalTokens"),
  };
}
