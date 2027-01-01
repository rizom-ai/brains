import { describe, test, expect, afterEach } from "bun:test";
import { OnlineEmbeddingProvider } from "../src/online-embedding-provider";
import { EmbeddingUsageMeter } from "../src/embedding-usage-meter";
import {
  DEFAULT_EMBEDDING_MODEL,
  resolveEmbeddingProfile,
} from "../src/embedding-profiles";
import {
  guestTurnSettlement,
  openAiGuestPricing,
  withEmbeddingUsage,
} from "../src/openai-guest-pricing";
import { createSilentLogger, caughtError } from "@brains/test-utils";
import { z } from "@brains/utils/zod";

/** The part of an OpenAI embeddings request the fake answers from. */
const requestSchema = z.object({
  input: z.array(z.string()),
  model: z.string().optional(),
  dimensions: z.number().optional(),
});

describe("OnlineEmbeddingProvider", () => {
  afterEach(() => {});

  describe("construction", () => {
    test("requires its provider's key", () => {
      expect(() =>
        OnlineEmbeddingProvider.createFresh({
          providerKeys: { anthropic: "sk-ant-test" },
          logger: createSilentLogger(),
        }),
      ).toThrow("openai:text-embedding-3-small needs OPENAI_API_KEY");
    });

    test("creates provider with valid config", () => {
      // Counterpart to the missing-key case above: a valid key is accepted.
      expect(() =>
        OnlineEmbeddingProvider.createFresh({
          providerKeys: { openai: "test-key" },
          logger: createSilentLogger(),
        }),
      ).not.toThrow();
    });

    test("defaults to text-embedding-3-small at 1536 dimensions", () => {
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        logger: createSilentLogger(),
      });
      expect(provider.identity).toEqual({
        model: "openai:text-embedding-3-small",
        dimensions: 1536,
        promptRevision: 0,
      });
    });

    test("takes its identity from the configured profile", () => {
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: resolveEmbeddingProfile("openai:text-embedding-3-large"),
        logger: createSilentLogger(),
      });
      expect(provider.identity).toEqual({
        model: "openai:text-embedding-3-large",
        dimensions: 3072,
        promptRevision: 0,
      });
    });
  });

  describe("embedDocuments edge cases", () => {
    test("returns empty result for empty input", async () => {
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        logger: createSilentLogger(),
      });
      const result = await provider.embedDocuments([]);
      expect(result.embeddings).toEqual([]);
      expect(result.usage.tokens).toBe(0);
    });

    test("preserves cancellation before a provider request", async () => {
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        logger: createSilentLogger(),
      });
      const controller = new AbortController();
      const reason = new Error("embedding cancelled");
      controller.abort(reason);

      await expect(
        provider.embedDocuments([{ content: "text" }], controller.signal),
      ).rejects.toBe(reason);
    });
  });

  describe("usage reporting", () => {
    // OpenAI's embeddings response, as the provider receives it.
    const respond = async (
      _input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const body = requestSchema.parse(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          object: "list",
          data: body.input.map((_, index) => ({
            object: "embedding",
            index,
            embedding: [0.1, 0.2],
          })),
          model: "text-embedding-3-small",
          usage: {
            prompt_tokens: 7 * body.input.length,
            total_tokens: 7 * body.input.length,
          },
        }),
        { headers: { "content-type": "application/json" } },
      );
    };
    const openAi: typeof fetch = Object.assign(respond, {
      preconnect: globalThis.fetch.preconnect,
    });

    test("reports each call's tokens to the meter of the work that made it", async () => {
      const usage = EmbeddingUsageMeter.createFresh();
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        logger: createSilentLogger(),
        usage,
        fetch: openAi,
      });
      const { usage: measured } = await usage.measure(async () => {
        await provider.embedQuery("a query");
        await provider.embedDocuments([{ content: "one" }, { content: "two" }]);
      });
      expect(measured).toEqual([
        { model: "openai:text-embedding-3-small", tokens: 7 },
        { model: "openai:text-embedding-3-small", tokens: 14 },
      ]);
    });

    test("records usage under the configured model", async () => {
      const usage = EmbeddingUsageMeter.createFresh();
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: resolveEmbeddingProfile("openai:text-embedding-3-large"),
        logger: createSilentLogger(),
        usage,
        fetch: openAi,
      });
      const { usage: measured } = await usage.measure(() =>
        provider.embedQuery("a query"),
      );
      expect(measured).toEqual([
        { model: "openai:text-embedding-3-large", tokens: 7 },
      ]);
    });

    test("requests the profile's model at the profile's dimensions", async () => {
      const bodies: Array<z.output<typeof requestSchema>> = [];
      const capture = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        bodies.push(requestSchema.parse(JSON.parse(String(init?.body))));
        return respond(input, init);
      };
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: resolveEmbeddingProfile("openai:text-embedding-3-large"),
        logger: createSilentLogger(),
        fetch: Object.assign(capture, {
          preconnect: globalThis.fetch.preconnect,
        }),
      });
      await provider.embedQuery("a query");
      expect(bodies).toEqual([
        {
          input: ["a query"],
          model: "text-embedding-3-large",
          dimensions: 3072,
        },
      ]);
    });
  });

  describe("input over the model's limit", () => {
    // OpenAI's limits, with one token per UTF-8 byte: the most a byte-level
    // tokenizer can produce, so passing here passes against the real API.
    const MAX_INPUT_TOKENS = 8_191;
    const MAX_REQUEST_TOKENS = 300_000;
    const MAX_REQUEST_INPUTS = 2_048;
    const bytes = (text: string): number => Buffer.byteLength(text, "utf8");
    // A distinct direction per input, so a combination is checkable.
    const vectorOf = (text: string): number[] => [(bytes(text) % 7) + 1, 1];

    function fakeOpenAi(): { fetch: typeof fetch; requests: string[][] } {
      const requests: string[][] = [];
      const respond = async (
        _input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        const { input } = requestSchema.parse(JSON.parse(String(init?.body)));
        requests.push(input);
        const tooLong = input.findIndex(
          (text) => bytes(text) > MAX_INPUT_TOKENS,
        );
        const total = input.reduce((sum, text) => sum + bytes(text), 0);
        if (
          tooLong >= 0 ||
          total > MAX_REQUEST_TOKENS ||
          input.length > MAX_REQUEST_INPUTS
        ) {
          return new Response(
            JSON.stringify({
              error: {
                message: `Invalid 'input[${Math.max(tooLong, 0)}]': maximum input length is 8192 tokens.`,
                type: "invalid_request_error",
                param: null,
                code: null,
              },
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            object: "list",
            data: input.map((text, index) => ({
              object: "embedding",
              index,
              embedding: vectorOf(text),
            })),
            model: "text-embedding-3-small",
            usage: { prompt_tokens: total, total_tokens: total },
          }),
          { headers: { "content-type": "application/json" } },
        );
      };
      return {
        fetch: Object.assign(respond, {
          preconnect: globalThis.fetch.preconnect,
        }),
        requests,
      };
    }

    const twoDimensions = {
      ...resolveEmbeddingProfile(DEFAULT_EMBEDDING_MODEL),
      dimensions: 2,
    };

    function providerFor(api: {
      fetch: typeof fetch;
    }): OnlineEmbeddingProvider {
      return OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: twoDimensions,
        logger: createSilentLogger(),
        fetch: api.fetch,
      });
    }

    const paragraph = (index: number): string =>
      `Paragraph ${index} ${"about a long note on new institutions ".repeat(40)}`.trim();
    const longNote = Array.from({ length: 40 }, (_, index) =>
      paragraph(index),
    ).join("\n\n");

    const normalize = (vector: number[]): number[] => {
      const norm = Math.hypot(...vector);
      return vector.map((value) => value / norm);
    };
    const withoutWhitespace = (text: string): string =>
      text.replace(/\s+/gu, "");

    test("sends input within the limit unchanged, in one request", async () => {
      const api = fakeOpenAi();
      await providerFor(api).embedQuery("a short query");
      expect(api.requests).toEqual([["a short query"]]);
    });

    test("embeds a note longer than the limit from every part of it", async () => {
      expect(bytes(longNote)).toBeGreaterThan(4 * MAX_INPUT_TOKENS);
      const api = fakeOpenAi();

      const { embedding } = await providerFor(api).embedQuery(longNote);

      const chunks = api.requests.flat();
      expect(chunks.length).toBeGreaterThan(1);
      for (const chunk of chunks) {
        expect(bytes(chunk)).toBeLessThanOrEqual(MAX_INPUT_TOKENS);
      }
      // Nothing is dropped: the chunks hold the whole note, in order.
      expect(withoutWhitespace(chunks.join(""))).toBe(
        withoutWhitespace(longNote),
      );
      const expected = normalize(
        chunks.reduce(
          (sum, chunk) => {
            const vector = vectorOf(chunk);
            return [
              (sum[0] ?? 0) + bytes(chunk) * (vector[0] ?? 0),
              (sum[1] ?? 0) + bytes(chunk) * (vector[1] ?? 0),
            ];
          },
          [0, 0],
        ),
      );
      expect(embedding.length).toBe(2);
      expect(embedding[0]).toBeCloseTo(expected[0] ?? 0, 5);
      expect(embedding[1]).toBeCloseTo(expected[1] ?? 0, 5);
    });

    test("splits at paragraph boundaries when the paragraphs fit", async () => {
      const api = fakeOpenAi();
      await providerFor(api).embedQuery(longNote);

      for (const chunk of api.requests.flat()) {
        expect(chunk).toMatch(/^Paragraph \d+ /u);
        expect(chunk).toMatch(/institutions$/u);
      }
    });

    test("splits one oversized run of text without breaking a character", async () => {
      const run = "é🌍".repeat(5_000);
      const api = fakeOpenAi();

      await providerFor(api).embedQuery(run);

      const chunks = api.requests.flat();
      for (const chunk of chunks) {
        expect(bytes(chunk)).toBeLessThanOrEqual(MAX_INPUT_TOKENS);
        expect(chunk).not.toContain("\uFFFD");
        expect(Buffer.from(chunk, "utf8").toString("utf8")).toBe(chunk);
      }
      expect(chunks.join("")).toBe(run);
    });

    test("keeps every request within the per-request limits", async () => {
      const huge = Array.from({ length: 900 }, (_, index) =>
        paragraph(index),
      ).join("\n\n");
      expect(bytes(huge)).toBeGreaterThan(MAX_REQUEST_TOKENS);
      const api = fakeOpenAi();

      const { usage } = await providerFor(api).embedQuery(huge);

      expect(api.requests.length).toBeGreaterThan(1);
      const sent = api.requests.flat();
      expect(usage.tokens).toBe(
        sent.reduce((sum, chunk) => sum + bytes(chunk), 0),
      );
    });

    test("returns one embedding per text, in order, those within the limit as given", async () => {
      const api = fakeOpenAi();

      const { embeddings } = await providerFor(api).embedDocuments([
        { content: "first" },
        { content: longNote },
        { content: "third" },
      ]);

      expect(embeddings).toHaveLength(3);
      expect(Array.from(embeddings[0] ?? [])).toEqual(vectorOf("first"));
      expect(Array.from(embeddings[2] ?? [])).toEqual(vectorOf("third"));
    });

    test("charges only the completed requests when the provider refuses a later one", async () => {
      const usage = EmbeddingUsageMeter.createFresh();
      const api = fakeOpenAi();
      let calls = 0;
      const respond = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        calls++;
        return calls === 1
          ? api.fetch(input, init)
          : new Response(
              JSON.stringify({
                error: { message: "Refused", type: "invalid_request_error" },
              }),
              { status: 400, headers: { "content-type": "application/json" } },
            );
      };
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: twoDimensions,
        logger: createSilentLogger(),
        usage,
        fetch: Object.assign(respond, {
          preconnect: globalThis.fetch.preconnect,
        }),
      });
      const huge = Array.from({ length: 900 }, (_, index) =>
        paragraph(index),
      ).join("\n\n");
      const measured = await usage.measure(async () => {
        expect(
          await provider.embedQuery(huge).catch(caughtError),
        ).toBeInstanceOf(Error);
      });
      expect(calls).toBe(2);
      const completed = bytes(api.requests.flat().join(""));
      expect(completed).toBeGreaterThan(0);
      expect(measured.usage).toEqual([
        { model: "openai:text-embedding-3-small", tokens: completed },
        { model: "openai:text-embedding-3-small", tokens: 0 },
      ]);
      const settled = withEmbeddingUsage(
        guestTurnSettlement([], openAiGuestPricing("gpt-5.6-luna")),
        measured.usage,
      );
      expect(settled.usage.embeddingTokens).toBe(completed);
      expect(settled.cost).toMatchObject({ state: "known" });
    });

    test("does not know what a request that broke off cost", async () => {
      const usage = EmbeddingUsageMeter.createFresh();
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        logger: createSilentLogger(),
        usage,
        fetch: Object.assign(
          async (): Promise<Response> => {
            throw new TypeError("fetch failed");
          },
          { preconnect: globalThis.fetch.preconnect },
        ),
      });
      const measured = await usage.measure(async () => {
        await provider.embedQuery("a query").catch(caughtError);
      });
      expect(measured.usage).toEqual([
        { model: "openai:text-embedding-3-small", tokens: 0, incomplete: true },
      ]);
    });

    test("reports a chunked call's tokens once, as the sum of its requests", async () => {
      const usage = EmbeddingUsageMeter.createFresh();
      const api = fakeOpenAi();
      const provider = OnlineEmbeddingProvider.createFresh({
        providerKeys: { openai: "test-key" },
        profile: twoDimensions,
        logger: createSilentLogger(),
        usage,
        fetch: api.fetch,
      });

      const { usage: measured } = await usage.measure(() =>
        provider.embedQuery(longNote),
      );

      expect(measured).toEqual([
        {
          model: "openai:text-embedding-3-small",
          tokens: bytes(api.requests.flat().join("")),
        },
      ]);
    });
  });
});

describe("embedding through the local runtime", () => {
  const gemma = resolveEmbeddingProfile("local:embeddinggemma-2:270m");
  const runtimeUrl = "http://models:11434";
  const bytes = (text: string): number => Buffer.byteLength(text, "utf8");

  function fakeRuntime(): {
    fetch: typeof fetch;
    requests: Array<{
      url: string;
      model: string | undefined;
      input: string[];
    }>;
  } {
    const requests: Array<{
      url: string;
      model: string | undefined;
      input: string[];
    }> = [];
    const respond = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const body = requestSchema.parse(JSON.parse(String(init?.body)));
      requests.push({
        url: String(input),
        model: body.model,
        input: body.input,
      });
      const tokens = body.input.reduce((sum, text) => sum + bytes(text), 0);
      return new Response(
        JSON.stringify({
          object: "list",
          data: body.input.map((_, index) => ({
            object: "embedding",
            index,
            embedding: [0.6, 0.8],
          })),
          model: body.model,
          usage: { prompt_tokens: tokens, total_tokens: tokens },
        }),
        { headers: { "content-type": "application/json" } },
      );
    };
    return {
      fetch: Object.assign(respond, {
        preconnect: globalThis.fetch.preconnect,
      }),
      requests,
    };
  }

  function localProvider(runtime: {
    fetch: typeof fetch;
  }): OnlineEmbeddingProvider {
    return OnlineEmbeddingProvider.createFresh({
      profile: gemma,
      runtimeUrl,
      logger: createSilentLogger(),
      fetch: runtime.fetch,
    });
  }

  test("asks the runtime's OpenAI-compatible endpoint for the model, without an API key", async () => {
    const runtime = fakeRuntime();
    await localProvider(runtime).embedQuery("green software");
    expect(runtime.requests).toEqual([
      {
        url: "http://models:11434/v1/embeddings",
        model: "embeddinggemma-2:270m",
        input: ["task: search result | query: green software"],
      },
    ]);
  });

  test("frames each document with its title, or none", async () => {
    const runtime = fakeRuntime();
    await localProvider(runtime).embedDocuments([
      { title: "Principles", content: "Body" },
      { content: "Other" },
    ]);
    expect(runtime.requests.map((request) => request.input)).toEqual([
      ["title: Principles | text: Body", "title: none | text: Other"],
    ]);
  });

  test("keeps every framed chunk of a long document within the input limit", async () => {
    const runtime = fakeRuntime();
    const content = Array.from(
      { length: 30 },
      (_, index) =>
        `Paragraph ${index} ${"on runtimes and models ".repeat(12)}`,
    ).join("\n\n");
    expect(bytes(content)).toBeGreaterThan(4 * gemma.maxInputTokens);

    const { embeddings } = await localProvider(runtime).embedDocuments([
      { title: "Principles", content },
    ]);

    const inputs = runtime.requests.flatMap((request) => request.input);
    expect(inputs.length).toBeGreaterThan(4);
    expect(embeddings).toHaveLength(1);
    const prefix = "title: Principles | text: ";
    for (const input of inputs) {
      expect(bytes(input)).toBeLessThanOrEqual(gemma.maxInputTokens);
      expect(input.startsWith(prefix)).toBe(true);
    }
    expect(inputs.map((input) => input.slice(prefix.length)).join("\n\n")).toBe(
      content,
    );
  });

  test("needs the runtime's URL", () => {
    expect(() =>
      OnlineEmbeddingProvider.createFresh({
        profile: gemma,
        logger: createSilentLogger(),
      }),
    ).toThrow("modelRuntime.url");
  });
});
