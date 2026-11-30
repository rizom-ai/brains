import {
  formLanguages,
  localizeForm,
  parseFormMarkdown,
  type FormDefinition,
  type FormPackageExtension,
} from "@brains/forms";
import { createTemplate } from "@brains/sdk/internal/presentation";
import {
  classEntityServiceOf,
  firstPartyJobHandler,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { quizResultAdapter } from "./entity/adapter";
import { quizReportMetadata, quizReportSchema } from "./entity/report-schema";
import { quizResultSchema, type QuizResultFrontmatter } from "./entity/schema";

/** The report job and its template, under the quiz service's id. */
const REPORT = "report";
/** A model call with a long answer, beyond the queue's default. */
const REPORT_TIMEOUT_MS = 5 * 60 * 1000;
const REPORT_ATTEMPTS = 3;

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
    basePrompt: `You write the report for one person's quiz result, for the quiz's owner to review and send.

The context data holds the quiz's title, each result the taker was shown, and every question with the answer they chose. The instructions are the owner's own method for the report: follow them for what the report covers, how each result is read, and its tone.

Use only the results and answers given. Never invent a score, a result or an answer, and never work the results out again. When the instructions ask for something the data does not hold, leave it out rather than guess.

Write the report as markdown, in the language the quiz was taken in. Return only the required structured JSON.`,
  });

/** What the model is given of a result: what was asked, answered and
 * shown, never who took it. */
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
    answers: taken.answers.map((answer) => ({
      question: answer.label,
      answer: answer.value,
    })),
  };
}

/**
 * Reports, for the quizzes that ask for one: a stored result of such a quiz
 * queues its report, and the job writes it from the result and the quiz's
 * instructions as a `quiz-report` filed under its quiz. A result whose
 * report exists, whose quiz asks for none, or that its owner deleted is
 * left alone, so a job that runs again writes nothing twice.
 */
export function quizReports(runtime: ServiceRuntime): FormPackageExtension {
  runtime.template(REPORT, quizReportTemplate);
  const entities = classEntityServiceOf(runtime);
  const scope = internalFullScope("quiz report writing");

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

  const write = async (id: string, signal: AbortSignal): Promise<boolean> => {
    const result = await entities.getEntity(
      { entityType: "quiz-result", id, visibilityScope: scope },
      quizResultSchema,
    );
    if (!result) return false;
    const report = quizReportId(id);
    const written = await entities.getEntity(
      { entityType: "quiz-report", id: report, visibilityScope: scope },
      quizReportSchema,
    );
    if (written) return false;
    const taken = quizResultAdapter.parseContent(result.content).frontmatter;
    const form = await quizOf(taken);
    if (!form?.report) return false;
    const { body } = await runtime.ai.generate(
      {
        templateName: `${runtime.pluginId}:${REPORT}`,
        prompt: form.report.instructions,
        representedIdentity: "none",
        data: reportData(taken, form),
      },
      reportBodySchema,
      signal,
    );
    if (body.trim() === "") throw new Error("Nothing was written");
    await entities.createEntity({
      entity: {
        id: report,
        entityType: "quiz-report",
        visibility: "restricted",
        content: body.trim(),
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
    return true;
  };

  return {
    stored: async (form, id): Promise<void> => {
      if (!form.report) return;
      await runtime.jobs.enqueue({
        type: REPORT,
        data: { id },
        toolContext: null,
        options: {
          source: form.id,
          metadata: { operationType: "content_operations", silent: true },
          deduplication: "skip",
          deduplicationKey: `${form.id}-report:${id}`,
          maxRetries: REPORT_ATTEMPTS,
        },
      });
    },
    jobs: [
      firstPartyJobHandler({
        type: REPORT,
        input: reportJobSchema,
        executionTimeoutMs: REPORT_TIMEOUT_MS,
        process: async ({ input, signal }) => {
          try {
            return { written: await write(input.id, signal) };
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
