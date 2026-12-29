import { describe, expect, it, spyOn } from "bun:test";
import notificationsPackage from "@brains/notifications";
import type { InboxSource } from "@brains/plugins";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { quizResultAdapter, quizResultSchema, quizResultTarget } from "../src";
import { brandTest, quizBrain, take } from "./quiz-fixture";

const instructions =
  "Open with a one-line diagnosis, then read each result in turn.";
const readings = `  tables:
    - id: loop
      title: Loop
      cells:
        seeking: { seeking: 0, play: 1 }
        play: { seeking: 1, play: 0 }
  readings:
    - kind: lookup
      id: fit
      title: Fit
      rows: identity
      columns: identity
      table: loop
      bands:
        - { id: good, title: Good, min: 1 }
        - { id: best, title: Best, min: 0 }
      lines:
        seeking: { seeking: Explore together. }
    - kind: profile
      id: capabilities
      title: Capabilities
      of: [identity]
      axes:
        - { id: attention, title: Attention }
      values:
        seeking: { attention: 4 }
        play: { attention: 1 }
`;
const reporting = brandTest.replace(
  "\n---\nTwo questions",
  `\n${readings}report:\n  instructions: ${instructions}\n---\nTwo questions`,
);

type Fixture = Awaited<ReturnType<typeof quizBrain>>;

const setup = (content?: string): ReturnType<typeof quizBrain> =>
  quizBrain(notificationsPackage, content);

/** What the brain's AI was asked, each time it wrote a report. */
function writer(
  f: Fixture,
  body = "## Diagnosis\n\nA curious brand.",
): unknown[] {
  const asked: unknown[] = [];
  spyOn(f.h.getMockShell(), "generateContent").mockImplementation(
    async (config) => {
      asked.push(config);
      return { body };
    },
  );
  return asked;
}

/** Run the report jobs the queue holds, as a worker would. */
async function work(f: Fixture): Promise<number> {
  const jobs = (
    await f.h.getMockShell().getJobQueueService().getActiveJobs()
  ).filter((job) => job.type === "quiz:report");
  const handler = f.handlers.get("quiz:report");
  if (!handler) throw new Error("The package handles no report job");
  for (const job of jobs)
    await handler.process(
      JSON.parse(job.data),
      job.id,
      CallbackProgressReporter.noop(),
      new AbortController().signal,
    );
  return jobs.length;
}

/** The reports written, each on its result. */
async function reports(f: Fixture): Promise<string[]> {
  const results = await f.h.getEntityService().listEntities(
    {
      entityType: "quiz-result",
      options: { filter: { visibilityScope: "restricted" } },
    },
    quizResultSchema,
  );
  return results.flatMap((result) => {
    const text = quizResultAdapter.parseContent(result.content).frontmatter
      .reportText;
    return text === undefined ? [] : [text];
  });
}

/** Where each result's report stands, as its result says. */
async function owed(f: Fixture): Promise<Array<string | undefined>> {
  const results = await f.h.getEntityService().listEntities(
    {
      entityType: "quiz-result",
      options: { filter: { visibilityScope: "restricted" } },
    },
    quizResultSchema,
  );
  return results.map(
    (result) =>
      quizResultAdapter.parseContent(result.content).frontmatter.report,
  );
}

/** The daily maintenance, as the brain runs it. */
async function maintain(f: Fixture): Promise<void> {
  await f.h
    .getMockShell()
    .getRecurringCheck("quiz:maintenance")
    ?.run({ signal: new AbortController().signal });
}

/** The reports sent to takers, apart from the owner's alerts. */
function mailed(f: Fixture): Fixture["sent"] {
  return f.sent.filter((message) => message.recipient !== "owner@example.com");
}

describe("a quiz with a report", () => {
  it("writes each result's report by the quiz's own instructions, kept private beside the result", async () => {
    const f = await setup(reporting);
    const asked = writer(f);
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    expect(await work(f)).toBe(1);
    const [result] = await f.h.getEntityService().listEntities(
      {
        entityType: "quiz-result",
        options: { filter: { visibilityScope: "restricted" } },
      },
      quizResultSchema,
    );
    if (!result) throw new Error("Missing result");
    // The report is part of its result, private as the result is.
    expect(await reports(f)).toEqual(["## Diagnosis\n\nA curious brand."]);
    expect(result.visibility).toBe("restricted");
    expect(asked).toEqual([
      {
        templateName: "quiz:report",
        prompt: instructions,
        representedIdentity: "none",
        data: {
          quiz: "Brand test",
          results: [
            {
              part: "Identity",
              result: "Seeking",
              shown: "You look for what is next.",
            },
          ],
          scores: [
            {
              part: "Identity",
              outcomes: [
                { result: "Seeking", points: 2 },
                { result: "Play", points: 0 },
              ],
            },
          ],
          readings: [
            {
              reading: "Fit",
              value: 0,
              band: "Best",
              line: "Explore together.",
            },
            {
              reading: "Capabilities",
              of: "Identity",
              axes: [{ axis: "Attention", value: 4 }],
            },
          ],
          answers: [{ question: "Who are you?", answer: "Seeking" }],
        },
      },
    ]);
    // Who took it is the owner's to know, never the model's.
    expect(JSON.stringify(asked)).not.toContain("ada@example.com");
    await f.plugin.shutdown();
  });

  it("is emailed to a taker who left an address, once", async () => {
    const f = await setup(reporting);
    writer(f);
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    expect(await owed(f)).toEqual(["pending"]);
    await work(f);
    expect(await owed(f)).toEqual(["sent"]);
    // The owner reads where it stands with the result, in the Inbox.
    const [result] = await f.h.getEntityService().listEntities(
      {
        entityType: "quiz-result",
        options: { filter: { visibilityScope: "restricted" } },
      },
      quizResultSchema,
    );
    if (!result) throw new Error("Missing result");
    expect(quizResultTarget.inbox.detail(result)).toContain("Report: sent");
    expect(
      mailed(f).map(({ recipient, subject, text, html, sensitivity }) => ({
        recipient,
        subject,
        text,
        html,
        sensitivity,
      })),
    ).toEqual([
      {
        recipient: "ada@example.com",
        subject: "Brand test",
        text: "## Diagnosis\n\nA curious brand.",
        html: expect.any(String),
        sensitivity: "secret",
      },
    ]);
    // In the brain's own frame: its name above the quiz, the report typeset,
    // and the brain's name and site beneath, in no language of their own.
    const html = mailed(f)[0]?.html ?? "";
    expect(html).toStartWith('<!doctype html>\n<html lang="en">');
    expect(html).toContain(">Test Owner</p>");
    expect(html).toContain(">Brand test</h1>");
    expect(html).toMatch(
      /class="mail-markdown"[^>]*><h2[^>]*>Diagnosis<\/h2>\s*<p>A curious brand\.<\/p>/,
    );
    expect(html).toContain(
      'Test Owner · <a href="https://brain.test" style="color:inherit;">brain.test</a></td></tr>',
    );
    // A job that runs again, and the next maintenance, send nothing more.
    await work(f);
    await maintain(f);
    expect(await work(f)).toBe(1);
    expect(mailed(f)).toHaveLength(1);
    await f.plugin.shutdown();
  });

  it("is kept for the owner alone when its taker left no address", async () => {
    const f = await setup(reporting);
    writer(f);
    await take(f.plugin, "/brand-test", [["q1", "a"]]);
    await work(f);
    expect(await owed(f)).toEqual(["written"]);
    expect(mailed(f)).toEqual([]);
    await f.plugin.shutdown();
  });

  it("is queued again by maintenance while it is owed", async () => {
    const f = await setup(reporting);
    writer(f, "  ");
    await take(f.plugin, "/brand-test", [["q1", "a"]]);
    await work(f).catch(() => undefined);
    expect(await owed(f)).toEqual(["pending"]);
    const queue = f.h.getMockShell().getJobQueueService();
    const queued = spyOn(queue, "enqueue");
    await maintain(f);
    expect(
      queued.mock.calls.map(([request]) => [request.type, request.data]),
    ).toContainEqual([
      "quiz:report",
      { id: expect.stringMatching(/^brand-test:[a-f0-9]{64}$/) },
    ]);
    writer(f);
    await work(f);
    expect(await owed(f)).toEqual(["written"]);
    expect(await reports(f)).toHaveLength(1);
    await f.plugin.shutdown();
  });

  it("is kept, and marked failed, when its email is refused", async () => {
    const f = await setup(reporting);
    writer(f);
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    f.refuse("ada@example.com");
    await work(f);
    expect(await owed(f)).toEqual(["failed"]);
    expect(await reports(f)).toHaveLength(1);
    // Failed for good: maintenance does not queue it again.
    const queued = spyOn(f.h.getMockShell().getJobQueueService(), "enqueue");
    await maintain(f);
    expect(
      queued.mock.calls.filter(([request]) => request.type === "quiz:report"),
    ).toEqual([]);
    await f.plugin.shutdown();
  });

  it("is written in the language the quiz was taken in", async () => {
    const f = await setup(reporting);
    const asked = writer(f);
    await take(f.plugin, "/zh-tw/brand-test", [["q1", "a"]]);
    await work(f);
    expect(asked).toMatchObject([
      {
        data: {
          quiz: "品牌測驗",
          language: "zh-TW",
          results: [{ part: "認同", result: "探索" }],
          answers: [{ question: "你是誰？", answer: "探索" }],
        },
      },
    ]);
    expect(await reports(f)).toEqual(["## Diagnosis\n\nA curious brand."]);
    await f.plugin.shutdown();
  });

  it("is written once, however often its job runs", async () => {
    const f = await setup(reporting);
    const asked = writer(f);
    await take(f.plugin, "/brand-test", [["q1", "a"]]);
    await work(f);
    await work(f);
    expect(asked).toHaveLength(1);
    expect(await reports(f)).toHaveLength(1);
    await f.plugin.shutdown();
  });

  it("fails its job when nothing was written, leaving no empty report", async () => {
    const f = await setup(reporting);
    writer(f, "  ");
    await take(f.plugin, "/brand-test", [["q1", "a"]]);
    expect(await work(f).catch((error: unknown) => error)).toEqual(
      new Error("Quiz report unavailable"),
    );
    expect(await reports(f)).toEqual([]);
    await f.plugin.shutdown();
  });
});

describe("a quiz without a report", () => {
  it("queues none", async () => {
    const f = await setup();
    const asked = writer(f);
    await take(f.plugin, "/brand-test", [["q1", "a"]]);
    expect(await work(f)).toBe(0);
    await maintain(f);
    expect(await work(f)).toBe(0);
    expect(asked).toEqual([]);
    expect(await reports(f)).toEqual([]);
    expect(await owed(f)).toEqual([undefined]);
    await f.plugin.shutdown();
  });
});

describe("a report's email", () => {
  it("is answered to the owner's own address, when their profile gives one", async () => {
    const f = await setup(reporting);
    writer(f);
    spyOn(f.h.getMockShell(), "getProfile").mockReturnValue({
      name: "Test Owner",
      description: "Test profile for unit tests",
      email: "sam@example.com",
    });
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    await work(f);
    expect(mailed(f).map(({ replyTo }) => replyTo)).toEqual([
      "sam@example.com",
    ]);
    await f.plugin.shutdown();
  });

  it("is answered to the email among the owner's links, when their profile names no other", async () => {
    const f = await setup(reporting);
    writer(f);
    spyOn(f.h.getMockShell(), "getProfile").mockReturnValue({
      name: "Test Owner",
      socialLinks: [
        { platform: "email", url: "mailto:hello@example.com" },
        { platform: "linkedin", url: "https://www.linkedin.com/company/x" },
      ],
    });
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    await work(f);
    expect(mailed(f).map(({ replyTo }) => replyTo)).toEqual([
      "hello@example.com",
    ]);
    await f.plugin.shutdown();
  });
});

const admin = { permissionLevel: "admin" as const };

/** The quiz results' Inbox source, as the Inbox reads it. */
function inbox(f: Fixture): InboxSource {
  const registry = f.h.getMockShell().getInboxRegistry();
  registry.finalize();
  const source = registry.getSource("quiz-results");
  if (!source) throw new Error("Missing quiz Inbox source");
  return source;
}

describe("a result taken before its quiz asked for a report", () => {
  it("has its report written and sent when the owner asks for it in the Inbox", async () => {
    const f = await setup();
    writer(f);
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    // A quiz that asks for no report offers none.
    const source = inbox(f);
    expect((await source.list()).map((item) => item.actions)).toEqual([
      [{ id: "mark-handled", label: "Mark done" }],
    ]);
    // The owner gives the quiz its report.
    const [form] = await f.h
      .getEntityService()
      .listEntities({ entityType: "form" });
    if (!form) throw new Error("Missing form");
    await f.h.getEntityService().updateEntity({
      entity: { ...form, content: reporting },
    });
    const [item] = await source.list();
    if (!item) throw new Error("Missing item");
    expect(item.actions).toEqual([
      { id: "mark-handled", label: "Mark done" },
      { id: "send-report", label: "Send report" },
    ]);
    await source.act(item.id, "send-report", admin);
    expect(await owed(f)).toEqual(["pending"]);
    expect(await work(f)).toBe(1);
    expect(await owed(f)).toEqual(["sent"]);
    expect(mailed(f).map(({ recipient }) => recipient)).toEqual([
      "ada@example.com",
    ]);
    // Sent, it is offered no more.
    expect((await source.list()).map((entry) => entry.actions)).toEqual([
      [{ id: "mark-handled", label: "Mark done" }],
    ]);
    await f.plugin.shutdown();
  });

  it("refuses the action for a result whose quiz asks for no report", async () => {
    const f = await setup();
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    const source = inbox(f);
    const [item] = await source.list();
    if (!item) throw new Error("Missing item");
    expect(
      await source
        .act(item.id, "send-report", admin)
        .catch((error: unknown) => error),
    ).toEqual(new Error("Invalid quiz inbox action"));
    expect(await owed(f)).toEqual([undefined]);
    await f.plugin.shutdown();
  });
});
