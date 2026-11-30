import { defineFormPackage } from "@brains/forms";
import type { ServicePackageDefinition } from "@brains/sdk/services";
import type { quizPluginConfigSchema } from "./config";
import { quizReportEntity } from "./entity/quiz-report-entity";
import { quizResultEntity } from "./entity/quiz-result-entity";
import type { QuizResult } from "./entity/schema";
import { quizReports } from "./report";
import { quizResultTarget } from "./target";

/** Quizzes defined in the brain's content, on the forms engine; each one
 * taken is a `quiz-result` record, and a quiz that asks for a report has a
 * `quiz-report` written from each. */
export function createQuizPackage(): ServicePackageDefinition<
  typeof quizPluginConfigSchema
> {
  return defineFormPackage<QuizResult>({
    id: "quiz",
    label: "Quiz",
    entity: quizResultEntity,
    entities: [quizReportEntity],
    extend: quizReports,
    target: quizResultTarget,
    forms: [],
  });
}
