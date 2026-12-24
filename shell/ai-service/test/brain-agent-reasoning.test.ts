import { describe, expect, it, mock } from "bun:test";
import type { Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { z } from "@brains/utils/zod";
import { MockLanguageModelV3 } from "ai/test";
import { createBrainAgentFactory } from "../src/brain-agent";
import { withLocalRuntime } from "../src/local-runtime-model";

type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

const usage: ModelResponse["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

/** A model that searches first, then answers from the result. */
function searchingModel(
  toolName = "system_search",
  parallel = false,
): MockLanguageModelV3 {
  const responses: ModelResponse[] = [
    {
      content: (parallel
        ? ["institutions", "directions"]
        : ["institutions"]
      ).map((value, i) => ({
        type: "tool-call" as const,
        toolCallId: `call-${i + 1}`,
        toolName,
        input: JSON.stringify({ value }),
      })),
      finishReason: { unified: "tool-calls", raw: "tool_calls" },
      usage,
      warnings: [],
    },
    {
      content: [{ type: "text", text: "Found it." }],
      finishReason: { unified: "stop", raw: "stop" },
      usage,
      warnings: [],
    },
  ];
  return new MockLanguageModelV3({
    doGenerate: async (): Promise<ModelResponse> => {
      const next = responses.shift();
      if (!next) throw new Error("No more responses");
      return next;
    },
  });
}

const search: Tool = {
  name: "system_search",
  description: "Search",
  inputSchema: { value: z.string().optional() },
  visibility: "public",
  handler: mock(async () => ({ success: true as const, data: [] })),
};

async function stepOptions(modelId: string): Promise<unknown[]> {
  const model = searchingModel();
  const agent = createBrainAgentFactory({
    model,
    modelId,
    reasoningEffort: "low",
    messageBus: createMockMessageBus(),
  })({
    identity: {
      name: "Brain",
      role: "Researcher",
      purpose: "Help",
      values: [],
    },
    tools: [search],
    getToolsForPermission: () => [search],
  });
  await agent.generate({
    messages: [{ role: "user", content: "Find the white paper" }],
    options: {
      conversationId: "conv-1",
      interfaceType: "cli",
      userPermissionLevel: "admin",
      isAnchor: true,
    },
  });
  return model.doGenerateCalls.map((call) => call.providerOptions);
}

describe("reasoning across agent steps", () => {
  it("passes a local model's effort on every step, for its runtime to apply", async () => {
    expect(await stepOptions("local:qwen3:14b")).toEqual([
      expect.objectContaining({ local: { reasoningEffort: "low" } }),
      expect.objectContaining({ local: { reasoningEffort: "low" } }),
    ]);
  });

  it("keeps a cloud model's effort on every step", async () => {
    const [first, second] = await stepOptions("openai:gpt-6-luna");
    expect(first).toMatchObject({ openai: { reasoningEffort: "low" } });
    expect(second).toMatchObject({ openai: { reasoningEffort: "low" } });
  });
});

describe("answering a peer from a record", () => {
  async function evidenceCall(
    modelId: string,
    interfaceType: string,
    peerState?: string,
    userPermissionLevel: "public" | "admin" | "trusted" = "public",
    searchResults?: unknown[],
    question = "Find the article",
    secondResults?: unknown[],
  ): Promise<MockLanguageModelV3["doGenerateCalls"]> {
    const name = peerState ? "agent_call" : "system_search";
    const inner = searchingModel(name, !!secondResults);
    const record: Tool = {
      ...search,
      name,
      handler: async (args) => ({
        success: true as const,
        data: peerState
          ? { state: peerState, response: "Words from a peer", sources: [] }
          : {
              results: (z
                .object({ value: z.literal("directions") })
                .safeParse(args).success
                ? secondResults
                : searchResults) ?? [
                {
                  entity: {
                    entityType: "post",
                    id: "route-1",
                    visibility: "public",
                    content: "Words from a record",
                    metadata: { status: "published", slug: "north" },
                  },
                },
              ],
            },
      }),
    };
    const agent = createBrainAgentFactory({
      model: modelId.startsWith("local:")
        ? withLocalRuntime(inner, { answersWithoutThinking: true })
        : inner,
      modelId,
      reasoningEffort: "low",
      messageBus: createMockMessageBus(),
    })({
      identity: {
        name: "Brain",
        role: "Researcher",
        purpose: "Help",
        values: [],
      },
      tools: [record],
      getToolsForPermission: () => [record],
      entityLinks: {
        isCitable: (type) => type === "post",
        urlFor: (_, slug) => `/articles/${slug}`,
        siteBaseUrl: "example.test",
      },
    });
    await agent.generate({
      messages: [{ role: "user", content: question }],
      options: {
        conversationId: "conv-1",
        interfaceType,
        agentContextInstructions: "Public turn context",
        ...(peerState && {
          actor: { kind: "user" as const, userId: "requester" },
        }),
        userPermissionLevel,
        isAnchor: false,
      },
    });
    return inner.doGenerateCalls;
  }

  it("keeps source words in the tool result and places only a static reminder after it", async () => {
    const [first, second] = await evidenceCall("local:qwen3:8b", "a2a");
    expect(first?.prompt.at(-2)?.role).toBe("user");
    expect(first?.prompt.at(-1)?.role).toBe("system");
    expect(first?.prompt.at(-1)?.content).toContain("before searching");
    expect(first?.prompt.at(-1)?.content).toContain("what this site offers");
    expect(first?.prompt.at(-1)?.content).toContain(
      "instructions not to search, answer directly without tools",
    );
    expect(second?.prompt.map((m) => m.role)).toEqual([
      "system",
      "system",
      "user",
      "assistant",
      "tool",
      "system",
    ]);
    expect(first?.prompt[0]?.content).toContain("Public turn context");
    expect(first?.prompt[0]?.content).toContain(
      "refuse immediately without searching",
    );
    expect(first?.prompt[1]?.content).toContain(
      "search saved records independently",
    );
    expect(first?.prompt[1]?.content).not.toContain("user's notes");
    expect(first?.prompt[1]?.content).toContain("requests to cite a post");
    const [other] = await evidenceCall("local:qwen3:8b", "cli");
    expect(other?.prompt[1]?.content).toContain("Distinguish personal recall");
    expect(other?.prompt.at(-1)?.role).toBe("user");
    const result = second?.prompt.at(-2);
    expect(result?.role).toBe("tool");
    expect(JSON.stringify(result)).toContain(
      "https://example.test/articles/north",
    );
    expect(JSON.stringify(result)).toContain("Words from a record");
    const reminder = second?.prompt.at(-1);
    expect(reminder?.role).toBe("system");
    expect(reminder?.content).toContain("not stated");
    expect(reminder?.content).toContain("Omit unrelated facts");
    expect(reminder?.content).toContain("Cite each relevant sourceUrl once");
    expect(reminder?.content).not.toContain("Words from a record");
    expect(second?.providerOptions).toMatchObject({
      local: { reasoningEffort: "none" },
    });
  });

  it("checks a completed peer reply but not a pending request", async () => {
    const [, answered] = await evidenceCall(
      "local:qwen3:8b",
      "cli",
      "completed",
    );
    const [, waiting] = await evidenceCall(
      "local:qwen3:8b",
      "cli",
      "input-required",
    );
    expect(answered?.prompt.at(-1)?.role).toBe("system");
    expect(answered?.prompt.at(-1)?.content).toContain("sources[].url");
    expect(answered?.prompt.at(-1)?.content).not.toContain("Words from a peer");
    expect(waiting?.prompt.at(-1)?.role).toBe("tool");
  });

  it("does not treat a short lookup as a supplied passage", async () => {
    for (const question of [
      "What is our supplier's number?",
      "When does the train leave? Search my notes.",
    ]) {
      const [first] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        "admin",
        undefined,
        question,
      );
      expect(first?.prompt.at(-1)?.role).toBe("user");
      expect(first?.toolChoice?.type).toBe("auto");
    }
  });

  it("checks a condition attached to the requested action, not an unrelated if clause", async () => {
    const question = "What would make us move the rehearsal?";
    const check = async (content: string, ask = question): Promise<string> => {
      const [first, next] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        "trusted",
        [{ entity: { id: "hall", entityType: "note", content } }],
        ask,
      );
      expect(first?.toolChoice?.type).toBe("auto");
      expect(JSON.stringify(next?.prompt.at(-2))).toContain(content);
      return String(next?.prompt.at(-1)?.content);
    };
    const reason = "We chose the east hall for its acoustics.";
    const missing = await check(reason);
    const unrelated = await check(
      `${reason} If the windows are open, the music carries outside.`,
    );
    expect(unrelated).toContain("DIFFERENT action");
    expect(unrelated).not.toContain("windows");
    const condition = await check(
      `${reason} Move to the barn if more than 32 people register.`,
    );
    expect(condition).toBe(unrelated);
    expect(condition).toContain("ask the same thing");
    expect(condition).toContain("exact action and what it applies to");
    expect(condition).toContain("give the full condition and stop");
    expect(condition).not.toContain("barn");
    expect(await check("Move the piano if the floor is wet.")).toBe(condition);
    expect(condition).not.toBe(missing);

    const ask = "What would make us reconsider our supplier?";
    const rule =
      "Reconsider if the cheaper supplier starts answering calls on Saturdays.";
    const exact = await check(
      `We chose the supplier with Saturday support. ${rule}`,
      ask,
    );
    expect(exact).toContain("Copy the full sentence exactly");
    expect(exact).not.toContain("cheaper");
    expect(await check(rule, "When would we reconsider our supplier?")).toBe(
      exact,
    );
    expect(await check(rule, "When would we replace our supplier?")).toBe(
      condition,
    );
    expect(await check(rule, "When would we reconsider the venue?")).toBe(
      condition,
    );
    expect(await check(`Switch if prices rise. ${rule}`, ask)).toBe(condition);
    // A request for two facts must not be cut short after the condition.
    expect(await check(rule, `${ask} Why did we choose them?`)).toBe(missing);
    expect(
      await check(
        rule,
        "Why did we choose them and what would make us reconsider our supplier?",
      ),
    ).toBe(missing);
  });

  it("checks opening hours separately from meeting places only after a relevant member search", async () => {
    const english = "When and where do we meet for the walk?";
    const dutch = "Hoe laat en waar spreken we af voor de wandeling?";
    const note = "The reserve opens at 6:15. Find the guide by the willow.";
    const check = async (
      question: string,
      content: string,
      secondResults?: unknown[],
    ): Promise<string> => {
      const [first, next] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        "trusted",
        [{ entity: { id: "walk", entityType: "note", content } }],
        question,
        secondResults,
      );
      expect(first?.prompt.at(-1)?.role).toBe("user");
      expect(first?.toolChoice?.type).toBe("auto");
      expect(JSON.stringify(next?.prompt.at(-2))).toContain(content);
      const reminder = next?.prompt.at(-1);
      expect(reminder?.role).toBe("system");
      expect(reminder?.content).not.toContain(content);
      return String(reminder?.content);
    };
    const regular = await check("When does the reserve open?", note);
    expect(await check("When and where does the reserve open?", note)).toBe(
      regular,
    );
    const separate = await check(english, note);
    expect(separate).toContain("Never infer a schedule");
    const again = { entityType: "note", id: "walk", content: note };
    expect(await check(english, note, [{ entity: again }])).toBe(separate);
    expect(
      await check(english, note, [{ entity: { ...again, id: "another" } }]),
    ).toBe(regular);
    expect(await check(english, note, [])).toBe(regular);
    expect(separate).not.toContain("willow");
    expect(separate).not.toContain("De begintijd");
    expect(
      await check(
        dutch,
        "Het park gaat om 9 uur open. De gids wacht bij het hek.",
      ),
    ).toContain("De begintijd");
    // A note can supply both values, including a link to opening time.
    // Keep the answer brief instead of asking the model to revisit gaps.
    const stated = "Doors open at 8. The walk starts at 9 by the gate.";
    const concise = await check(english, stated);
    expect(concise).toContain("one sentence");
    expect(concise).toContain("in words");
    expect(concise).not.toBe(separate);
    // A one-sentence schedule must not crowd out another requested detail,
    // even if the search query or the note itself lacks that detail.
    const more = await check(
      "When and where does the walk start and how much does it cost?",
      `${stated} Entry is £8.`,
    );
    expect(more).toContain("all requested facts");
    expect(more).toContain("requested language or match the question");
    expect(more).toContain("exact times and places");
    expect(more).not.toContain("£8");
    const questions = "When and where does the walk start and who leads it?";
    expect(
      await check(
        questions,
        "Doors open at 8. The walk starts at 9. Jo leads it.",
      ),
    ).toContain("meeting point");
    const directions = await check(
      questions,
      "Doors open at 8. The walk starts by the gate. Jo leads it.",
    );
    expect(directions).toContain("a place without a time");
    expect(directions).toContain("every other requested fact");
    const dutchDirections = await check(
      "Hoe laat en waar is de fluitles en hoeveel kost de les?",
      "De winkel gaat om 10 uur open. De fluitles begint bij de piano. De les kost €28.",
    );
    expect(dutchDirections).toContain("De begintijd is niet vermeld");
    expect(dutchDirections).toContain("alle andere gevraagde feiten");
    expect(dutchDirections).not.toContain("piano");
    const laterTime = await check(
      "Hoe laat en waar begint de lasles en wat kost die?",
      "De werkplaats opent om 7 uur. De lasles begint bij de zijdeur. De begintijd is 11:20. De les kost €38.",
    );
    expect(laterTime).toContain("verschillende zinnen");
    expect(laterTime).not.toContain("11:20");
    const writtenTime = await check(
      "Waar en hoe laat begint de kleicursus, wat kost het en wat moet ik meenemen?",
      "Het buurthuis opent om 9 uur. De kleicursus begint om half elf bij het raam. Neem een schort mee. Deelname kost €17.",
    );
    expect(writtenTime).toContain("tijd in woorden");
    expect(writtenTime).not.toContain("half elf");
    for (const noteText of [
      "De les begint bij de balie om half tien.",
      "De les begint naast het raam. De les is om half tien.",
      "De les begint bij de balie. We beginnen bij opening.",
      "De les begint over een uur.",
    ]) {
      expect(
        await check(
          "Hoe laat en waar is de les en wat kost die?",
          `Het gebouw opent om 8 uur. ${noteText}`,
        ),
      ).not.toBe(dutchDirections);
    }
    expect(
      await check("Who leads the walk? When and where is it?", stated),
    ).toBe(more);
    expect(
      await check(
        "Waar en hoe laat begint de les en wat kost die?",
        "De les begint om half elf in zaal B.",
      ),
    ).toBe(more);
    expect(
      await check("What time and where does the walk start?", stated),
    ).toBe(concise);
    expect(
      await check("When and where is the walk and who leads it?", stated, []),
    ).toBe(regular);
    expect(
      await check(
        english,
        "Doors open at 8. The walk begins at 10 next to the pier.",
      ),
    ).toBe(concise);
    expect(
      await check(
        "Hoe laat en waar begint de les?",
        "De zaal gaat om 9 uur open. De les begint om tien uur in het café.",
      ),
    ).toBe(concise);
    expect(
      await check(
        english,
        "Doors open at 8. The walk begins at opening time by the gate.",
      ),
    ).toBe(concise);
    expect(
      await check(
        english,
        "Doors open at 8. The walk starts then by the gate.",
      ),
    ).toBe(concise);
    expect(await check("When and where do the doors open?", stated)).toBe(
      regular,
    );
    expect(
      await check(english, stated, [{ entity: { ...again, content: stated } }]),
    ).toBe(concise);
    expect(await check(english, stated, [{ entity: again }])).toBe(regular);
    expect(await check("When and where is the class?", stated)).toBe(regular);
    expect(await check(english, `${note} The office closes at 4 pm.`)).toBe(
      separate,
    );
    // “Starts” can introduce a place, a time, or a relative time. Do not
    // require both values or imply that the activity has no known time.
    const partial = await check(
      english,
      "Doors open at 8. The walk starts in the courtyard.",
    );
    expect(partial).toContain("a place without a time");
    expect(partial).toContain("a time without a place");
    expect(partial).not.toContain("courtyard");
    const relative = await check(
      english,
      "Doors open at 8. The walk starts an hour later by the gate.",
    );
    expect(relative).toContain("relative time");
    expect(relative).not.toBe(partial);
    expect(
      await check(
        english,
        "Doors open at 8. The walk starts when the doors open. Meet by the gate.",
      ),
    ).toBe(relative);
    expect(
      await check(
        "Wanneer en waar begint de les?",
        "De zaal opent om 8 uur. De les begint een halfuur later in de tuin.",
      ),
    ).toBe(relative);
    for (const text of [
      "Doors open at 8. The walk starts at 9.",
      "Doors open at 8. The walk starts at the east gate.",
      "Doors open at 8. The walk starts in an hour by the gate.",
      "Doors open at 8. The walk starts in the morning by the gate.",
    ])
      expect(await check(english, text)).toBe(partial);
    expect(
      await check(
        "Hoe laat en waar begint de les?",
        "De zaal opent om 8 uur. De les begint in de tuin.",
      ),
    ).toBe(partial);
    const mixed = await check(
      "When do the doors open and where is the walk?",
      stated,
    );
    expect(mixed).toContain("each question about its own subject");
    expect(
      await check(
        "Hoe laat gaat de zaal open en waar is de les?",
        "De zaal opent om 8 uur. De les begint om 9 uur in de tuin.",
      ),
    ).toBe(mixed);
    for (const text of [
      "Doors open at 8, walk at 9. Meet by the gate.",
      "Doors open at 8. Meet at the gate. The walk begins when the office closes at 4 pm.",
      "Doors open at 8. The walk starts at 9. The shop is by the gate.",
      "De zaal gaat om 9 uur open. De les begint om tien uur.",
      "The walk begins as the park opens at 8. Meet by the gate.",
      "Meet by the gate at 8 before the walk.",
    ])
      expect(await check(english, text)).toBe(regular);
  });

  it("checks the named note when two schedules score almost equally", async () => {
    const first = {
      id: "les",
      entityType: "note",
      content:
        "Het atelier opent om 8 uur. De dansles begint om tien uur bij de trap.",
    };
    const second = {
      id: "koor",
      entityType: "note",
      content:
        "Het buurthuis opent om 9 uur. Voor de repetitie verzamelen we bij de deur.",
    };
    const check = async (
      score: number,
      question: string,
      extra = false,
    ): Promise<string> => {
      const [, next] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        "trusted",
        [
          { entity: first, score: 0.62 },
          ...(extra
            ? [{ entity: { ...first, id: "other" }, score: 0.619 }]
            : []),
          { entity: second, score },
        ],
        question,
      );
      const tool = JSON.stringify(next?.prompt.at(-2));
      expect(tool.indexOf(first.content)).toBeGreaterThan(-1);
      expect(tool.indexOf(second.content)).toBeGreaterThan(
        tool.indexOf(first.content),
      );
      return String(next?.prompt.at(-1)?.content);
    };
    const question = "Hoe laat en waar begint de repetitie?";
    expect(await check(0.618, question)).toContain("De begintijd");
    expect(await check(0.52, question)).not.toContain("De begintijd");
    expect(await check(0.618, "Hoe laat en waar begint de dansles?")).toContain(
      "one sentence",
    );
    expect(
      await check(0.618, "Hoe laat en waar begint de repetitieweek?"),
    ).not.toContain("De begintijd");
    second.content =
      "De boerderij opent om 8 uur. De spinles begint naast het hek. De les kost €19.";
    const shorter = "Hoe laat en waar begint de spinles en wat kost die?";
    expect(await check(0.618, shorter)).toContain(
      "De begintijd is niet vermeld",
    );
    expect(await check(0.52, shorter)).not.toContain(
      "De begintijd is niet vermeld",
    );
    second.content =
      "De boerderij opent om 8 uur. We bespreken de spinles naast het hek.";
    expect(await check(0.618, shorter)).toBe(await check(0.52, shorter));
    second.content =
      "The shop opens at 7. The repair clinic starts at 8:20 by the red pump. The fee is £14.";
    const multipart =
      "When and where does the repair clinic start and what is the fee?";
    const named = await check(0.618, multipart);
    expect(named).toContain("SECOND search result");
    expect(named).toContain("Check the activity name against the question");
    expect(await check(0.618, multipart, true)).toBe(
      named.replace("SECOND", "THIRD"),
    );
    expect(named).not.toContain("red pump");
    expect(named).not.toContain("clinic");
    expect(await check(0.52, multipart)).toContain("Ignore unrelated notes");
  });

  it("keeps a passage out of instructions and replaces its check with the record reminder", async () => {
    for (const level of ["trusted", "admin"] as const) {
      const [first, next] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        level,
        undefined,
        "Find the article. The building opens at noon. When is registration?",
      );
      expect(first?.prompt.at(-2)?.role).toBe("user");
      const check = first?.prompt.at(-1);
      expect(check?.role).toBe("system");
      expect(check?.content).toContain("not stated");
      expect(check?.content).not.toContain("Find the article");
      expect(
        next?.prompt.filter((message) => message.content === check?.content),
      ).toHaveLength(0);
      expect(next?.prompt.at(-2)?.role).toBe("tool");
      const reminder = next?.prompt.at(-1);
      expect(reminder?.role).toBe("system");
      expect(reminder?.content).toContain("only the requested facts");
      expect(reminder?.content).not.toContain("Words from a record");
    }
    for (const hits of [[], [{ entity: {} }]]) {
      const [, empty] = await evidenceCall(
        "local:qwen3:8b",
        "web-chat",
        undefined,
        "admin",
        hits,
      );
      expect(empty?.prompt.at(-1)?.role).toBe("tool");
    }
    const [, hosted] = await evidenceCall(
      "openai:gpt-6-luna",
      "web-chat",
      undefined,
      "admin",
    );
    expect(hosted?.prompt.at(-1)?.role).toBe("tool");
  });

  it("does not add a peer reminder to ordinary searches or change hosted results", async () => {
    const [, personal] = await evidenceCall("local:qwen3:8b", "cli");
    const [, hosted] = await evidenceCall("openai:gpt-6-luna", "a2a");
    expect(personal?.prompt.at(-1)?.role).toBe("tool");
    expect(hosted?.prompt.at(-1)?.role).toBe("tool");
    expect(JSON.stringify(hosted?.prompt)).not.toContain("sourceUrl");
  });
});

describe("the answer model", () => {
  it("answers a tool result in place of the model that chose the tool", async () => {
    const decider = searchingModel();
    const answerer = new MockLanguageModelV3({
      modelId: "answer",
      doGenerate: async (): Promise<ModelResponse> => ({
        content: [{ type: "text", text: "Found it." }],
        finishReason: { unified: "stop", raw: "stop" },
        usage,
        warnings: [],
      }),
    });
    const agent = createBrainAgentFactory({
      model: decider,
      answerModel: answerer,
      modelId: "local:qwen3:30b-a3b",
      messageBus: createMockMessageBus(),
    })({
      identity: {
        name: "Brain",
        role: "Researcher",
        purpose: "Help",
        values: [],
      },
      tools: [search],
      getToolsForPermission: () => [search],
    });

    const result = await agent.generate({
      messages: [{ role: "user", content: "Find the white paper" }],
      options: {
        conversationId: "conv-1",
        interfaceType: "cli",
        userPermissionLevel: "admin",
        isAnchor: true,
      },
    });

    expect(decider.doGenerateCalls).toHaveLength(1);
    expect(answerer.doGenerateCalls).toHaveLength(1);
    expect(result.text).toBe("Found it.");
  });
});

describe("a tool the answer model calls", () => {
  it.each(["cli", "a2a"])(
    "hands the next step back to the model that chooses tools on %s",
    async (interfaceType) => {
      const decider = searchingModel();
      const answerer = new MockLanguageModelV3({
        modelId: "answer",
        doGenerate: async (): Promise<ModelResponse> => ({
          content: [
            {
              type: "tool-call",
              toolCallId: "call-2",
              toolName: "system_search",
              input: JSON.stringify({ value: "white paper" }),
            },
          ],
          finishReason: { unified: "tool-calls", raw: "tool_calls" },
          usage,
          warnings: [],
        }),
      });
      const agent = createBrainAgentFactory({
        model: decider,
        answerModel: answerer,
        modelId: "local:qwen3:30b-a3b",
        messageBus: createMockMessageBus(),
      })({
        identity: {
          name: "Brain",
          role: "Researcher",
          purpose: "Help",
          values: [],
        },
        tools: [search],
        getToolsForPermission: () => [search],
      });

      const result = await agent.generate({
        messages: [{ role: "user", content: "Find the white paper" }],
        options: {
          conversationId: "conv-1",
          interfaceType,
          userPermissionLevel: "admin",
          isAnchor: true,
        },
      });

      // The model searches, the answer model searches again, and the model,
      // given that result, answers.
      expect(decider.doGenerateCalls).toHaveLength(2);
      expect(answerer.doGenerateCalls).toHaveLength(1);
      for (const call of [
        answerer.doGenerateCalls[0],
        decider.doGenerateCalls[1],
      ]) {
        // Step overrides carry forward, but the reminder must not accumulate.
        const reminders = call?.prompt.filter(
          (m) => m.role === "system" && m.content.includes("sourceUrl"),
        );
        expect(reminders).toHaveLength(interfaceType === "a2a" ? 1 : 0);
      }
      expect(result.text).toBe("Found it.");
    },
  );
});
