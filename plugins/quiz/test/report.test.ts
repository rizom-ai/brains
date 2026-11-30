import { describe, expect, it, spyOn } from "bun:test";
import notificationsPackage from "@brains/notifications";
import { CallbackProgressReporter } from "@brains/utils/progress";
import {
  quizReportId,
  quizReportSchema,
  quizResultSchema,
  type QuizReport,
} from "../src";
import { brandTest, quizBrain, take } from "./quiz-fixture";

const instructions =
  "Open with a one-line diagnosis, then read each result in turn.";
const reporting = brandTest.replace(
  "translations:",
  `report:\n  instructions: ${instructions}\ntranslations:`,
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

async function reports(f: Fixture): Promise<QuizReport[]> {
  return f.h.getEntityService().listEntities(
    {
      entityType: "quiz-report",
      options: { filter: { visibilityScope: "restricted" } },
    },
    quizReportSchema,
  );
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
    const [report, ...others] = await reports(f);
    if (!result || !report) throw new Error("Missing result or report");
    expect(others).toEqual([]);
    // Filed beside its result's name, under its quiz.
    expect(report.id).toBe(quizReportId(result.id));
    expect(report.id).toMatch(/^brand-test:[a-f0-9]{64}-report$/);
    expect(report.visibility).toBe("restricted");
    expect(report.metadata).toMatchObject({
      title: "Brand test report",
      quiz: "brand-test",
      result: result.id,
    });
    // Its text is its body, the owner's to edit.
    expect(report.content).toBe("## Diagnosis\n\nA curious brand.");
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
          answers: [{ question: "Who are you?", answer: "Seeking" }],
        },
      },
    ]);
    // Who took it is the owner's to know, never the model's.
    expect(JSON.stringify(asked)).not.toContain("ada@example.com");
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
    const [report] = await reports(f);
    expect(report?.metadata).toMatchObject({
      title: "品牌測驗 report",
      language: "zh-TW",
    });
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
    expect(asked).toEqual([]);
    expect(await reports(f)).toEqual([]);
    await f.plugin.shutdown();
  });
});
