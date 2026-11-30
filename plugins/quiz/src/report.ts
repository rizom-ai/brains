import {
  formLanguages,
  localizeForm,
  parseFormMarkdown,
  type FormDefinition,
  type FormInboxAction,
  type FormPackageExtension,
} from "@brains/forms";
import { contactEmailOf, notificationsSendContract } from "@brains/contracts";
import { createTemplate } from "@brains/sdk/internal/presentation";
import {
  classEntityServiceOf,
  firstPartyJobHandler,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  mailHeaderRow,
  mailMarkdownRow,
  renderMailFrame,
} from "@brains/utils/mail-frame";
import { escapeHtml } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { markdownToHtml } from "@rizom/brain-ui/internal";
import { quizResultAdapter } from "./entity/adapter";
import { quizReportMetadata, quizReportSchema } from "./entity/report-schema";
import {
  quizResultMetadataSchema,
  quizResultSchema,
  type QuizReportState,
  type QuizResult,
  type QuizResultFrontmatter,
} from "./entity/schema";

/** The report job and its template, under the quiz service's id. */
const REPORT = "report";
/** A model call with a long answer, beyond the queue's default. */
const REPORT_TIMEOUT_MS = 5 * 60 * 1000;
const REPORT_ATTEMPTS = 3;

/** The owner's own request for a result's report, in the Inbox. */
const SEND_REPORT: FormInboxAction = {
  id: "send-report",
  label: "Send report",
};

/** The queue holds a result's id only, never what its taker answered. */
const reportJobSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}:[a-f0-9]{64}$/),
});

/** A report is filed beside its result's name, under its quiz. */
export function quizReportId(result: string): string {
  return `${result}-report`;
}

interface ReportBody {
  body: string;
}
const reportBodySchema: z.ZodType<ReportBody> = z.object({
  body: z.string(),
});

/**
 * How every quiz report is written, whatever its quiz: the owner edits it as
 * the prompt `quiz:report`. What one quiz's report says is that quiz's own
 * `report.instructions`.
 */
export const quizReportTemplate: ReturnType<typeof createTemplate<ReportBody>> =
  createTemplate<ReportBody>({
    name: REPORT,
    description:
      "Write the report for one quiz result, by its quiz's instructions",
    schema: reportBodySchema,
    dataSourceId: "shell:ai-content",
    useKnowledgeContext: false,
    requiredPermission: "public",
    basePrompt: `You write the report on one person's quiz result, for that person to read: it is emailed to them as you write it, with nobody reading it first. Address them directly.

The context data holds the quiz's title, each result the taker was shown, what every outcome scored in each part when that was kept, and every question with the answer they chose. The instructions are the owner's own method for the report: follow them for what the report covers, how each result is read, and its tone.

Use only the results and answers given. Never invent a score, a result or an answer, and never work the results out again. When the instructions ask for something the data does not hold, leave it out rather than guess.

Write the report as markdown, in the language the quiz was taken in. Return only the required structured JSON.`,
  });

/** The report in the brain's own mail frame: its name above the quiz's
 * title, the report typeset, and beneath it the brain's name and site, in
 * no language of their own. */
function reportHtml(
  taken: QuizResultFrontmatter,
  body: string,
  brainName: string,
  siteUrl: string | undefined,
): string {
  const title = taken.quizTitle ?? taken.quiz;
  return renderMailFrame({
    lang: taken.language,
    title,
    markdown: true,
    rows: [
      mailHeaderRow({ eyebrow: brainName, heading: title }),
      mailMarkdownRow(markdownToHtml(body)),
    ],
    footer: [
      escapeHtml(brainName),
      ...(siteUrl
        ? [
            `<a href="${escapeHtml(siteUrl)}" style="color:inherit;">${escapeHtml(new URL(siteUrl).host)}</a>`,
          ]
        : []),
    ].join(" · "),
  });
}

/** What the model is given of a result: what was asked, answered, scored
 * and shown, never who took it. */
function reportData(
  taken: QuizResultFrontmatter,
  form: FormDefinition,
): Record<string, unknown> {
  const shown = (dimension: string, outcome: string): string | undefined =>
    form.scoring?.dimensions
      .find((candidate) => candidate.id === dimension)
      ?.outcomes.find((candidate) => candidate.id === outcome)?.body;
  return {
    quiz: taken.quizTitle ?? form.title,
    ...(taken.language && { language: taken.language }),
    results: taken.results.map((result) => {
      const body = shown(result.dimension, result.outcome);
      return {
        part: result.title,
        result: result.outcomeTitle,
        ...(body && { shown: body }),
      };
    }),
    ...(taken.scores && {
      scores: taken.scores.map((score) => ({
        part: score.title,
        outcomes: score.outcomes.map((outcome) => ({
          result: outcome.title,
          points: outcome.points,
        })),
      })),
    }),
    answers: taken.answers.map((answer) => ({
      question: answer.label,
      answer: answer.value,
    })),
  };
}

/**
 * Reports, for the quizzes that ask for one. A result of such a quiz is
 * stored owing its report, and queues it; the job writes the report from the
 * result and the quiz's instructions as a `quiz-report` filed under its
 * quiz, emails it to a taker who left an address, and says on the result
 * where the report stands. Only an owed report is worked on, so a job that
 * runs again writes and sends nothing twice. Maintenance queues again what
 * is still owed: a job that was never queued, or one that ran out of
 * attempts.
 */
export function quizReports(
  runtime: ServiceRuntime,
): FormPackageExtension<QuizResult> {
  runtime.template(REPORT, quizReportTemplate);
  const entities = classEntityServiceOf(runtime);
  const scope = internalFullScope("quiz report writing");

  const resultOf = (id: string): Promise<QuizResult | null> =>
    entities.getEntity(
      { entityType: "quiz-result", id, visibilityScope: scope },
      quizResultSchema,
    );

  /** The quiz as content defines it now, in the language it was taken in. */
  const quizOf = async (
    taken: QuizResultFrontmatter,
  ): Promise<FormDefinition | undefined> => {
    const entity = await entities.getEntity({
      entityType: "form",
      id: taken.quiz,
      visibilityScope: scope,
    });
    if (!entity) return undefined;
    const form = parseFormMarkdown(entity.id, entity.content);
    return taken.language && formLanguages(form).includes(taken.language)
      ? localizeForm(form, taken.language)
      : form;
  };

  /** The report's text: as already written, or written now. Nothing for a
   * quiz that no longer asks for one. */
  const written = async (
    id: string,
    taken: QuizResultFrontmatter,
    signal: AbortSignal,
  ): Promise<string | undefined> => {
    const report = quizReportId(id);
    const existing = await entities.getEntity(
      { entityType: "quiz-report", id: report, visibilityScope: scope },
      quizReportSchema,
    );
    if (existing) return existing.content;
    const form = await quizOf(taken);
    if (!form?.report) return undefined;
    const generated = await runtime.ai.generate(
      {
        templateName: `${runtime.pluginId}:${REPORT}`,
        prompt: form.report.instructions,
        representedIdentity: "none",
        data: reportData(taken, form),
      },
      reportBodySchema,
      signal,
    );
    const body = generated.body.trim();
    if (body === "") throw new Error("Nothing was written");
    await entities.createEntity({
      entity: {
        id: report,
        entityType: "quiz-report",
        visibility: "restricted",
        content: body,
        metadata: quizReportMetadata({
          quiz: taken.quiz,
          ...(taken.quizTitle && { quizTitle: taken.quizTitle }),
          result: id,
          ...(taken.language && { language: taken.language }),
          writtenAt: new Date().toISOString(),
        }),
      },
      options: { signal, conditionalWrite: { expectedRevision: null } },
    });
    return body;
  };

  /** Email the report to its taker: sent, or refused for good. A fault on
   * the way says nothing of the outcome, so the job is tried again; the
   * transport sends one message per key. */
  const send = async (
    id: string,
    taken: QuizResultFrontmatter,
    email: string,
    body: string,
  ): Promise<"sent" | "failed"> => {
    // A taker's answer goes to the brain's public contact, when it has one.
    const owner = contactEmailOf(runtime.identity.getProfile());
    const result = await runtime.messaging.request(notificationsSendContract, {
      recipient: { type: "email", address: email },
      ...(owner && { replyTo: owner }),
      title: taken.quizTitle ?? taken.quiz,
      // The report as written, for a reader without HTML, and rendered.
      body,
      html: reportHtml(
        taken,
        body,
        runtime.identity.getProfile().name,
        runtime.siteUrl,
      ),
      sensitivity: "secret",
      idempotencyKey: `quiz-report:${id}`,
    });
    if (result.status === "unavailable") return "failed";
    if (result.status === "failed") throw new Error("Mail unconfirmed");
    return result.data.status === "sent" ? "sent" : "failed";
  };

  /** Say on the result where its report stands; retried on a concurrent
   * edit, such as its alert settling or the owner marking it done. */
  const settle = async (
    id: string,
    state: QuizReportState,
    signal: AbortSignal = new AbortController().signal,
    attempts = 4,
  ): Promise<void> => {
    if (attempts === 0) throw new Error("Quiz result unavailable");
    signal.throwIfAborted();
    const result = await resultOf(id);
    if (!result) return;
    const taken = quizResultAdapter.parseContent(result.content).frontmatter;
    if (taken.report === state) return;
    const updated = await entities.updateEntity({
      entity: {
        ...result,
        content: quizResultAdapter.createContent({ ...taken, report: state }),
        metadata: quizResultMetadataSchema.parse({
          ...result.metadata,
          report: state,
        }),
      },
      options: { expectedContentHash: result.contentHash, signal },
    });
    if (updated.skipped) await settle(id, state, signal, attempts - 1);
  };

  const report = async (
    id: string,
    signal: AbortSignal,
  ): Promise<QuizReportState | "none"> => {
    const result = await resultOf(id);
    if (!result) return "none";
    const taken = quizResultAdapter.parseContent(result.content).frontmatter;
    if (taken.report !== "pending") return taken.report ?? "none";
    const body = await written(id, taken, signal);
    if (body === undefined) return "pending";
    const state = taken.email
      ? await send(id, taken, taken.email, body)
      : "written";
    await settle(id, state, signal);
    return state;
  };

  const enqueue = async (quiz: string, id: string): Promise<void> => {
    await runtime.jobs.enqueue({
      type: REPORT,
      data: { id },
      toolContext: null,
      options: {
        source: quiz,
        metadata: { operationType: "content_operations", silent: true },
        deduplication: "skip",
        deduplicationKey: `${quiz}-report:${id}`,
        maxRetries: REPORT_ATTEMPTS,
      },
    });
  };

  /** A result taken before its quiz asked for a report, or whose report
   * the mail refused, can still have one sent: when the quiz asks for one
   * now. Its taker left an address, or it would be no Inbox item. */
  const wanting = async (
    results: readonly QuizResult[],
  ): Promise<QuizResult[]> => {
    const asks = new Map<string, Promise<boolean>>();
    const checked = await Promise.all(
      results.map(async (result) => {
        const taken = quizResultAdapter.parseContent(
          result.content,
        ).frontmatter;
        if (taken.report !== undefined && taken.report !== "failed")
          return undefined;
        const asked =
          asks.get(taken.quiz) ??
          quizOf(taken).then(
            (form) => form?.report !== undefined,
            () => false,
          );
        asks.set(taken.quiz, asked);
        return (await asked) ? result : undefined;
      }),
    );
    return checked.flatMap((result) => (result ? [result] : []));
  };

  return {
    inbox: {
      offered: async (results) =>
        new Map(
          (await wanting(results)).map((result) => [result.id, [SEND_REPORT]]),
        ),
      take: async (result, actionId): Promise<boolean> => {
        if (actionId !== SEND_REPORT.id) return false;
        if ((await wanting([result])).length === 0) return false;
        await settle(result.id, "pending");
        await enqueue(result.metadata.quiz, result.id);
        return true;
      },
    },
    stored: async (form, id): Promise<void> => {
      if (form.report) await enqueue(form.id, id);
    },
    maintain: async (signal): Promise<void> => {
      const owed = await entities.listEntities(
        {
          entityType: "quiz-result",
          options: {
            limit: 1000,
            filter: {
              visibilityScope: scope,
              metadata: { report: "pending" },
            },
          },
        },
        quizResultSchema,
      );
      signal.throwIfAborted();
      await Promise.all(
        owed.map((result) => enqueue(result.metadata.quiz, result.id)),
      );
    },
    jobs: [
      firstPartyJobHandler({
        type: REPORT,
        input: reportJobSchema,
        executionTimeoutMs: REPORT_TIMEOUT_MS,
        process: async ({ input, signal }) => {
          try {
            return { report: await report(input.id, signal) };
          } catch {
            // A failure may quote what was answered: the queue's record of
            // it never does.
            signal.throwIfAborted();
            throw new Error("Quiz report unavailable");
          }
        },
      }),
    ],
  };
}
