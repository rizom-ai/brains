import { describe, expect, it } from "bun:test";
import { baseEntitySchema } from "@brains/plugins";
import {
  createPluginHarness,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import {
  FormAdmission,
  FormHttpHandlers,
  FormIntake,
  FormReceipts,
  formDefinitionSchema,
  type FormHttpOptions,
} from "../src";
import { z } from "@brains/utils/zod";
import { noteTarget } from "./fake-target";

const origin = "https://brain.test";
const peer = "192.0.2.1";
const policy = {
  windowSeconds: 60,
  globalRequests: 100,
  networkRequests: 50,
  globalForms: 10,
  networkForms: 5,
  globalSubmissions: 8,
  networkSubmissions: 4,
  tokenTtlSeconds: 30,
  receiptTtlSeconds: 120,
  maxEntries: 20,
};
const quiz = formDefinitionSchema.parse({
  id: "quiz",
  target: "note-request",
  path: "/quiz",
  title: "Quiz",
  thanks: { title: "Your result" },
  notify: { enabled: false },
  steps: [
    {
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "First",
          required: true,
          options: [
            {
              value: "a",
              label: "A",
              scores: [{ dimension: "identity", outcome: "seeking" }],
            },
            {
              value: "b",
              label: "B",
              scores: [{ dimension: "identity", outcome: "play" }],
            },
          ],
        },
        {
          kind: "choices",
          id: "q2",
          label: "Second",
          options: [
            {
              value: "a",
              label: "A",
              scores: [{ dimension: "audience", outcome: "care" }],
            },
            { value: "b", label: "B" },
          ],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "Identity",
        outcomes: [
          { id: "seeking", title: "Seeking" },
          { id: "play", title: "Play" },
        ],
      },
      {
        id: "audience",
        title: "Audience",
        outcomes: [{ id: "care", title: "Care" }],
      },
    ],
  },
});

async function handlers(
  render?: FormHttpOptions["render"],
  options: Partial<FormHttpOptions> = {},
): Promise<FormHttpHandlers> {
  const harness = createPluginHarness();
  harness
    .getEntityRegistry()
    .registerEntityType(
      "note-request",
      baseEntitySchema.partial().passthrough(),
      createTestEntityAdapter("note-request"),
    );
  const state = harness.getMockShell().getRuntimeState();
  const admission = new FormAdmission(state, policy, {
    namespace: "forms.quiz.admission",
    idPrefix: "quiz",
  });
  const intake = new FormIntake({
    form: quiz,
    target: noteTarget,
    admission,
    entities: harness.getEntityService(),
    state,
    slots: { namespace: "forms.quiz.storage", idPrefix: "quiz" },
    enqueueNotification: async (): Promise<void> => {},
  });
  return new FormHttpHandlers(
    quiz,
    admission,
    intake,
    { origin, maxBodyBytes: 20000, readTimeoutMs: 10000 },
    {
      receipts: new FormReceipts(state, "forms.quiz.receipts", 120),
      ...(render ? { render } : {}),
      ...options,
    },
  );
}

describe("a scored form over HTTP", () => {
  it("sends the visitor from the post to their results through an opaque receipt", async () => {
    const http = await handlers();
    const page = await http.handle(new Request(`${origin}/quiz`), {
      remoteAddress: peer,
    });
    const token = (await page.text()).match(
      /name="token" value="([a-f0-9]+)"/,
    )?.[1];
    if (!token) throw new Error("Missing token");
    const body = new URLSearchParams([
      ["token", token],
      ["q1", "b"],
      ["q2", "a"],
      ["q2", "b"],
    ]);
    const sent = await http.handle(
      new Request(`${origin}/quiz`, {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/x-www-form-urlencoded",
        },
        body,
      }),
      { remoteAddress: peer },
    );
    expect(sent.status).toBe(303);
    const location = sent.headers.get("location") ?? "";
    expect(location).toMatch(/^\/quiz\/thanks\?receipt=[a-f0-9]{64}$/);
    const thanks = await (
      await http.handle(new Request(`${origin}${location}`), {
        remoteAddress: peer,
      })
    ).text();
    expect(thanks).toContain('data-dimension="identity" data-outcome="play"');
    expect(thanks).toContain('data-dimension="audience" data-outcome="care"');
    // Reached without a post, it thanks no one: the visitor goes to the form.
    const bare = await http.handle(new Request(`${origin}/quiz/thanks`), {
      remoteAddress: peer,
    });
    expect(bare.status).toBe(303);
    expect(bare.headers.get("location")).toBe("/quiz");
    // A receipt it cannot read thanks, and shows no one's results.
    const unread = await (
      await http.handle(
        new Request(`${origin}/quiz/thanks?receipt=${"0".repeat(64)}`),
        { remoteAddress: peer },
      )
    ).text();
    expect(unread).toContain("<h1>Your result</h1>");
    expect(unread).not.toContain('class="form__outcome"');
  });
});

describe("a form with its own page", () => {
  const own: NonNullable<FormHttpOptions["render"]> = (form, options) =>
    `<section data-own="${form.id}" data-token="${options.token}" data-notice="${options.notice ?? ""}" data-draft="${JSON.stringify(options.draft ?? {}).replace(/"/g, "&quot;")}"></section>`;

  it("shows its own section, with the token the engine issued", async () => {
    const http = await handlers(own);
    const html = await (
      await http.handle(new Request(`${origin}/quiz`), { remoteAddress: peer })
    ).text();
    expect(html).toMatch(/data-own="quiz" data-token="[a-f0-9]{64}"/);
    expect(html).not.toContain('<form method="post"');
  });

  it("lets the site's analytics beacon load and report", async () => {
    const http = await handlers(own);
    const page = await http.handle(new Request(`${origin}/quiz`), {
      remoteAddress: peer,
    });
    const policy = page.headers.get("content-security-policy") ?? "";
    expect(policy).toMatch(
      /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/,
    );
    expect(policy).toMatch(
      /connect-src [^;]*https:\/\/cloudflareinsights\.com/,
    );
  });

  it("shows it again, with the draft and why, when a post is refused", async () => {
    const http = await handlers(own);
    const page = await (
      await http.handle(new Request(`${origin}/quiz`), { remoteAddress: peer })
    ).text();
    const token = /data-token="([a-f0-9]{64})"/.exec(page)?.[1];
    if (!token) throw new Error("Missing token");
    const refused = await http.handle(
      new Request(`${origin}/quiz`, {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams([
          ["token", token],
          ["q2", "a"],
        ]),
      }),
      { remoteAddress: peer },
    );
    expect(refused.status).toBe(400);
    const html = await refused.text();
    expect(html).toContain(`data-own="quiz" data-token="${token}"`);
    expect(html).toMatch(/data-notice="[^"]+"/);
    expect(html).toContain("&quot;q2&quot;");
  });
});

const issuedSchema = z.object({ token: z.string() });

describe("a form that issues its token at the save", () => {
  const tight = {
    ...policy,
    globalRequests: 3,
    networkRequests: 3,
    globalForms: 2,
    networkForms: 2,
  };
  async function onSave(
    limits: Partial<typeof policy> = {},
  ): Promise<FormHttpHandlers> {
    const harness = createPluginHarness();
    harness
      .getEntityRegistry()
      .registerEntityType(
        "note-request",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("note-request"),
      );
    const state = harness.getMockShell().getRuntimeState();
    const admission = new FormAdmission(
      state,
      { ...tight, ...limits },
      { namespace: "forms.quiz.admission", idPrefix: "quiz" },
    );
    const intake = new FormIntake({
      form: quiz,
      target: noteTarget,
      admission,
      entities: harness.getEntityService(),
      state,
      slots: { namespace: "forms.quiz.storage", idPrefix: "quiz" },
      enqueueNotification: async (): Promise<void> => {},
    });
    return new FormHttpHandlers(
      quiz,
      admission,
      intake,
      { origin, maxBodyBytes: 20000, readTimeoutMs: 10000 },
      { tokenAt: "save" },
    );
  }
  const post = (path: string, body?: URLSearchParams): Request =>
    new Request(`${origin}${path}`, {
      method: "POST",
      headers: {
        origin,
        ...(body
          ? { "content-type": "application/x-www-form-urlencoded" }
          : {}),
      },
      ...(body ? { body } : {}),
    });
  const answers = (token?: string): URLSearchParams =>
    new URLSearchParams([...(token ? [["token", token]] : []), ["q1", "a"]]);

  it("serves its page without a token, and without counting it", async () => {
    const http = await onSave();
    const loads = await Promise.all(
      Array.from({ length: 10 }, () =>
        http.handle(new Request(`${origin}/quiz`), { remoteAddress: peer }),
      ),
    );
    expect(loads.map((page) => page.status)).toEqual(Array(10).fill(200));
    expect(await loads[0]?.text()).toContain('name="token" value=""');
  });

  it("issues a token on asking, counted against the form's limits", async () => {
    const http = await onSave();
    const asked = await http.handle(post("/quiz/token"), {
      remoteAddress: peer,
    });
    expect(asked.status).toBe(200);
    expect(asked.headers.get("cache-control")).toBe("no-store");
    const { token } = issuedSchema.parse(await asked.json());
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    await http.handle(post("/quiz/token"), { remoteAddress: peer });
    const third = await http.handle(post("/quiz/token"), {
      remoteAddress: peer,
    });
    expect(third.status).toBe(429);
    expect(await third.json()).toEqual({ error: "rate-limited" });
  });

  it("saves a post made with the token it issued", async () => {
    const http = await onSave();
    const { token } = issuedSchema.parse(
      await (
        await http.handle(post("/quiz/token"), { remoteAddress: peer })
      ).json(),
    );
    const sent = await http.handle(post("/quiz", answers(token)), {
      remoteAddress: peer,
    });
    expect(sent.status).toBe(303);
  });

  it("saves a post that came without a token, issuing one for it", async () => {
    const http = await onSave();
    const sent = await http.handle(post("/quiz", answers()), {
      remoteAddress: peer,
    });
    expect(sent.status).toBe(303);
  });

  it("draws the form again without a token that is no use any more, keeping the answers", async () => {
    const http = await onSave();
    const send = (body: URLSearchParams): Promise<Response> =>
      http.handle(post("/quiz", body), { remoteAddress: peer });
    // Never issued, or expired since.
    const expired = await send(answers("f".repeat(64)));
    expect(expired.status).toBe(409);
    const page = await expired.text();
    expect(page).toContain('name="token" value=""');
    expect(page).toMatch(/value="a"[^>]*checked/);
  });

  it("draws the form again with a token nothing was sent with yet", async () => {
    const http = await onSave();
    const { token } = issuedSchema.parse(
      await (
        await http.handle(post("/quiz/token"), { remoteAddress: peer })
      ).json(),
    );
    const send = (choice: string): Promise<Response> =>
      http.handle(
        post(
          "/quiz",
          new URLSearchParams([
            ["token", token],
            ["q1", choice],
          ]),
        ),
        { remoteAddress: peer },
      );
    // An answer the form does not have: nothing was sent with the token yet.
    expect(await (await send("c")).text()).toContain(
      `name="token" value="${token}"`,
    );
  });

  it("draws the form again without a token once it went with other answers", async () => {
    const http = await onSave({ globalRequests: 10, networkRequests: 10 });
    const { token } = issuedSchema.parse(
      await (
        await http.handle(post("/quiz/token"), { remoteAddress: peer })
      ).json(),
    );
    const send = (choice: string): Promise<Response> =>
      http.handle(
        post(
          "/quiz",
          new URLSearchParams([
            ["token", token],
            ["q1", choice],
          ]),
        ),
        { remoteAddress: peer },
      );
    expect((await send("a")).status).toBe(303);
    const other = await send("b");
    expect(other.status).toBe(409);
    expect(await other.text()).toContain('name="token" value=""');
    // The same answers with the same token are still the same submission.
    expect((await send("a")).status).toBe(303);
  });

  it("refuses a token asked for from another site or by GET", async () => {
    const http = await onSave();
    const foreign = await http.handle(
      new Request(`${origin}/quiz/token`, {
        method: "POST",
        headers: { origin: "https://elsewhere.test" },
      }),
      { remoteAddress: peer },
    );
    expect(foreign.status).toBe(403);
    const read = await http.handle(new Request(`${origin}/quiz/token`), {
      remoteAddress: peer,
    });
    expect(read.status).toBe(405);
  });

  it("is not served by a form that issues its token with the page", async () => {
    const http = await handlers();
    const asked = await http.handle(post("/quiz/token"), {
      remoteAddress: peer,
    });
    expect(asked.status).toBe(404);
  });
});

describe("visitors behind the brain's proxy", () => {
  it("each get their network's own allowance, not the proxy's", async () => {
    const http = await handlers();
    const open = (visitor: string): Promise<Response> =>
      http.handle(new Request(`${origin}/quiz`), {
        remoteAddress: "172.18.0.2",
        visitorAddress: visitor,
      });
    // One after another: this is about whose allowance, not contention.
    const first = await Array.from(
      { length: 5 },
      () => (): Promise<Response> => open("203.0.113.7"),
    ).reduce<Promise<Response[]>>(
      async (done, next) => [...(await done), await next()],
      Promise.resolve([]),
    );
    expect(first.map((page) => page.status)).toEqual(Array(5).fill(200));
    expect((await open("203.0.113.7")).status).toBe(429);
    expect((await open("198.51.100.9")).status).toBe(200);
  });
});

describe("a form's thanks page", () => {
  async function sendQuiz(http: FormHttpHandlers): Promise<Response> {
    const page = await http.handle(new Request(`${origin}/quiz`), {
      remoteAddress: peer,
    });
    const token = (await page.text()).match(
      /name="token" value="([a-f0-9]+)"/,
    )?.[1];
    if (!token) throw new Error("Missing token");
    return http.handle(
      new Request(`${origin}/quiz`, {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams([
          ["token", token],
          ["q1", "b"],
        ]),
      }),
      { remoteAddress: peer },
    );
  }

  it("thanks only after a post: reached directly, it sends the visitor to the form", async () => {
    const http = await handlers(undefined, { receipts: undefined });
    const sent = await sendQuiz(http);
    expect(sent.status).toBe(303);
    const location = sent.headers.get("location") ?? "";
    expect(location).toBe("/quiz/thanks?sent=1");
    const thanks = await http.handle(new Request(`${origin}${location}`), {
      remoteAddress: peer,
    });
    expect(thanks.status).toBe(200);
    expect(await thanks.text()).toContain("<h1>Your result</h1>");
    const direct = await http.handle(new Request(`${origin}/quiz/thanks`), {
      remoteAddress: peer,
    });
    expect(direct.status).toBe(303);
    expect(direct.headers.get("location")).toBe("/quiz");
  });

  it("is never the place for a form whose posts go to a page of their own", async () => {
    const http = await handlers(undefined, {
      receipts: undefined,
      saved: (id) => `/notes/${id}`,
    });
    const sent = await sendQuiz(http);
    expect(sent.headers.get("location")).toMatch(/^\/notes\//);
    const thanks = await http.handle(
      new Request(`${origin}/quiz/thanks?sent=1`),
      { remoteAddress: peer },
    );
    expect(thanks.status).toBe(303);
    expect(thanks.headers.get("location")).toBe("/quiz");
  });
});
