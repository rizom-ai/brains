import { expect, it, spyOn } from "bun:test";
import { TextSimilarity } from "../src/text-similarity";
import { createMockEmbeddingService } from "../src/test/mock-embedding-service";

it("compares only supplied projections, memoizing vectors by visible content, not by record", async () => {
  const provider = createMockEmbeddingService();
  const query = spyOn(provider, "embedQuery").mockResolvedValue({
    embedding: new Float32Array([1, 0]),
    usage: { tokens: 1 },
  });
  const documents = spyOn(provider, "embedDocuments").mockImplementation(
    async (inputs) => ({
      embeddings: inputs.map(
        ({ content }) =>
          new Float32Array(content === "Forecast" ? [1, 0] : [0, 1]),
      ),
      usage: { tokens: 1 },
    }),
  );
  const compare = new TextSimilarity(provider);
  const report = { title: "Q1", content: "Forecast" };
  const other = { content: "Shipping" };
  expect(await compare.scores("projection", [])).toEqual([]);
  expect(query).not.toHaveBeenCalled();
  expect(await compare.scores("projection", [report, other])).toEqual([1, 0]);
  expect(await compare.scores("prediction", [other])).toEqual([0]);
  expect(documents).toHaveBeenCalledTimes(1);
  expect(
    await compare.scores("prediction", [
      { ...report, title: "Q2" },
      { ...report, content: "Shipping" },
    ]),
  ).toEqual([1, 0]);
  expect(documents).toHaveBeenCalledTimes(2);
  expect(query).toHaveBeenCalledTimes(3);
});

it.each(["query", "first batch"])(
  "stops sending documents when access ends during the %s",
  async (phase) => {
    const provider = createMockEmbeddingService();
    let live = true;
    const vector = new Float32Array([1, 0]);
    spyOn(provider, "embedQuery").mockImplementation(async () => {
      if (phase === "query") live = false;
      return { embedding: vector, usage: { tokens: 1 } };
    });
    const embed = spyOn(provider, "embedDocuments").mockImplementation(
      async (inputs) => {
        live = false;
        return { embeddings: inputs.map(() => vector), usage: { tokens: 1 } };
      },
    );
    const documents = Array.from({ length: 9 }, (_, i) => ({
      content: `Record ${i}`,
    }));
    const scores = await new TextSimilarity(provider).scores(
      "forecast",
      documents,
      undefined,
      async () => live,
    );
    expect(scores).toEqual([]);
    expect(embed).toHaveBeenCalledTimes(phase === "query" ? 0 : 1);
    expect(embed.mock.calls.flatMap(([batch]) => batch)).not.toContainEqual(
      documents[8],
    );
  },
);

it("stops an abandoned search before sending the documents", async () => {
  const provider = createMockEmbeddingService();
  const stop = new AbortController();
  spyOn(provider, "embedQuery").mockImplementation(async () => {
    stop.abort();
    return { embedding: new Float32Array([1]), usage: { tokens: 1 } };
  });
  const documents = spyOn(provider, "embedDocuments");
  const result = await new TextSimilarity(provider)
    .scores("query", [{ content: "text" }], stop.signal)
    .catch((error: unknown) => error);
  expect(result).toBe(stop.signal.reason);
  expect(documents).not.toHaveBeenCalled();
});

it("keeps one score per document, in order, across batches of cached and new vectors", async () => {
  const provider = createMockEmbeddingService();
  spyOn(provider, "embedQuery").mockResolvedValue({
    embedding: new Float32Array([1, 0]),
    usage: { tokens: 1 },
  });
  const embed = spyOn(provider, "embedDocuments").mockImplementation(
    async (inputs) => ({
      embeddings: inputs.map(
        ({ content }) =>
          new Float32Array(content.startsWith("near") ? [1, 0] : [0, 1]),
      ),
      usage: { tokens: 1 },
    }),
  );
  const compare = new TextSimilarity(provider);
  expect(
    await compare.scores("q", [{ content: "near 1" }, { content: "far 3" }]),
  ).toEqual([1, 0]);
  const documents = Array.from({ length: 11 }, (_, i) => ({
    content: i % 3 === 0 ? `far ${i}` : `near ${i}`,
  }));
  expect(await compare.scores("q", documents)).toEqual(
    documents.map(({ content }) => (content.startsWith("near") ? 1 : 0)),
  );
  // "near 1" and "far 3" were cached: only the other nine were sent, in two batches.
  expect(embed.mock.calls.slice(1).map(([batch]) => batch.length)).toEqual([
    6, 3,
  ]);
});
