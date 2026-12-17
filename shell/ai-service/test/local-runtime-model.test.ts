import { describe, expect, it } from "bun:test";
import {
  APICallError,
  generateText,
  jsonSchema,
  stepCountIs,
  tool,
  type ModelMessage,
} from "ai";
import { MockLanguageModelV3 } from "ai/test";
import {
  withLocalRuntime,
  type LocalRuntimeOptions,
} from "../src/local-runtime-model";

type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;
type Call = MockLanguageModelV3["doGenerateCalls"][number];

const usage: ModelResponse["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

function respond(content: ModelResponse["content"]): ModelResponse {
  return {
    content,
    finishReason: content.some((part) => part.type === "tool-call")
      ? { unified: "tool-calls", raw: "tool_calls" }
      : { unified: "stop", raw: "stop" },
    usage,
    warnings: [],
  };
}

const reply = (text: string): ModelResponse =>
  respond([{ type: "text", text }]);
/** The turn a thinking model ends after settling on a call in its reasoning. */
const silence = (): ModelResponse =>
  respond([{ type: "reasoning", text: "So the tool call should be..." }]);

/** A model that answers each call with the next response in turn. */
function scripted(responses: ModelResponse[]): MockLanguageModelV3 {
  return new MockLanguageModelV3({
    doGenerate: async (): Promise<ModelResponse> => {
      const next = responses.shift();
      if (!next) throw new Error("No more responses");
      return next;
    },
  });
}

/** A vision model that describes what it is shown, or fails. */
function visionModel(description: string | Error): MockLanguageModelV3 {
  return new MockLanguageModelV3({
    modelId: "vision",
    doGenerate: async (): Promise<ModelResponse> => {
      if (description instanceof Error) throw description;
      return reply(description);
    },
  });
}

// A one-page PDF whose only text is "Distributed Systems Primer".
const primerPdf = Buffer.from(
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDI0IFRmIDcyIDcyMCBUZCAoRGlzdHJpYnV0ZWQgU3lzdGVtcyBQcmltZXIpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwMzQ4IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDE4CiUlRU9GCg==",
  "base64",
);

const uploads: ModelMessage = {
  role: "user",
  content: [
    { type: "text", text: "Summarize these." },
    {
      type: "file",
      data: new Uint8Array(primerPdf),
      mediaType: "application/pdf",
      filename: "distributed-systems-primer.pdf",
    },
    {
      type: "file",
      data: new Uint8Array([137, 80, 78, 71]),
      mediaType: "image/png",
      filename: "harbor.png",
    },
  ],
};

const save = tool({
  description: "Save a note",
  inputSchema: jsonSchema({
    type: "object",
    properties: { title: { type: "string" } },
    required: ["title"],
    additionalProperties: false,
  }),
  execute: async () => "Saved.",
});

/** The user parts of the prompt the runtime's model received. */
function userParts(call: Call | undefined): { type: string; text?: string }[] {
  if (!call) throw new Error("The model was not called");
  return call.prompt.flatMap((message) =>
    message.role === "user" ? message.content : [],
  );
}

async function sendUploads(
  options: LocalRuntimeOptions,
  times = 1,
): Promise<MockLanguageModelV3> {
  const inner = scripted(Array.from({ length: times }, () => reply("Done.")));
  const model = withLocalRuntime(inner, options);
  for (const _time of Array.from({ length: times }))
    await generateText({ model, messages: [uploads] });
  return inner;
}

describe("uploads for a local model that reads only text", () => {
  it("reach it as a PDF's text and the name of a file it cannot read", async () => {
    const parts = userParts((await sendUploads({})).doGenerateCalls[0]);

    expect(parts.map((part) => part.type)).toEqual(["text", "text", "text"]);
    const [, pdf, image] = parts;
    expect(pdf?.text).toContain('"distributed-systems-primer.pdf"');
    expect(pdf?.text).toContain("Distributed Systems Primer");
    expect(image?.text).toContain('"harbor.png"');
    expect(image?.text).toContain("Its contents are not shown to you.");
  });

  it("reach a model that reads images as a PDF's text and the image itself", async () => {
    const parts = userParts(
      (await sendUploads({ readsImages: true })).doGenerateCalls[0],
    );

    expect(parts.map((part) => part.type)).toEqual(["text", "text", "file"]);
    expect(parts[1]?.text).toContain("Distributed Systems Primer");
  });

  it("reach it with the vision model's description of an image", async () => {
    const vision = visionModel("A harbor at dawn, with two fishing boats.");

    const inner = await sendUploads({ describeImagesWith: vision });

    expect(userParts(inner.doGenerateCalls[0])[2]?.text).toContain(
      "It shows: A harbor at dawn, with two fishing boats.",
    );
    expect(
      userParts(vision.doGenerateCalls[0]).some((part) => part.type === "file"),
    ).toBe(true);
  });

  it("have each image described once", async () => {
    const vision = visionModel("A harbor at dawn.");

    await sendUploads({ describeImagesWith: vision }, 2);

    expect(vision.doGenerateCalls).toHaveLength(1);
  });

  it("name an image without a description when the vision model fails", async () => {
    const inner = await sendUploads({
      describeImagesWith: visionModel(new Error("runtime down")),
    });

    expect(userParts(inner.doGenerateCalls[0])[2]?.text).toContain(
      "Its contents are not shown to you.",
    );
  });
});

describe("a first step that ends with no reply and no call", () => {
  it("can still choose a tool on the retry, counting both attempts", async () => {
    const inner = scripted([
      silence(),
      respond([
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "system_create",
          input: JSON.stringify({ title: "Harbor" }),
        },
      ]),
    ]);

    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Keep these files.",
      tools: { system_create: save },
    });

    expect(result.steps[0]?.toolCalls.map((call) => call.input)).toEqual([
      { title: "Harbor" },
    ]);
    // Both attempts count toward the turn.
    expect(result.usage.inputTokens).toBe(2);
    expect(result.usage.outputTokens).toBe(2);
    expect(inner.doGenerateCalls.map((call) => call.toolChoice?.type)).toEqual([
      "auto",
      "auto",
    ]);
  });

  it("can answer directly without being forced to search or contact a peer", async () => {
    const inner = scripted([silence(), reply("Draft: When do you open?")]);
    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Draft a question. Do not send it or search.",
      tools: { agent_call: save, system_search: save },
      providerOptions: { local: { reasoningEffort: "low" } },
    });
    expect(result.text).toBe("Draft: When do you open?");
    expect(result.toolCalls).toEqual([]);
    const [first, retry] = inner.doGenerateCalls;
    expect(retry?.prompt).toEqual(first?.prompt);
    expect(retry?.tools).toEqual(first?.tools);
    expect(retry?.responseFormat).toBeUndefined();
    expect(retry?.toolChoice?.type).toBe("auto");
    expect(retry?.providerOptions?.["local"]?.["reasoningEffort"]).toBe("none");
    expect(result.usage.inputTokens).toBe(2);
  });

  it("preserves a reminder after the question when retrying a silent first step", async () => {
    const inner = scripted([silence(), reply("No time given.")]);
    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Use only this notice. When do we meet?",
      prepareStep: ({ messages }) => ({
        messages: [
          ...messages,
          { role: "system", content: "Check the supplied evidence." },
        ],
      }),
      tools: { system_search: save },
    });
    expect(result.text).toBe("No time given.");
    expect(inner.doGenerateCalls[1]?.prompt).toEqual(
      inner.doGenerateCalls[0]?.prompt,
    );
    expect(result.usage.inputTokens).toBe(2);
  });

  it("stops after a second silence", async () => {
    const inner = scripted([silence(), silence()]);
    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Keep these files.",
      tools: { system_create: save },
    });
    expect(result.text).toBe("");
    expect(result.toolCalls).toEqual([]);
    expect(inner.doGenerateCalls).toHaveLength(2);
    expect(result.usage.inputTokens).toBe(2);
  });

  for (const afterSilence of [false, true]) {
    it(`preserves a provider decline ${afterSilence ? "on retry" : "on the first attempt"}`, async () => {
      const inner = scripted([
        ...(afterSilence ? [silence()] : []),
        {
          ...respond([]),
          finishReason: { unified: "content-filter", raw: "content_filter" },
        },
      ]);
      const result = await generateText({
        model: withLocalRuntime(inner, {}),
        prompt: "Keep these files.",
        tools: { system_create: save },
      });
      expect(result.finishReason).toBe("content-filter");
      expect(result.toolCalls).toEqual([]);
      expect(inner.doGenerateCalls).toHaveLength(afterSilence ? 2 : 1);
    });
  }

  it("is kept when it has no tools to call", async () => {
    const inner = scripted([silence()]);

    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Keep these files.",
    });

    expect(result.text).toBe("");
    expect(inner.doGenerateCalls).toHaveLength(1);
  });

  it("is kept after a tool result, which it answers", async () => {
    const inner = scripted([silence()]);

    await generateText({
      model: withLocalRuntime(inner, {}),
      messages: [
        { role: "user", content: "Keep these files." },
        {
          role: "assistant",
          content: [
            {
              type: "tool-call",
              toolCallId: "call-1",
              toolName: "system_create",
              input: { title: "Harbor" },
            },
          ],
        },
        {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: "call-1",
              toolName: "system_create",
              output: { type: "text", value: "Saved." },
            },
          ],
        },
      ],
      tools: { system_create: save },
    });

    expect(inner.doGenerateCalls).toHaveLength(1);
  });
});

describe("a step that may call tools", () => {
  const withoutThinking = { local: { reasoningEffort: "none" } } as const;
  /** A step the runtime stopped at its output limit. */
  const cutOff = (content: ModelResponse["content"]): ModelResponse => ({
    ...respond(content),
    finishReason: { unified: "length", raw: "length" },
  });

  async function ask(
    responses: ModelResponse[],
    options: {
      maxOutputTokens?: number;
      providerOptions?: typeof withoutThinking;
    } = {},
  ): Promise<{ text: string; inputTokens: number | undefined; calls: Call[] }> {
    const inner = scripted(responses);
    const result = await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Am I Karim?",
      tools: { system_create: save },
      ...options,
    });
    return {
      text: result.text,
      inputTokens: result.usage.inputTokens,
      calls: inner.doGenerateCalls,
    };
  }

  it("concludes from the end of its reasoning, without thinking further, when its thinking runs past the limit, counting both", async () => {
    const { text, inputTokens, calls } = await ask([
      cutOff([
        { type: "reasoning", text: `${"x".repeat(5000)} I will answer: No.` },
      ]),
      reply("No."),
    ]);
    const conclusion = userParts(calls[1]).at(-1)?.text ?? "";
    expect(conclusion).toContain("I will answer: No.");
    expect(conclusion).toContain("Give the reply or the tool call");
    // Only the end of the reasoning is handed back.
    expect(conclusion.length).toBeLessThan(4300);
    expect(userParts(calls[0])).toHaveLength(1);

    expect(text).toBe("No.");
    expect(inputTokens).toBe(2);
    expect(calls.map((call) => call.maxOutputTokens)).toEqual([
      3000,
      undefined,
    ]);
    expect(calls.map((call) => call.providerOptions)).toEqual([
      undefined,
      withoutThinking,
    ]);
  });

  describe("whose tool call the limit cut off", () => {
    /** The error the runtime returns for a call cut off mid-arguments. */
    const cutCall = (): APICallError =>
      new APICallError({
        message:
          'llama-server returned invalid tool call arguments for "system_create": unexpected end of JSON input',
        url: "http://127.0.0.1:11434/v1/chat/completions",
        requestBodyValues: {},
        statusCode: 500,
        isRetryable: true,
      });

    /** A model that fails each call under the limit with `failure`. */
    function failingUnderLimit(failure: () => Error): MockLanguageModelV3 {
      return new MockLanguageModelV3({
        doGenerate: async (options): Promise<ModelResponse> => {
          if (options.maxOutputTokens === 3000) throw failure();
          return respond([
            {
              type: "tool-call",
              toolCallId: "call-1",
              toolName: "system_create",
              input: JSON.stringify({ title: "Harbor" }),
            },
          ]);
        },
      });
    }

    it("is asked again once without the limit, so a long call can finish", async () => {
      const inner = failingUnderLimit(cutCall);

      const result = await generateText({
        model: withLocalRuntime(inner, {}),
        prompt: "Keep these files.",
        tools: { system_create: save },
        maxRetries: 0,
      });

      expect(result.steps[0]?.toolCalls.map((call) => call.input)).toEqual([
        { title: "Harbor" },
      ]);
      expect(inner.doGenerateCalls.map((call) => call.maxOutputTokens)).toEqual(
        [3000, undefined],
      );
      // Thinking stays on: only the limit is lifted.
      expect(inner.doGenerateCalls[1]?.providerOptions).toBeUndefined();
    });

    it("leaves any other runtime failure to the caller", async () => {
      const inner = failingUnderLimit(
        () =>
          new APICallError({
            message: "model runner has unexpectedly stopped",
            url: "http://127.0.0.1:11434/v1/chat/completions",
            requestBodyValues: {},
            statusCode: 500,
          }),
      );

      const failure = await generateText({
        model: withLocalRuntime(inner, {}),
        prompt: "Keep these files.",
        tools: { system_create: save },
        maxRetries: 0,
      }).then(
        () => undefined,
        (error: unknown) => error,
      );

      expect(String(failure)).toContain(
        "model runner has unexpectedly stopped",
      );
      expect(inner.doGenerateCalls).toHaveLength(1);
    });
  });

  it("is asked again in full when its reply is what the limit cut off", async () => {
    const { text, calls } = await ask([
      cutOff([{ type: "text", text: "The long answer starts" }]),
      reply("The long answer, whole."),
    ]);

    expect(text).toBe("The long answer, whole.");
    expect(calls.map((call) => call.maxOutputTokens)).toEqual([
      3000,
      undefined,
    ]);
    expect(calls.map((call) => call.providerOptions)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("keeps a smaller limit the caller set", async () => {
    const { calls } = await ask([reply("No.")], { maxOutputTokens: 500 });

    expect(calls.map((call) => call.maxOutputTokens)).toEqual([500]);
  });

  it("has no limit when it is asked not to think", async () => {
    const { calls } = await ask([reply("No.")], {
      providerOptions: withoutThinking,
    });

    expect(calls.map((call) => call.maxOutputTokens)).toEqual([undefined]);
  });
});

describe("a step with no tools to call", () => {
  it("has no limit, as a draft may be long", async () => {
    const inner = scripted([reply("A long draft.")]);

    await generateText({
      model: withLocalRuntime(inner, {}),
      prompt: "Draft the essay.",
    });

    expect(inner.doGenerateCalls.map((call) => call.maxOutputTokens)).toEqual([
      undefined,
    ]);
  });
});

describe("an earlier reply that quoted what an update stored", () => {
  it("reaches a local model without the quote, which it reads from storage", async () => {
    const inner = scripted([reply("Done.")]);

    await generateText({
      model: withLocalRuntime(inner, {}),
      messages: [
        {
          role: "assistant",
          content:
            "Completed: Updated note.\n\nStored now:\n> ## Operations revision 1\n> Rewrite this section.\n… and 4 more changed lines",
        },
        { role: "user", content: "Read the note from storage again." },
      ],
    });

    const [call] = inner.doGenerateCalls;
    const earlier = JSON.stringify(
      call?.prompt.filter((message) => message.role === "assistant"),
    );
    expect(earlier).toContain("Completed: Updated note.");
    expect(earlier).not.toContain("Operations revision 1");
    expect(earlier).toContain("read it from storage");
  });
});

describe("a tool result", () => {
  const thinking = { local: { reasoningEffort: "low" } } as const;

  async function stepOptions(
    options: LocalRuntimeOptions,
    withEffort = true,
  ): Promise<unknown[]> {
    const inner = scripted([
      respond([
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "system_create",
          input: JSON.stringify({ title: "Harbor" }),
        },
      ]),
      reply("Saved."),
    ]);
    await generateText({
      model: withLocalRuntime(inner, options),
      prompt: "Keep these files.",
      tools: { system_create: save },
      ...(withEffort && { providerOptions: thinking }),
      stopWhen: stepCountIs(2),
    });
    return inner.doGenerateCalls.map((call) => call.providerOptions);
  }

  it("is answered without thinking, after thinking to choose the tool", async () => {
    expect(await stepOptions({ answersWithoutThinking: true })).toEqual([
      thinking,
      { local: { reasoningEffort: "none" } },
    ]);
  });

  it("is answered as the runtime decides when no effort was asked for", async () => {
    expect(await stepOptions({ answersWithoutThinking: true }, false)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("is answered with the same effort when another model writes answers", async () => {
    expect(await stepOptions({})).toEqual([thinking, thinking]);
  });
});
