import type { FormTrialRequest, FormTrialResponse } from "@brains/contracts";
import { formDefinitionSchema } from "./definition";
import { scoreForm } from "./score";

/**
 * A draft form scored as the site scores a submission, for an editor's
 * trial: answered by the package that serves the form's target, refused
 * with the rules the draft breaks when the site could not run it. The draft
 * is a form as Studio holds it, so it carries no id of its own and may
 * carry the entry's visibility beside its fields.
 */
export function trialOf(
  targetType: string,
  request: FormTrialRequest,
): FormTrialResponse {
  if (request.form["target"] !== targetType) return { status: "elsewhere" };
  const { visibility: _entryVisibility, ...form } = request.form;
  const parsed = formDefinitionSchema.safeParse({ id: "trial", ...form });
  if (!parsed.success)
    return {
      status: "invalid",
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.filter(
          (segment): segment is string | number =>
            typeof segment === "string" || typeof segment === "number",
        ),
        message: issue.message,
      })),
    };
  return { status: "scored", ...scoreForm(parsed.data, request.answers) };
}
