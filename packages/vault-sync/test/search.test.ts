import { afterEach, describe, expect, it } from "bun:test";
import type { HttpResponse } from "../src";
import { connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

/**
 * A sync client searches the brain: by meaning where it keeps an index, by
 * words where it does not (the test brain keeps none). Each entry found
 * comes as its file, marked when this vault holds it.
 */
describe("searching the brain", () => {
  it("finds entries by their words, and says which the vault holds", async () => {
    synced = await fresh();
    await synced.brain.write(
      "note",
      "tea",
      "# Tea\n\nSteep green tea for three minutes.\n",
    );
    await synced.brain.write(
      "note",
      "coffee",
      "# Coffee\n\nGrind the beans.\n",
    );
    await connect(synced);

    const answer = await synced.engine.search("green tea", 5);

    expect(answer.status).toBe("ok");
    if (answer.status !== "ok") return;
    const tea = answer.entries.find((entry) => entry.path === "tea.md");
    expect(tea).toMatchObject({ entityType: "note", inVault: true });
    expect(answer.entries.map((entry) => entry.path)).not.toContain(
      "coffee.md",
    );
  });

  it("says when the brain is from before it could be searched", async () => {
    synced = await fresh();
    await connect(synced);
    const reachable = synced.brain.fetch;
    synced.brain.fetch = async (request): Promise<HttpResponse> =>
      request.url.includes("/.brain/search")
        ? { status: 404, headers: {}, body: new Uint8Array() }
        : reachable(request);

    expect(await synced.engine.search("tea", 5)).toEqual({
      status: "old-brain",
    });
  });
});

describe("searching across brains", () => {
  it("asks the brain to search the brains it is connected with too, and hears each one's entries by address", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    await connect(synced);
    const reachable = synced.brain.fetch;
    const asked: string[] = [];
    synced.brain.fetch = async (request): Promise<HttpResponse> => {
      if (!request.url.includes("/.brain/search")) return reachable(request);
      asked.push(request.url);
      return {
        status: 200,
        headers: { "content-type": "application/json" },
        body: new TextEncoder().encode(
          JSON.stringify({
            results: [
              {
                path: "tea.md",
                title: "Tea",
                entityType: "note",
                score: 0.9,
                excerpt: "Steep",
              },
            ],
            others: [
              {
                brain: "yeehaa.io",
                results: [
                  {
                    address: "@yeehaa.io/post/tea",
                    title: "Tea Ceremonies",
                    url: "https://yeehaa.io/essays/tea",
                    score: 0.8,
                  },
                ],
              },
            ],
            notAnswering: ["slow.example"],
            busy: ["busy.example"],
          }),
        ),
      };
    };

    const answer = await synced.engine.search("green tea", 5, {
      brains: "all",
    });

    expect(new URL(asked[0] ?? "").searchParams.get("brains")).toBe("all");
    expect(answer).toEqual({
      status: "ok",
      entries: [
        {
          path: "tea.md",
          title: "Tea",
          entityType: "note",
          score: 0.9,
          excerpt: "Steep",
          inVault: true,
        },
      ],
      others: [
        {
          brain: "yeehaa.io",
          results: [
            {
              address: "@yeehaa.io/post/tea",
              title: "Tea Ceremonies",
              url: "https://yeehaa.io/essays/tea",
              score: 0.8,
            },
          ],
        },
      ],
      notAnswering: ["slow.example"],
      busy: ["busy.example"],
    });
  });

  it("asks only this brain when no other brain is named", async () => {
    synced = await fresh();
    await connect(synced);
    const reachable = synced.brain.fetch;
    const asked: string[] = [];
    synced.brain.fetch = async (request): Promise<HttpResponse> => {
      if (request.url.includes("/.brain/search")) asked.push(request.url);
      return reachable(request);
    };

    const answer = await synced.engine.search("tea", 5);

    expect(new URL(asked[0] ?? "").searchParams.has("brains")).toBe(false);
    expect(answer).not.toHaveProperty("others");
  });
});

/** The drive's answer to a related ask, as JSON. */
function relatedReply(body: unknown): HttpResponse {
  return {
    status: 200,
    headers: { "content-type": "application/json" },
    body: new TextEncoder().encode(JSON.stringify(body)),
  };
}

const OTHERS = [
  {
    brain: "yeehaa.io",
    results: [
      {
        address: "@yeehaa.io/post/tea",
        title: "Tea Ceremonies",
        url: "https://yeehaa.io/essays/tea",
        score: 0.8,
      },
    ],
  },
];

describe("what other brains hold near a note", () => {
  it("asks the brain to ask the brains it is connected with, and hears each one's entries by address", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    await connect(synced);
    const reachable = synced.brain.fetch;
    const asked: string[] = [];
    synced.brain.fetch = async (request): Promise<HttpResponse> => {
      if (!request.url.includes("/.brain/related")) return reachable(request);
      asked.push(request.url);
      return relatedReply({
        related: [],
        indexed: true,
        others: OTHERS,
        notAnswering: ["slow.example"],
        busy: ["busy.example"],
      });
    };

    const answer = await synced.engine.related("tea.md", 5, { brains: "all" });

    expect(new URL(asked[0] ?? "").searchParams.get("brains")).toBe("all");
    expect(answer).toEqual({
      status: "ok",
      entries: [],
      others: OTHERS,
      notAnswering: ["slow.example"],
      busy: ["busy.example"],
    });
  });

  it("hears the other brains on a brain that keeps no index of meaning", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    await connect(synced);
    const reachable = synced.brain.fetch;
    synced.brain.fetch = async (request): Promise<HttpResponse> =>
      request.url.includes("/.brain/related")
        ? relatedReply({
            related: [],
            indexed: false,
            others: OTHERS,
            notAnswering: [],
            busy: [],
          })
        : reachable(request);

    expect(await synced.engine.related("tea.md", 5, { brains: "all" })).toEqual(
      { status: "no-index", others: OTHERS, notAnswering: [], busy: [] },
    );
  });

  it("asks only this brain when no other brain is named", async () => {
    synced = await fresh();
    await synced.brain.write("note", "tea", "# Tea\n\nSteep green tea.\n");
    await connect(synced);
    const reachable = synced.brain.fetch;
    const asked: string[] = [];
    synced.brain.fetch = async (request): Promise<HttpResponse> => {
      if (request.url.includes("/.brain/related")) asked.push(request.url);
      return reachable(request);
    };

    const answer = await synced.engine.related("tea.md", 5);

    expect(asked).toHaveLength(1);
    expect(new URL(asked[0] ?? "").searchParams.has("brains")).toBe(false);
    expect(answer).not.toHaveProperty("others");
  });
});
