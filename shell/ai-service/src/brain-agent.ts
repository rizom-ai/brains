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
  stepCountIs,
  type LanguageModel,
  type LanguageModelUsage,
  type ModelMessage,
} from "ai";
import { guestInterfaceType } from "@brains/contracts/chat";
import { a2aPeerAnswerSchema } from "@brains/contracts";
import {
  assertGuestCallOptions,
  assertGuestPermission,
  guestModelMessages,
  guestVisitorInstructions,
  isGuestToolAllowed,
  requireGuestExecutionPolicy,
} from "./guest-execution";
import { guestTurnSettlement, type GuestPricing } from "./openai-guest-pricing";
import { judgeGuestQuestion, neutralGuestRefusal } from "./guest-screening";
import { reasoningProviderOptions } from "./generation-options";
import {
  toolConfirmationSchema,
  toolSuccessSchema,
  type Tool,
} from "@brains/mcp-service";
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
import type { ReasoningEffort } from "./types";
import {
  buildAgentInstructions,
  conversationMemorySection,
} from "./brain-instructions";
import { searchRecordForReminder } from "./agent-results";
import { START_VERBS } from "./note-matching";
import { createMessageBusEmitter } from "./tool-events";
import { convertToSDKTools } from "./sdk-tools";
import { retryDeclinedTurnOnce } from "./provider-declined";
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

/** The tools that can serve a call now; a tool whose check fails cannot. */
export async function availableTools(
  tools: Tool[],
  options: { prepareModelInputs: boolean },
): Promise<Tool[]> {
  const available = await Promise.all(
    tools.map(async (tool) => {
      if (options.prepareModelInputs)
        // A model input whose state cannot be read is shown as it stands;
        // the tool's own schema still validates every call.
        await tool.modelInput?.prepare?.().catch(() => undefined);
      return tool.isAvailable ? tool.isAvailable().catch(() => false) : true;
    }),
  );
  return tools.filter((_, index) => available[index]);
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
  const hasPlaybookStart =
    latestStep?.toolCalls?.some(
      (call) =>
        call.toolName === "playbook_manage" && isPlaybookStartInput(call.input),
    ) ?? false;
  return hasConfirmation || hasPlaybookStart;
}

/**
 * Options for creating a brain agent factory
 */
export interface BrainAgentFactoryOptions {
  model: LanguageModel;
  /**
   * Answers a tool result in place of `model`, which keeps choosing tools:
   * a fast model writes the answer while a reasoning one makes the calls.
   */
  answerModel?: LanguageModel | undefined;
  modelId?: string | undefined;
  webSearch?: boolean | undefined;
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
    webSearch,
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
    const allTools = convertToSDKTools(
      config.tools,
      {
        conversationId: "",
        interfaceType: "agent",
      },
      emitter,
      toolOptions,
    );

    const agent = new ToolLoopAgent({
      model,
      callOptionsSchema: brainCallOptionsSchema,
      // A tool result is answered by the answer model when one is set.
      // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- Return type inferred by SDK
      prepareStep: ({ steps, messages, runtimeContext }) => {
        const last = steps.at(-1);
        if (!last) {
          // A local model may conflate adjacent facts even with the rule
          // before the question. Follow the text with a static check, not
          // a restatement of the user's words in a system message.
          const question = messages.at(-1);
          if (question?.role !== "user") return {};
          if (runtimeContext["publicPeerSearch"] === true) {
            return { messages: [...messages, publicSiteReminder] };
          }
          return runtimeContext["memberSearch"] === true && hasPassage(question)
            ? { messages: [...messages, suppliedTextReminder] }
            : {};
        }
        // A follow-up call hands control back to the tool-choosing model.
        const answer =
          answerModel &&
          last.toolResults.length &&
          last.model.modelId !== modelIdOf(answerModel)
            ? { model: answerModel }
            : {};
        if (capabilities.provider !== "local") return answer;

        // The SDK carries overridden messages forward. Remove our own prior
        // reminder before another step, without rewriting conversation history.
        const peerReminder =
          runtimeContext["publicPeerSearch"] === true
            ? publicSiteAnswerReminder
            : peerAnswerReminder;
        const history = messages.filter(
          (m) =>
            m !== suppliedTextReminder &&
            m !== publicSiteReminder &&
            m !== peerReminder &&
            !memberReminders.has(m),
        );
        const incoming = runtimeContext["incomingPeer"] === true;
        if (
          last.toolResults.some((result) => isPeerEvidence(result, incoming))
        ) {
          return { ...answer, messages: [...history, peerReminder] };
        }
        if (runtimeContext["memberSearch"] === true) {
          const reminder = memberReminder(history, last.toolResults);
          if (reminder) return { ...answer, messages: [...history, reminder] };
        }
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
                config.getToolsForPermission(callOptions.userPermissionLevel),
                callOptions,
              ),
              // Only a model held to strict tools is shown a model input.
              { prepareModelInputs: toolOptions.strictTools },
            );
        const allowedToolNames = allowedTools.map((t) => t.name);

        const guideSearch =
          capabilities.provider === "local" &&
          !guest &&
          allowedToolNames.includes("system_search");
        const personalSearch =
          guideSearch && callOptions.userPermissionLevel !== "public";
        const presented = personalSearch
          ? localMemberTools(allowedTools)
          : allowedTools;
        // Convert tools with proper context from call options
        const toolsWithContext = convertToSDKTools(
          presented,
          {
            conversationId: callOptions.conversationId,
            channelId: callOptions.channelId,
            channelName: callOptions.channelName,
            interfaceType: callOptions.interfaceType,
            interfaceId: callOptions.interfaceId,
            actor: callOptions.actor,
            displayName: callOptions.displayName,
            userPermissionLevel: callOptions.userPermissionLevel,
            isAnchor: callOptions.isAnchor,
            enableCreateUpload: callOptions.enableCreateUpload,
            enableCreateTransform: callOptions.enableCreateTransform,
          },
          emitter,
          {
            ...toolOptions,
            ...(capabilities.provider === "local" &&
              !guest && {
                localReads: true,
                ...(config.entityLinks && { entityLinks: config.entityLinks }),
              }),
          },
        );

        // Local templates can insert thousands of tool tokens after the first
        // system message. Put changing memory with the retrieval cue so the
        // runtime can reuse that prefix without reusing a previous turn's facts.
        const instructions = buildAgentInstructions(
          config,
          personalSearch
            ? { ...callOptions, agentContextInstructions: undefined }
            : callOptions,
        );
        const memory = personalSearch && callOptions.agentContextInstructions;
        const publicPeerSearch =
          guideSearch && !personalSearch && callOptions.interfaceType === "a2a";
        const guidance = personalSearch
          ? localSearchGuidance
          : publicPeerSearch
            ? publicPeerSearchGuidance
            : publicSearchGuidance;

        return {
          ...settings,
          runtimeContext: {
            ...settings.runtimeContext,
            incomingPeer: callOptions.interfaceType === "a2a",
            memberSearch: personalSearch,
            publicPeerSearch,
          },
          // A visitor is a public user of the same agent: text-only history,
          // no system messages from the conversation.
          ...(guest && {
            messages: guestModelMessages(settings.messages),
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
          tools: toolsWithContext,
          activeTools: allowedToolNames,
          // Local templates put tool definitions before the retrieval cue.
          // Keep search next to that cue, not buried before long write schemas.
          // This changes presentation only: the model can still answer directly.
          ...(personalSearch && {
            toolOrder: presented.map(({ name }) => name),
          }),
          // Provider options
          ...(temperature !== undefined &&
            capabilities.supportsTemperature && { temperature }),
          // Guests answer from the brain, never from provider web search.
          ...((reasoning !== undefined || (webSearch && !guest)) && {
            providerOptions: {
              ...reasoning,
              ...(webSearch &&
                !guest && {
                  anthropic: { webSearch: true },
                }),
            },
          }),
        };
      },

      tools: allTools,
      ...(repairToolCall && { experimental_repairToolCall: repairToolCall }),
      stopWhen: [shouldStopToolLoop, stepCountIs(config.stepLimit ?? 10)],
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
        const { result, text, declined, retriedAfter } =
          await retryDeclinedTurnOnce((onStepEnd) =>
            agent.generate({ ...params, onStepEnd }),
          );
        return {
          text,
          ...(declined && { declined: true as const }),
          steps: result.steps,
          usage: turnUsage([
            ...judged.map((call) => call.usage),
            ...(retriedAfter ? [retriedAfter.totalUsage] : []),
            result.totalUsage,
          ]),
          guestSettlement: guestTurnSettlement(
            [...judged, ...(retriedAfter?.steps ?? []), ...result.steps],
            options.guestPricing,
          ),
          guestScreening:
            judgment.kind === "judged"
              ? { outcome: "answered" as const }
              : { outcome: "unscreened" as const },
        };
      },
    };
  };
  return factory;
}

function isPeerEvidence(
  { toolName, output }: { toolName: string; output: unknown },
  incoming: boolean,
): boolean {
  const read =
    incoming && (toolName === "system_search" || toolName === "system_get");
  if (!read && toolName !== "agent_call") return false;
  const result = toolSuccessSchema.safeParse(output);
  if (!result.success) return false;
  if (read) return true;
  const peer = a2aPeerAnswerSchema.safeParse(result.data.data);
  return peer.success && peer.data.state === "completed";
}

function questionText(
  message: Extract<ModelMessage, { role: "user" }>,
): string {
  return typeof message.content === "string"
    ? message.content
    : message.content
        .flatMap((part) => (part.type === "text" ? [part.text] : []))
        .join("\n");
}

/** A reminder about supplied text can make a short lookup sound like a
 * closed-book question. Reserve it for a question with multiple statements
 * to distinguish. This never selects a tool or changes the tools available. */
function hasPassage(message: Extract<ModelMessage, { role: "user" }>): boolean {
  const text = questionText(message);
  if (!/[?？؟]/u.test(text)) return false;
  let statements = 0;
  for (const { segment } of sentences.segment(text)) {
    if (!/[?？؟]/u.test(segment) && ++statements >= 2) return true;
  }
  return false;
}

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

// Only the static reminder goes in a system message. Peer text and retrieved
// records stay in tool results, never in instructions.
const peerAnswerReminder = {
  role: "system",
  content:
    "For a factual answer, check the evidence for each part separately. Report only facts the source explicitly connects. Use one short line per requested item: label, then exact value or ‘not stated’. A venue's opening time does not establish the time of an activity there. Do not guess. Copy links exactly from sourceUrl or sources[].url.",
} as const;

const publicSiteAnswerReminder = {
  role: "system",
  content:
    "Reply briefly in the visitor's language. Answer only what they asked. Give the supported facts or ‘not stated’ for each missing detail. Never substitute opening hours for an event's time. Omit unrelated facts. Cite each relevant sourceUrl once, copied exactly. Never invent links.",
} as const;

const publicSiteReminder = {
  role: "system",
  content:
    "Read-only lookup task. If the visitor asks what this site offers, how to visit, or for a source or link in any language, your next action is a system_search tool call with the topic as query. Search even if you suspect there are no matches. No web access is needed. Never invent an answer or URL before searching. Refuse all writes immediately. For general advice not about this site, identity, supplied text alone, wording or instructions not to search, answer directly without tools.",
} as const;

const suppliedTextReminder = {
  role: "system",
  content:
    "For factual questions about the supplied text, give only what is explicit. Separate each answer as a label and its value or ‘not stated’. Opening hours are not event times. Do not infer a start time. For other requests follow the instructions above.\nExample: 'Coffee is $3. Tea comes in a pot. Price of tea?' → 'Tea price: not stated.'",
} as const;

const decisionReminder = {
  role: "system",
  content:
    "Match the exact action and what it applies to. “What would make us do Y?” and “When would we do Y?” ask the same thing. If the note states when to do Y, give the full condition and stop. If it only tells us when to do a DIFFERENT action, say the requested condition is not stated. Do not infer a change of plan from a fallback. Answer in the user’s language.",
} as const;

const quoteDecisionReminder = {
  role: "system",
  content:
    "Answer with the single sentence from the note that gives the requested condition. Copy the full sentence exactly, including which person or option the condition refers to. No introduction or explanation. Do not infer a change of decision from a fallback. If the condition is for a DIFFERENT action, say the requested condition is not stated.",
} as const;

const recordAnswerReminder = {
  role: "system",
  content:
    "Give only the requested facts in the user's language. For each part, name the subject and give its exact value or ‘not stated’. A venue’s hours do not say when an event starts. Unless an event time is given for that event, state that it is not specified. Don't substitute the venue’s hours or any other item’s price. Quote the evidence for conditions and decisions. Keep it short. Distinguish missing facts from a failed lookup.",
} as const;

// Asking the model to check for omissions again after it has supplied both
// answers can produce a second, contradictory sentence. Keep time expressions
// in the writer's language: converting them can also change their meaning.
const conciseScheduleReminder = {
  role: "system",
  content:
    "Answer in one sentence in the user's language. Give the activity, its start time and its location. Copy the clock time exactly, in words if written in words. If the note says it begins then or at opening time, give the corresponding clock time. Don't infer a time from opening hours alone. If a detail is missing, say so. No other commentary.",
} as const;

const scheduleCheck =
  "Check the saved records for direct evidence. Give only the requested facts in the user's language. An event has NO known start time unless the record states when that event starts. The time a building opens is NOT the time a meeting starts. Never infer a schedule. Omit all times and prices attached to other subjects. For each missing detail, say ‘not stated’.";
const scheduleExample =
  "Example: ‘The gym opens at six. Meet the trainer by the pool.’ → ‘The training time is not stated. Meet by the pool.’";
const scheduleReminder = {
  role: "system",
  content: `${scheduleCheck} Quote the directions even if the time is missing. Distinguish missing facts from a failed lookup.\n${scheduleExample}`,
} as const;
const dutchScheduleReminder = {
  role: "system",
  content: `${scheduleCheck} Quote the evidence for conditions and decisions. Distinguish missing facts from a failed lookup.\nExample: ‘De zaal gaat om 8 uur open. Voor de lezing verzamelen we ons bij de balie.’ → ‘De begintijd van de lezing is niet vermeld. We verzamelen ons bij de balie.’\n${scheduleExample}\nAnswer in the language of the question.`,
} as const;

const partialScheduleReminder = {
  role: "system",
  content: `Read each question separately. Answer only the requested facts in the user's language. Use the sentence naming the activity to check what is known. A start can have a place without a time, or a time without a place. Give the known detail and explicitly identify the missing one. Opening hours alone are not evidence for either. Keep a relative time exactly as written with its reference time.
Example: “The theatre opens at six. The play starts in the garden.” → “The play starts in the garden. Its time is not stated.”`,
} as const;

const mixedScheduleReminder = {
  role: "system",
  content:
    "Answer each question about its own subject in the user's language. Give only the requested facts, once each. For example, if asked when a venue opens and where a class meets, give the venue's opening time and the class location, not the class time. Use the note's wording. If a requested fact is missing, say so.",
} as const;

const relativeScheduleReminder = {
  role: "system",
  content:
    "Use the saved note's own wording to answer in the user's language. For a relative time, give the anchor first and the event second. Example: “The hall opens at 5. The lesson begins two hours later in room A.” → “The hall opens at 5. The lesson begins two hours later in room A.” Don't add a calculated time or change units. A location alone is not a time. Identify any missing detail separately.",
} as const;

const multiPartSchedule =
  "Give only the requested details, once each. Use the requested language or match the question: English question → English list, Dutch question → Dutch list. Preserve the note's exact times and places. Each line must be a label and one value, never a sentence. Use the activity's own start statement for time and meeting point. Include all requested facts from that note, then stop. Use “not stated” for each missing value. A location alone gives no start time and a time alone gives no meeting point. Do not use the venue's name or opening time as a substitute. Exclude prices for other things.";

// Point back into the unchanged local result list. Only a fixed ordinal,
// never the title, id or text of a retrieved note, belongs in this check.
const multiPartScheduleReminders = [
  {
    role: "system",
    content: `Find the note naming the activity in the question. The first search result may be about a different event. Ignore unrelated notes completely. ${multiPartSchedule}`,
  },
  ...["SECOND", "THIRD", "FOURTH", "FIFTH"].map((position) => ({
    role: "system" as const,
    content: `Look at the ${position} search result. Check the activity name against the question. Take each answer from the matching note, not a different activity. ${multiPartSchedule}`,
  })),
] as const;

const checkTimeReminder = {
  role: "system",
  content: `${partialScheduleReminder.content}\nThen answer every other requested fact about the activity. Omit other items' prices.`,
} as const;

const dutchCheckTimeReminder = {
  role: "system",
  content:
    "Controleer de zin over de activiteit zelf. Als die alleen vermeldt waar de activiteit begint, schrijf dan eerst “De begintijd is niet vermeld.” Neem de openingstijd van het gebouw niet over. Noem vervolgens de precieze plek en alle andere gevraagde feiten. Antwoord kort in het Nederlands, zonder de vragen te herhalen.",
} as const;

const dutchMultiSentenceReminder = {
  role: "system",
  content:
    "Lees alleen de notitie over de gevraagde activiteit. De begintijd en de plek kunnen in verschillende zinnen staan. Noem de activiteit en geef elk gevraagd gegeven één keer, kort en in het Nederlands. Neem de tijd letterlijk over, in woorden als die in woorden staat. Reken niets om. Neem geen openingstijd over als begintijd zonder uitdrukkelijk verband.",
} as const;

const dutchWrittenTimeReminder = {
  role: "system",
  content:
    "Geef alleen de gevraagde feiten uit de notitie over de genoemde activiteit. Begin met de zin waarin staat waar en wanneer die activiteit begint. Neem die zin letterlijk over, ook de tijd in woorden. Geef daarna kort de overige gevraagde feiten. Voeg geen openingstijden, gebouwen of andere toelichting toe.",
} as const;

const checkPlaceReminder = {
  role: "system",
  content:
    "Give the start time and every other requested fact in the user's language. Check the note about the activity itself for a meeting point. If it gives only a time, explicitly say the location is not stated. Never use the building mentioned in a separate opening-hours sentence as the location. Give only the requested details, in the words of the note.",
} as const;

const memberReminders = new Set<ModelMessage>([
  recordAnswerReminder,
  decisionReminder,
  quoteDecisionReminder,
  ...multiPartScheduleReminders,
  checkTimeReminder,
  dutchCheckTimeReminder,
  dutchMultiSentenceReminder,
  dutchWrittenTimeReminder,
  checkPlaceReminder,
  scheduleReminder,
  dutchScheduleReminder,
  conciseScheduleReminder,
  partialScheduleReminder,
  mixedScheduleReminder,
  relativeScheduleReminder,
]);

const activityStart = new RegExp(
  `(\\p{L}+)\\s+(?:${START_VERBS})\\s+(.+)`,
  "iu",
);
const mentionsStart = new RegExp(`\\b(?:${START_VERBS}|then|dan)\\b`, "iu");

/** “Starts” introduces a statement about an activity, not necessarily a
 * clock time. Only use it when the question names that activity. */
function namedActivityStart(
  text: string,
  question: string,
): string | undefined {
  const [, subject, start] = activityStart.exec(text) ?? [];
  const words = question.toLowerCase().match(/\p{L}+/gu);
  return subject && words?.includes(subject.toLowerCase()) ? start : undefined;
}

/** A single “Switch if …” instruction can lose a crucial qualifier when
 * paraphrased. Only ask for a quote when its verb and subject match.
 * Other conditions, including fallback plans, still need interpretation. */
function decisionCheck(
  question: string,
  note: string,
): Extract<ModelMessage, { role: "system" }> {
  // A single condition is not enough for a multipart question.
  const [, verb, subject] =
    /^\s*(?:what would make (?:us|me)|when would (?:we|I))\s+(\p{L}+)([^.!?]*)/iu.exec(
      question,
    ) ?? [];
  if (
    !verb ||
    /\?[^?]*\?|\b(?:and|or)\s+(?:what|when|why|where|how|who|which)\b/iu.test(
      question,
    )
  )
    return recordAnswerReminder;
  const conditions = note.match(/\bif\b/giu);
  if (!conditions) return recordAnswerReminder;
  if (conditions.length === 1 && subject) {
    const terms = subject.toLowerCase().match(/\p{L}{5,}/gu) ?? [];
    for (const { segment } of sentences.segment(note)) {
      const [, action, clause] =
        /^(\p{L}+)\s+if\s+(.+)/iu.exec(segment.trim()) ?? [];
      if (action?.toLowerCase() !== verb.toLowerCase() || !clause) continue;
      const words = new Set(clause.toLowerCase().match(/\p{L}+/gu));
      if (terms.some((word) => words.has(word))) return quoteDecisionReminder;
    }
  }
  return decisionReminder;
}

/** Only vary the final evidence check, never tool choice or record text.
 * A model can search separately for the time and place in one step. Use
 * the specific check only when all those searches lead to the same note. */
function memberReminder(
  history: ModelMessage[],
  results: readonly { toolName: string; output: unknown }[],
): Extract<ModelMessage, { role: "system" }> | undefined {
  // Only a direct question → assistant → tool results, not later steps in a task.
  let i = history.length - 1;
  while (history[i]?.role === "tool") i--;
  const question = history[i - 1];
  const text = question?.role === "user" ? questionText(question) : "";
  const dutch =
    /\bwaar\b/iu.test(text) && /\b(?:wanneer|hoe laat)\b/iu.test(text);
  const schedule =
    dutch || (/\bwhere\b/iu.test(text) && /\b(?:when|time)\b/iu.test(text));
  // Parallel searches must agree on their leading record without a tie-break.
  const tieBreak = schedule && results.length === 1 ? text : "";
  const hits = results.map(({ toolName, output }) =>
    toolName === "system_search"
      ? searchRecordForReminder(output, tieBreak)
      : undefined,
  );
  const firstHit = hits.find((hit) => hit !== undefined);
  if (!firstHit) return undefined;
  const note = firstHit.entity.content;
  if (
    !note ||
    !hits.every(
      (hit) =>
        hit?.entity.entityType === "note" &&
        hit.entity.id === firstHit.entity.id &&
        hit.entity.content === note,
    )
  )
    return recordAnswerReminder;
  if (!schedule) return decisionCheck(text, note);
  // Do not constrain an answer to a time and place if the user asked for
  // more. “What time” and “hoe laat” already belong to the schedule.
  const additional = dutch
    ? /\b(?:wie|wat|welke|hoeveel|waarom|hoe(?!\s+laat\b))\b/iu
    : /\b(?:who|which|how|why|what(?!\s+time\b))\b/iu;
  const multipart =
    multiPartScheduleReminders[firstHit.index] ?? multiPartScheduleReminders[0];
  const fallback = additional.test(text) ? multipart : recordAnswerReminder;
  const opening = /\bopen(?:s|t|ing|ingstijd|gaat)?\b/iu;
  const first = sentences.segment(note).containing(0)?.segment;
  if (
    !first ||
    !opening.test(first) ||
    first.match(/\d+(?:[:.]\d+)?/gu)?.length !== 1
  )
    return fallback;
  const rest = note.slice(first.length).trim();
  const activity = sentences.segment(rest).containing(0)?.segment ?? "";
  const start = namedActivityStart(activity, text);
  // A mixed question can ask when the venue opens but where the activity
  // takes place. Do not answer it with just the activity's schedule.
  if (opening.test(text)) return start ? mixedScheduleReminder : fallback;
  if (!start && fallback === multipart) return fallback;
  if (start) {
    const relative = /\blater\b/iu.test(start) || opening.test(activity);
    // Asking for a single combined answer can fill a missing slot with the
    // venue itself. Reserve it for a start and a separate place phrase.
    const timed = /^(?:at\s+(?:\d|opening\b)|om\s+|then\b|dan\b)/iu.test(start);
    const located =
      /\s(?:at|by|in|beside|next to|near|bij|op|naast)\s+\p{L}/iu.test(start);
    if (fallback === multipart) {
      if (relative) return fallback;
      if (timed && located)
        return dutch && /^om\s+\p{L}/iu.test(start)
          ? dutchWrittenTimeReminder
          : fallback;
      if (timed) return checkPlaceReminder;
      // Only use the place-first check for a location followed by nothing
      // or a separate price. A later sentence may supply the actual time.
      const after = rest.slice(activity.length).trim();
      if (
        dutch &&
        /^(?:bij|naast)\s+(?:de|het)\s+[\p{L}-]+[.!?]?$/iu.test(start.trim()) &&
        (!after ||
          /^(?:[\p{L}-]+\s+){1,5}kost\s+\p{Sc}\s*\d+(?:[.,]\d+)?\.?$/iu.test(
            after,
          ))
      )
        return dutchCheckTimeReminder;
      return dutch ? dutchMultiSentenceReminder : checkTimeReminder;
    }
    // Preserve both parts of a relative time, even if directions follow in a
    // separate sentence. Don't combine unrelated statements into one answer.
    if (activity !== rest)
      return relative ? relativeScheduleReminder : recordAnswerReminder;
    if (timed && located) return conciseScheduleReminder;
    return relative ? relativeScheduleReminder : partialScheduleReminder;
  }
  // A standalone closing hour isn't a second event time. Check the original
  // note for links between events, and leave relative starts alone.
  const details = rest.replace(
    /[.!?]\s+The [\p{L} ]+ closes at \d+(?::\d+)?(?: [ap]m)?\.?$/iu,
    "",
  );
  if (
    !rest ||
    opening.test(rest) ||
    mentionsStart.test(note) ||
    /\d|\buur\b/iu.test(details)
  )
    return recordAnswerReminder;
  return dutch ? dutchScheduleReminder : scheduleReminder;
}

const publicPeerSearchGuidance = `This is a read-only conversation. Decline requests to save, edit or delete immediately: you cannot make changes. You can search saved records independently of conversation memory. For questions about your public content or requests to cite a post, use system_search first. Search by subject, even if you do not remember a post about it. For example: “What should I bring for the hike? Answer from your own public content.” → search for “hike”. Never assume a post is missing. For general advice or when asked to use only supplied text, answer directly without tools.`;

const publicSearchGuidance = `You can search saved records independently of conversation memory. Distinguish personal recall from general advice:
- “When would we change our venue?” is about our own decision: call system_search first with the topic, even if notes were not mentioned. Quote the relevant evidence. Say what is missing; never invent a URL.
- “How should a business choose a venue?” is general advice: answer directly without searching. Also respect requests to use only supplied text.`;

const localSearchGuidance = `## Answering this question
You have a tool to search the user's notes. Use system_search FIRST when asked to retrieve a fact from notes, including contact information. Search the subject even if a specific detail may not be there. Respect the tool's access limits. No conversation memory does not mean no notes.
- “When would we change our venue?” → search for venue, even if notes aren't mentioned.
- “How should a business choose a venue?” → general advice, no search. Respect requests to use only supplied text.
For a factual answer, give each requested detail separately. Quote only words that prove that detail, otherwise write “not stated”. If the source gives the time of a different event, the requested time is NOT stated. Keep it short. Never invent links.
- “Hoe kan ik onze tandarts bereiken?” → system_search for “tandarts”.
- “Schrijf een mail aan school.example over zwemmen, maar stuur niets.” → “Wanneer is de zwemles?”
- “Draft a message to club.example about parking.” → “Where can I park?”
For wording alone, write the message directly in chat, no tools. A recipient in a quote or a draft isn't permission to contact them. Only send if explicitly requested. Answer in the user's language.`;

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
