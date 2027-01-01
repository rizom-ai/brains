import { isEntityValidationError } from "@brains/sdk/internal/entity-runtime";
import { staysHereRefusalIn } from "@brains/contracts";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { readMetadata } from "@brains/utils/zod-introspect";
import type { StudioContext } from "./studio-context";
import { jsonResponse } from "./editor-response";

function memberIds(value: unknown): Set<string> {
  const ids = new Set<string>();
  if (Array.isArray(value)) {
    for (const person of value) {
      const id = isRecord(person) ? person["id"] : person;
      if (typeof id === "string" && id.startsWith("user:")) ids.add(id);
    }
  }
  return ids;
}

/** The picker is not authority. Check newly assigned local accounts against
 * the same roster; a historical assignee does not prevent an unrelated edit. */
export async function validateAssignments(
  context: StudioContext,
  schema: z.ZodObject<z.ZodRawShape>,
  saved: Record<string, unknown>,
  stored?: Record<string, unknown>,
): Promise<Response | null> {
  let roster: Set<string> | undefined;
  for (const [key, value] of Object.entries(saved)) {
    if (
      !Array.isArray(value) ||
      readMetadata(schema.shape[key])?.["studioWidget"] !== "members"
    )
      continue;
    const existing = memberIds(stored?.[key]);
    for (const id of memberIds(value)) {
      if (existing.has(id)) continue;
      roster ??= new Set(
        (await context.assignableMembers()).map(
          (member) => `user:${member.id}`,
        ),
      );
      if (!roster.has(id))
        return jsonResponse(
          {
            error: "Choose an assignable member.",
            issues: [{ path: [key], message: "Choose an assignable member." }],
          },
          400,
        );
    }
  }
  return null;
}

const validationSchema = z.object({
  issues: z.array(
    z.object({
      path: z.array(z.union([z.string(), z.number()])).default([]),
      message: z.string(),
    }),
  ),
});

/** Schema failures and cross-entity persist failures share the field-error UI.
 * A write refused to keep a public entry on the site says why in its words.
 * `named` is the box a new entry's id was typed in, for what is wrong with it. */
export function editorValidationResponse(
  error: unknown,
  named?: "segment",
): Response | undefined {
  const refusal = staysHereRefusalIn(error);
  if (refusal) return jsonResponse({ error: refusal.publicMessage }, 409);
  if (!isEntityValidationError(error)) return undefined;
  const parsed = validationSchema.safeParse(
    isRecord(error) && Object.hasOwn(error, "originalError")
      ? error["originalError"]
      : error,
  );
  return jsonResponse(
    {
      error: "Invalid entity data",
      issues: (parsed.success ? parsed.data.issues : []).map((issue) =>
        named && issue.path[0] === "id" ? { ...issue, path: [named] } : issue,
      ),
    },
    400,
  );
}

/** Whether a field holds nothing an author entered. */
function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * A frontmatter schema's refusal, for the form. A field left empty is named
 * as required instead of with the validator's type message, which describes
 * the schema rather than what the author has to do.
 */
export function frontmatterIssueResponse(
  error: z.ZodError,
  values: Record<string, unknown>,
): Response {
  return jsonResponse(
    {
      error: "Invalid frontmatter",
      issues: error.issues.map((issue) => {
        const field = issue.path[0];
        return issue.path.length === 1 &&
          typeof field === "string" &&
          isEmptyValue(values[field])
          ? { ...issue, message: "Required." }
          : issue;
      }),
    },
    400,
  );
}
