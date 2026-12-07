import { afterEach, describe, expect, it } from "bun:test";
import type { HttpRequest, HttpResponse } from "../src";
import { connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

async function withTea(): Promise<Synced> {
  const made = await fresh();
  await made.brain.write("note", "tea", "# Tea\n\nSteep it.\n");
  await connect(made);
  return made;
}

const answer = (status: number, body: unknown = ""): HttpResponse => ({
  status,
  headers: {},
  body: new TextEncoder().encode(
    typeof body === "string" ? body : JSON.stringify(body),
  ),
});

/** Answer the brain's ask calls with this, and everything else as it is. */
function answering(made: Synced, reply: () => HttpResponse): HttpRequest[] {
  const asked: HttpRequest[] = [];
  const reachable = made.brain.fetch;
  made.brain.fetch = async (request): Promise<HttpResponse> => {
    if (!request.url.includes("/.brain/ask")) return reachable(request);
    asked.push(request);
    return reply();
  };
  return asked;
}

const sent = (request: HttpRequest | undefined): unknown =>
  JSON.parse(new TextDecoder().decode(request?.body));

const turn = {
  conversation: "ask-1",
  text: "You steep it.",
  sources: [{ title: "Tea", path: "tea.md", excerpt: "Steep it." }],
  confirmations: [{ id: "a1", summary: "Create a link?" }],
};

/**
 * A question to the brain from the notes app, and a yes or no to a change
 * the brain waits to make: asked over the drive, as the person.
 */
describe("asking the brain", () => {
  it("sends the question, the conversation and the open file, and reads the answer", async () => {
    synced = await withTea();
    const asked = answering(synced, () => answer(200, turn));

    const result = await synced.engine.ask({
      question: "What about tea?",
      conversation: "ask-1",
      path: "tea.md",
    });

    expect(result).toEqual({ status: "ok", turn });
    expect(asked.map((request) => request.method)).toEqual(["POST"]);
    expect(asked[0]?.url.endsWith("/dav/.brain/ask")).toBe(true);
    expect(sent(asked[0])).toEqual({
      question: "What about tea?",
      conversation: "ask-1",
      path: "tea.md",
    });
  });

  it("reads another brain's source by its address, and leaves out one that is none", async () => {
    synced = await withTea();
    answering(synced, () =>
      answer(200, {
        ...turn,
        sources: [
          {
            title: "Tea Ceremonies",
            url: "https://yeehaa.io/essays/tea",
            address: "@yeehaa.io/post/tea",
          },
          { title: "Odd", address: "post/odd" },
        ],
      }),
    );

    const result = await synced.engine.ask({ question: "Who else?" });

    expect(result).toEqual({
      status: "ok",
      turn: {
        ...turn,
        sources: [
          {
            title: "Tea Ceremonies",
            url: "https://yeehaa.io/essays/tea",
            address: "@yeehaa.io/post/tea",
          },
          // Not an address of another brain's entry: named, not opened.
          { title: "Odd" },
        ],
      },
    });
  });

  it("names no file for one the brain does not hold", async () => {
    synced = await withTea();
    synced.vault.setText("Projects/idea.md", "# Idea\n");
    const asked = answering(synced, () => answer(200, turn));

    await synced.engine.ask({ question: "Hm?", path: "Projects/idea.md" });

    expect(sent(asked[0])).toEqual({ question: "Hm?" });
  });

  it("passes on the brain's reason when it refuses", async () => {
    synced = await withTea();
    answering(synced, () =>
      answer(409, "There is no such conversation of yours."),
    );

    expect(await synced.engine.ask({ question: "Hm?" })).toEqual({
      status: "refused",
      reason: "There is no such conversation of yours.",
    });
  });

  it("says so when the brain is from before it could be asked", async () => {
    synced = await withTea();
    answering(synced, () => answer(405));

    expect(await synced.engine.ask({ question: "Hm?" })).toEqual({
      status: "old-brain",
    });
  });

  it("says so when nothing on this brain answers questions", async () => {
    synced = await withTea();

    // This brain runs no interface that holds the agent.
    expect(await synced.engine.ask({ question: "Hm?" })).toEqual({
      status: "unavailable",
    });
  });

  it("says so when the brain cannot be reached", async () => {
    synced = await withTea();
    synced.brain.online = false;

    expect(await synced.engine.ask({ question: "Hm?" })).toEqual({
      status: "offline",
    });
  });

  it("takes an answer that is not one as no answer", async () => {
    synced = await withTea();
    answering(synced, () => answer(200, { something: "else" }));

    expect(await synced.engine.ask({ question: "Hm?" })).toEqual({
      status: "unavailable",
    });
  });
});

describe("a yes or no to a change the brain waits to make", () => {
  it("is sent for the conversation and the change, and answered as a turn", async () => {
    synced = await withTea();
    const asked = answering(synced, () =>
      answer(200, { ...turn, text: "Created.", confirmations: [] }),
    );

    const result = await synced.engine.answerAsk({
      conversation: "ask-1",
      approval: "a1",
      confirmed: true,
    });

    expect(result).toMatchObject({
      status: "ok",
      turn: { text: "Created.", confirmations: [] },
    });
    expect(asked[0]?.url.endsWith("/dav/.brain/ask/confirm")).toBe(true);
    expect(sent(asked[0])).toEqual({
      conversation: "ask-1",
      approval: "a1",
      confirmed: true,
    });
  });
});
