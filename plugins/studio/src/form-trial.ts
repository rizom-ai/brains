import { formTrialContract, formTrialRequestSchema } from "@brains/contracts";
import { jsonResponse } from "./editor-response";
import type { StudioContext } from "./studio-context";

/**
 * A form's trial in the editor (docs/plans/form-editor-as-the-test.md):
 * the draft and the answers chosen for it, scored by the package that
 * serves the form's target, as the site scores a submission. Nothing is
 * saved or sent.
 */
export async function handleFormTrial(
  context: StudioContext,
  request: Request,
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "The trial needs a form and answers" }, 400);
  }
  const parsed = formTrialRequestSchema.safeParse(body);
  if (!parsed.success)
    return jsonResponse({ error: "The trial needs a form and answers" }, 400);
  const gathered = await context.messaging.gather(
    formTrialContract,
    parsed.data,
  );
  const answer =
    gathered.status === "answered"
      ? gathered.answers.find((candidate) => candidate.status !== "elsewhere")
      : undefined;
  if (!answer) {
    const target = parsed.data.form["target"];
    return jsonResponse(
      {
        error: `No forms package on this brain takes submissions of ${typeof target === "string" && target ? `"${target}"` : "this form"}, so it cannot be tried here.`,
      },
      404,
    );
  }
  return jsonResponse(answer);
}
