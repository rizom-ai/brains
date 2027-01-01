import { describe, expect, it } from "bun:test";
import {
  isPublishNotSent,
  type PublishAttemptInfo,
  type PublishLookup,
} from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { ButtondownFetch } from "../src/provider/lib/buttondown-client";
import { ButtondownNewsletterProvider } from "../src/provider/buttondown-provider";
import { ResendNewsletterProvider } from "../src/provider/resend/resend-provider";

/** Every status `Email` can have in Buttondown's own API description. */
const DOCUMENTED_STATUSES = [
  "draft",
  "managed_by_rss",
  "about_to_send",
  "scheduled",
  "in_flight",
  "paused",
  "deleted",
  "errored",
  "sent",
  "partially_sent",
  "imported",
  "throttled",
  "resending",
  "transactional",
];

function provider(fetch: ButtondownFetch): ButtondownNewsletterProvider {
  return new ButtondownNewsletterProvider(
    { apiKey: "test-api-key", doubleOptIn: true },
    createSilentLogger(),
    { fetch },
  );
}

/** The 201 answer to POST /v1/emails, as its documentation gives it. */
function email(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "em_1",
    creation_date: "2026-06-04T12:00:00Z",
    body: "Hello",
    source: "api",
    subject: "Issue 1",
    publish_date: "2026-06-04T12:00:00Z",
    status: "about_to_send",
    metadata: {},
    ...over,
  };
}

const issue = { subject: "Issue 1" };

describe("an issue Buttondown took", () => {
  it.each(DOCUMENTED_STATUSES)("is sent when it is %s", async (status) => {
    const buttondown = provider(async () =>
      Response.json(email({ status }), { status: 201 }),
    );
    expect(await buttondown.publish("Hello", issue)).toEqual({ id: "em_1" });
  });

  it("is sent when it has no publish date", async () => {
    const buttondown = provider(async () =>
      Response.json(email({ publish_date: null }), { status: 201 }),
    );
    expect(await buttondown.publish("Hello", issue)).toEqual({ id: "em_1" });
  });
});

const attempt: PublishAttemptInfo = {
  key: "attempt-1",
  firstTriedAt: "2026-06-04T12:00:00.000Z",
  lastTriedAt: "2026-06-04T12:00:00.000Z",
};
const MARKED = { brain_publication: "attempt-1" };

it("sends an issue under its own name, so a second request makes no second issue", async () => {
  const requests: RequestInit[] = [];
  const buttondown = provider(async (_url, init) => {
    requests.push(init);
    return Response.json(email(), { status: 201 });
  });

  await buttondown.publish(
    "Hello",
    issue,
    undefined,
    undefined,
    undefined,
    attempt,
  );

  const [request] = requests;
  expect(new Headers(request?.headers).get("X-Idempotency-Key")).toBe(
    "attempt-1",
  );
  expect(
    z
      .looseObject({ status: z.string(), metadata: z.unknown() })
      .parse(JSON.parse(String(request?.body))),
  ).toMatchObject({ status: "about_to_send", metadata: MARKED });
});

/** What a publish threw. */
async function thrownBy(publishing: Promise<unknown>): Promise<unknown> {
  return publishing.then(
    () => {
      throw new Error("It was published");
    },
    (error: unknown) => error,
  );
}

const refusedConnection = Object.assign(new TypeError("Unable to connect"), {
  code: "ECONNREFUSED",
  syscall: "connect",
});
const droppedConnection = Object.assign(new Error("Connection closed"), {
  code: "ECONNRESET",
});
const answering =
  (status: number, code?: string): ButtondownFetch =>
  async () =>
    Response.json({ detail: "No", code }, { status });
const throwing =
  (error: Error): ButtondownFetch =>
  async () => {
    throw error;
  };

const OUTCOMES: Array<[string, ButtondownFetch, boolean]> = [
  ["refuses it (400)", answering(400, "body_invalid"), true],
  ["refuses the key (401)", answering(401), true],
  ["asks for fewer requests (429)", answering(429), true],
  ["cannot be reached", throwing(refusedConnection), true],
  ["has an error of its own (500)", answering(500), false],
  ["gave up waiting for the rest of it (408)", answering(408), false],
  ["is still at the first one (409)", answering(409), false],
  ["drops the connection", throwing(droppedConnection), false],
  [
    "does not answer in time",
    throwing(new DOMException("Timed out", "TimeoutError")),
    false,
  ],
  [
    "answers with something else",
    async (): Promise<Response> => Response.json({ ok: true }, { status: 201 }),
    false,
  ],
];

describe("an issue is known not to be sent only when its provider", () => {
  it.each(OUTCOMES)("%s: Buttondown", async (_what, fetch, notSent) => {
    const error = await thrownBy(provider(fetch).publish("Hello", issue));
    expect(isPublishNotSent(error)).toBe(notSent);
  });

  it.each(OUTCOMES)("%s: Resend", async (_what, fetch, notSent) => {
    const resend = new ResendNewsletterProvider(
      { apiKey: "test", from: "news@example.org", segmentId: "segment" },
      createSilentLogger(),
      { fetch },
    );
    const error = await thrownBy(resend.publish("Hello", issue));
    expect(isPublishNotSent(error)).toBe(notSent);
  });

  it("was not asked, as for an issue with no subject", async () => {
    const buttondown = provider(answering(500));
    const error = await thrownBy(buttondown.publish("Hello", {}));
    expect(isPublishNotSent(error)).toBe(true);
  });

  it("does not say that there is such an issue already", async () => {
    const buttondown = provider(answering(400, "email_duplicate"));
    const error = await thrownBy(buttondown.publish("Hello", issue));
    expect(isPublishNotSent(error)).toBe(false);
  });
});

describe("whether Buttondown has an issue", () => {
  const listing = (
    ...pages: Array<Array<Record<string, unknown>>>
  ): { asked: URL[]; buttondown: ButtondownNewsletterProvider } => {
    const asked: URL[] = [];
    const buttondown = provider(async (url) => {
      const request = new URL(url);
      asked.push(request);
      const page = Number(request.searchParams.get("page"));
      return Response.json({
        results: pages[page - 1] ?? [],
        next: page < pages.length ? `${url}&more` : null,
        previous: null,
        count: pages.flat().length,
      });
    });
    return { asked, buttondown };
  };

  it("is found by the name it was sent under, on whichever page", async () => {
    const { asked, buttondown } = listing(
      [email({ id: "em_9", subject: "Issue 1" })],
      [email({ id: "em_1", status: "in_flight", metadata: MARKED })],
    );

    expect(await buttondown.findPublished(attempt)).toEqual({
      outcome: "sent",
      result: { id: "em_1" },
    });
    expect(asked.map((url) => url.searchParams.get("page"))).toEqual([
      "1",
      "2",
    ]);
    expect(asked[0]?.pathname).toBe("/v1/emails");
    expect(asked[0]?.searchParams.get("creation_date__start")).toBe(
      "2026-06-02",
    );
  });

  it.each<[string, PublishLookup]>([
    ["draft", { outcome: "not-sent" }],
    ["errored", { outcome: "unknown" }],
    ["deleted", { outcome: "unknown" }],
  ])("when it is %s, is %j", async (status, answer) => {
    const { buttondown } = listing([email({ status, metadata: MARKED })]);
    expect(await buttondown.findPublished(attempt)).toEqual(answer);
  });

  it("is no when it is not there, and not known yet just after it was sent", async () => {
    const { buttondown } = listing([email()]);
    expect(await buttondown.findPublished(attempt)).toEqual({
      outcome: "not-sent",
    });
    expect(
      await buttondown.findPublished({
        ...attempt,
        lastTriedAt: new Date().toISOString(),
      }),
    ).toEqual({ outcome: "unknown" });
  });

  it("is not answered when it cannot be asked", async () => {
    await expect(
      provider(answering(500)).findPublished(attempt),
    ).rejects.toThrow();
  });
});
