import {
  APICallError,
  wrapLanguageModel,
  type LanguageModelMiddleware,
} from "ai";
import type { LanguageModel } from "ai";
import { createImageDescriber } from "./image-description";
import { requiredToolChoice } from "./required-tool-choice";
import { textOnlyPrompt } from "./text-only-messages";

type RuntimeModel = Parameters<typeof wrapLanguageModel>[0]["model"];
type GenerateResult = Awaited<
  ReturnType<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>
>;

/** How a model on the model runtime takes what the brain sends it. */
export interface LocalRuntimeOptions {
  /** The model reads images itself, as a vision model does. */
  readsImages?: boolean;
  /** Describes an uploaded image for a model that reads only text. */
  describeImagesWith?: LanguageModel | undefined;
  /** A tool result is answered without thinking: no other model writes answers. */
  answersWithoutThinking?: boolean;
}

/**
 * A model on the model runtime, with what the runtime does not do for it:
 * uploads reach the model as text, but for the images a model that reads
 * images sees itself; a first step that ends with no reply and no call
 * gets one more chance to answer or call a tool; a step that may
 * call tools and thinks past a limit is answered without thinking; a required
 * call is constrained to one, since the runtime ignores the tool choice; and
 * a tool result can be answered without thinking, which costs most of a turn
 * at ~20 tokens/s while tool choice is where thinking pays.
 */
export function withLocalRuntime(
  model: RuntimeModel,
  options: LocalRuntimeOptions,
): RuntimeModel {
  return wrapLanguageModel({
    model,
    middleware: [
      textOnlyFiles(options),
      ...(options.answersWithoutThinking ? [answerWithoutThinking] : []),
      withoutStoredQuotes,
      retryAfterSilence,
      boundedThinking,
      requiredToolChoice,
    ],
  });
}

function textOnlyFiles(options: LocalRuntimeOptions): LanguageModelMiddleware {
  const describeImage =
    options.describeImagesWith &&
    createImageDescriber(options.describeImagesWith);
  return {
    specificationVersion: "v3",
    transformParams: async ({ params }) => ({
      ...params,
      prompt: await textOnlyPrompt(
        params.prompt,
        describeImage,
        options.readsImages,
      ),
    }),
  };
}

type GenerateParams = Parameters<
  NonNullable<LanguageModelMiddleware["transformParams"]>
>[0]["params"];

/** The same request with the model's thinking turned off. */
function withoutThinking(params: GenerateParams): GenerateParams {
  return {
    ...params,
    providerOptions: {
      ...params.providerOptions,
      local: { ...params.providerOptions?.["local"], reasoningEffort: "none" },
    },
  };
}

/** A trailing evidence reminder doesn't change which step is being answered. */
function lastTurnRole({ prompt }: GenerateParams): string | undefined {
  const last = prompt.at(-1);
  return last?.role === "system" ? prompt.at(-2)?.role : last?.role;
}

const answerWithoutThinking: LanguageModelMiddleware = {
  specificationVersion: "v3",
  // Only an effort the brain asked for is turned off: without one, the
  // runtime's default stands.
  transformParams: async ({ params }) =>
    lastTurnRole(params) === "tool" &&
    params.providerOptions?.["local"]?.["reasoningEffort"] !== undefined
      ? withoutThinking(params)
      : params,
};

/**
 * The output a step that may call tools gets before its thinking is taken to
 * have run away. Of 227 turns measured on qwen3.6:35b, 221 spent under 2,400
 * tokens; the other six spent 5,000 to 9,700, up to 192 s, on questions
 * answered in a word.
 */
const THINKING_LIMIT = 3_000;

/** The end of a cut-off step's reasoning that the model concludes from. */
const REASONING_TAIL = 4_000;

/**
 * The same request, ending with the model's own cut-off reasoning and asked
 * for what it had settled on, without thinking further.
 */
function concludingFrom(
  params: GenerateParams,
  result: GenerateResult,
): GenerateParams {
  const reasoning = result.content
    .flatMap((part) => (part.type === "reasoning" ? [part.text] : []))
    .join("\n")
    .slice(-REASONING_TAIL);
  return withoutThinking({
    ...params,
    prompt: [
      ...params.prompt,
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Your thinking on this was cut off for length. It ended:\n\n${reasoning}\n\nGive the reply or the tool call you had settled on, without thinking further.`,
          },
        ],
      },
    ],
  });
}

/**
 * A step that may call tools replies or calls in a few hundred tokens. A
 * thinking model sometimes settles its answer early and then redrafts it for
 * thousands more, so a step the runtime stops at the limit with nothing but
 * reasoning concludes from the end of that reasoning, without thinking
 * further. One stopped inside its reply is asked again in full. A step with
 * no tools, which writes a draft, has no limit.
 */
/** The runtime's error for a tool call whose arguments end early. */
function cutToolCall(error: unknown): boolean {
  return (
    APICallError.isInstance(error) &&
    /invalid tool call arguments/.test(error.message) &&
    /unexpected end of JSON input/.test(error.message)
  );
}

const boundedThinking: LanguageModelMiddleware = {
  specificationVersion: "v3",
  wrapGenerate: async ({ doGenerate, params, model }) => {
    const thinks =
      params.providerOptions?.["local"]?.["reasoningEffort"] !== "none";
    const bounded =
      (params.tools?.length ?? 0) > 0 &&
      thinks &&
      (params.maxOutputTokens ?? Infinity) > THINKING_LIMIT;
    if (!bounded) return doGenerate();
    const result = await Promise.resolve(
      model.doGenerate({ ...params, maxOutputTokens: THINKING_LIMIT }),
    ).catch((error: unknown) => {
      // A call cut off mid-arguments reaches us as the runtime's error,
      // not as a step stopped at the limit: a long call, such as an edit
      // that restates a whole note, is asked again without the limit.
      if (cutToolCall(error)) return null;
      throw error;
    });
    if (!result) return model.doGenerate(params);
    if (result.finishReason.unified !== "length") return result;
    const retry = await model.doGenerate(
      silent(result) ? concludingFrom(params, result) : params,
    );
    return { ...retry, usage: addUsage(result.usage, retry.usage) };
  },
};

/** A step that ends with no reply and no call. */
function silent(result: GenerateResult): boolean {
  return result.content.every(
    (part) =>
      part.type === "reasoning" || (part.type === "text" && !part.text.trim()),
  );
}

/** The quote an update's reply gives of what it stored, with its tail. */
const STORED_QUOTE =
  /(^|\n)(?:Stored now:|No longer stored:)\n(?:> [^\n]*(?:\n|$))+(?:… and \d+ more changed lines\n?)?/g;

/**
 * An earlier reply's quote of what an update stored reaches a local model as
 * a pointer to storage: given the quote, it answered a later request to read
 * the entity from it, though the quote is partial and storage can change.
 */
const withoutStoredQuotes: LanguageModelMiddleware = {
  specificationVersion: "v3",
  transformParams: async ({ params }) => ({
    ...params,
    prompt: params.prompt.map((message) =>
      message.role === "assistant"
        ? {
            ...message,
            content: message.content.map((part) =>
              part.type === "text"
                ? {
                    ...part,
                    text: part.text.replace(
                      STORED_QUOTE,
                      "$1(What was stored was shown to the user; read it from storage to quote it.)",
                    ),
                  }
                : part,
            ),
          }
        : message,
    ),
  }),
};

const retryAfterSilence: LanguageModelMiddleware = {
  specificationVersion: "v3",
  wrapGenerate: async ({ doGenerate, params, model }) => {
    const result = await doGenerate();
    const firstStep = lastTurnRole(params) === "user";
    const canCall =
      (params.tools?.length ?? 0) > 0 &&
      (params.toolChoice === undefined || params.toolChoice.type === "auto");
    const finished = result.finishReason.unified;
    if (
      !firstStep ||
      !canCall ||
      (finished !== "stop" && finished !== "length") ||
      !silent(result)
    )
      return result;
    // Silence is not a request to act. A forced choice could turn a draft
    // into an outbound message, or a text-only question into a lookup.
    const retry = await model.doGenerate(withoutThinking(params));
    return { ...retry, usage: addUsage(result.usage, retry.usage) };
  },
};

const sum = (a?: number, b?: number): number | undefined =>
  a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0);

function addUsage(
  a: GenerateResult["usage"],
  b: GenerateResult["usage"],
): GenerateResult["usage"] {
  return {
    inputTokens: {
      total: sum(a.inputTokens.total, b.inputTokens.total),
      noCache: sum(a.inputTokens.noCache, b.inputTokens.noCache),
      cacheRead: sum(a.inputTokens.cacheRead, b.inputTokens.cacheRead),
      cacheWrite: sum(a.inputTokens.cacheWrite, b.inputTokens.cacheWrite),
    },
    outputTokens: {
      total: sum(a.outputTokens.total, b.outputTokens.total),
      text: sum(a.outputTokens.text, b.outputTokens.text),
      reasoning: sum(a.outputTokens.reasoning, b.outputTokens.reasoning),
    },
  };
}
