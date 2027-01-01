import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { PAID_CALL_COST_MICRO_USD } from "../src/paid-calls";
import { fakeBudget, type FakeBudget } from "./paid";
import type { AnswerScreen, AnswerSource } from "../src/answer";
import { talkNamed } from "../src/intake-reads";
import { brain } from "./brain";
import {
  ANSWERS_PER_SHOWING,
  PaperstageAnswers,
  type AnswerDeps,
} from "../src";

const origin = "https://brain.test";
const PAPERSTAGE = `# Owned

## The problem

Agents half work.
`;

interface Recorded {
  scopes: string[];
  prompts: string[];
}

function deps(
  options: {
    signedIn?: "admin" | "trusted" | "public" | null;
    visibility?: string;
    status?: string;
    body?: string;
    state?: ReturnType<typeof createMemoryRuntimeStateNamespace>;
    paid?: FakeBudget;
  } = {},
): { deps: AnswerDeps; recorded: Recorded; clock: { now: number } } {
  const recorded: Recorded = { scopes: [], prompts: [] };
  const clock = { now: Date.parse("2026-12-05T10:00:00Z") };
  const signedIn =
    options.signedIn === undefined ? "trusted" : options.signedIn;
  return {
    recorded,
    clock,
    deps: {
      presenter: async () =>
        signedIn ? { userId: "usr_1", permissionLevel: signedIn } : undefined,
      paperstage: async (id) =>
        id === "owned"
          ? {
              content: PAPERSTAGE,
              visibility: options.visibility ?? "public",
              status: options.status ?? "published",
            }
          : undefined,
      search: async (_query, scope): Promise<AnswerSource[]> => {
        recorded.scopes.push(scope);
        return [
          {
            entityType: "post",
            id: "context",
            title: "On context",
            excerpt: "Nobody wrote the context down.",
          },
        ];
      },
      write: async (prompt): Promise<AnswerScreen> => {
        recorded.prompts.push(prompt);
        return {
          heading: "Why it half works",
          body: options.body ?? "Because the context was never written down.",
          answered: true,
        };
      },
      state: options.state ?? createMemoryRuntimeStateNamespace(),
      paid: options.paid ?? fakeBudget(5),
      now: () => clock.now,
    },
  };
}

function ask(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${origin}/paperstage/answer`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { origin, "content-type": "application/json", ...headers },
  });
}

const question = {
  paperstage: "owned",
  screen: "the-problem",
  question: "Why do agents half work?",
};

describe("the talk a question is about", () => {
  it("is the one its page names by its slug, published before a draft that shares it", async () => {
    const entities = (await brain()).harness.getEntityService();
    const talk = (id: string, status: string): Promise<unknown> =>
      entities.createEntity({
        entity: {
          id,
          entityType: "paperstage",
          content: PAPERSTAGE,
          visibility: status === "published" ? "public" : "restricted",
          metadata: { title: "Owned", slug: "owned", status },
        },
      });
    const named = async (
      scope: "public" | "restricted",
    ): Promise<string | undefined> =>
      (await talkNamed({ entityReads: entities }, "owned", scope))?.id;
    await talk("a-draft", "draft");
    expect(await named("restricted")).toBe("a-draft");
    expect(await named("public")).toBeUndefined();
    await talk("shown", "published");
    expect(await named("restricted")).toBe("shown");
    expect(await named("public")).toBe("shown");
  });
});

describe("answering on stage", () => {
  it("tells the page whether its viewer may ask, without an error for a visitor", async () => {
    const may = new PaperstageAnswers(deps().deps);
    expect(
      (await may.handle(new Request(`${origin}/paperstage/answer`))).status,
    ).toBe(204);
    for (const signedIn of [null, "public"] as const) {
      const mayNot = new PaperstageAnswers(deps({ signedIn }).deps);
      const probe = await mayNot.handle(
        new Request(`${origin}/paperstage/answer`),
      );
      // Every page probes: a visitor's console stays clean.
      expect(probe.status).toBe(200);
      expect(await probe.json()).toEqual({ ask: false });
      expect((await mayNot.handle(ask(question))).status).toBe(401);
    }
  });

  it("writes one detail screen from the notes and the screen being shown, storing nothing", async () => {
    const { deps: d, recorded } = deps();
    const response = await new PaperstageAnswers(d).handle(ask(question));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const answer = await response.json();
    expect(answer).toMatchObject({
      heading: "Why it half works",
      answered: true,
      sources: [{ entityType: "post", id: "context", title: "On context" }],
    });
    expect(answer.html).toContain(
      "Because the context was never written down.",
    );
    expect(recorded.prompts[0]).toContain("Agents half work.");
    expect(recorded.prompts[0]).toContain("Nobody wrote the context down.");
    expect(recorded.prompts[0]).toContain(
      "Answer only from the notes given below.",
    );
  });

  it("draws on public notes only for a public paperstage, the presenter's for their own", async () => {
    const shown = deps();
    await new PaperstageAnswers(shown.deps).handle(ask(question));
    const draft = deps({ status: "draft" });
    await new PaperstageAnswers(draft.deps).handle(ask(question));
    const restricted = deps({ visibility: "restricted" });
    await new PaperstageAnswers(restricted.deps).handle(ask(question));
    expect(shown.recorded.scopes).toEqual(["public"]);
    expect(draft.recorded.scopes).toEqual(["presenter"]);
    expect(restricted.recorded.scopes).toEqual(["presenter"]);
  });

  it("keeps the model's answer to text: no HTML, comments, headings or images", async () => {
    const { deps: d } = deps({
      body: '## Heading\n<script>alert(1)</script>Text <!-- .actor: src="x" --> ![x](javascript:alert(1))',
    });
    const answer = await (
      await new PaperstageAnswers(d).handle(ask(question))
    ).json();
    expect(answer.html).not.toContain("<script");
    expect(answer.html).not.toContain("<h2");
    expect(answer.html).not.toContain(".actor");
    expect(answer.html).not.toContain("<img");
    expect(answer.html).toContain("Heading");
  });

  it("bounds what a showing may ask for, and lets it ask again an hour later", async () => {
    const { deps: d, clock } = deps();
    const answers = new PaperstageAnswers(d);
    for (let i = 0; i < ANSWERS_PER_SHOWING; i++)
      expect((await answers.handle(ask(question))).status).toBe(200);
    expect((await answers.handle(ask(question))).status).toBe(429);
    clock.now += 3_600_001;
    expect((await answers.handle(ask(question))).status).toBe(200);
  });

  it("keeps a showing's count across a restart and another process", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const first = deps({ state });
    for (let i = 0; i < ANSWERS_PER_SHOWING; i++)
      expect(
        (await new PaperstageAnswers(first.deps).handle(ask(question))).status,
      ).toBe(200);
    // A new instance on the same store: the hour is remembered.
    const restarted = new PaperstageAnswers(deps({ state }).deps);
    expect((await restarted.handle(ask(question))).status).toBe(429);
  });

  it("is refused once the brain's budget is used, or while none is set", async () => {
    const paid = fakeBudget(PAID_CALL_COST_MICRO_USD.answer / 1_000_000);
    const answers = new PaperstageAnswers(deps({ paid }).deps);
    expect((await answers.handle(ask(question))).status).toBe(200);
    expect(paid.charged()).toBe(PAID_CALL_COST_MICRO_USD.answer);
    expect(paid.open()).toBe(0);
    expect((await answers.handle(ask(question))).status).toBe(429);
    const none = new PaperstageAnswers(
      deps({ paid: fakeBudget(undefined) }).deps,
    );
    expect((await none.handle(ask(question))).status).toBe(429);
  });

  it("answers the brain's own page behind the TLS-terminating proxy, which forwards https as http", async () => {
    const answers = new PaperstageAnswers(deps().deps);
    const proxied = new Request("http://brain.test/paperstage/answer", {
      method: "POST",
      body: JSON.stringify(question),
      headers: {
        origin,
        host: "brain.test",
        "x-forwarded-proto": "https",
        "content-type": "application/json",
      },
    });
    expect((await answers.handle(proxied)).status).toBe(200);
  });

  it("refuses another origin, a malformed question and an unknown paperstage", async () => {
    const answers = new PaperstageAnswers(deps().deps);
    expect(
      (await answers.handle(ask(question, { origin: "https://evil.test" })))
        .status,
    ).toBe(403);
    const noOrigin = ask(question);
    noOrigin.headers.delete("origin");
    expect((await answers.handle(noOrigin)).status).toBe(403);
    expect(
      (await answers.handle(ask({ ...question, question: "?" }))).status,
    ).toBe(400);
    expect(
      (await answers.handle(ask({ ...question, paperstage: "nope" }))).status,
    ).toBe(404);
  });
});
