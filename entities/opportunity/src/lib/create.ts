import type {
  EntityCreateContext,
  EntityCreateResolution,
  EntityCreateRouting,
} from "@brains/sdk/entities";
import { slugify } from "@brains/utils/string-utils";
import type { opportunity } from "../opportunity";
import {
  opportunityKindSchema,
  opportunityMetadataSchema,
  opportunityRuleViolations,
} from "../schemas/opportunity";

type OpportunityDefinition = typeof opportunity;
type Resolution = EntityCreateResolution<OpportunityDefinition["metadata"]>;

/**
 * What a create request means: one record per opportunity, restricted, with
 * the fields the caller states, the brain's applicant when none is named,
 * and `watch` when no status is. A title already held returns that record.
 */
async function resolveOpportunity(
  context: EntityCreateContext,
  definition: OpportunityDefinition,
  defaultApplicant: string,
): Promise<Resolution> {
  const { input } = context;
  if (input.visibility !== "restricted") {
    return {
      refuse:
        'Opportunities are restricted: create it again with visibility "restricted".',
    };
  }
  const title = (input.title ?? input.prompt ?? "").trim();
  if (!title) return { refuse: "Name the opportunity: pass a title." };
  const fields = input.fields ?? {};
  if (fields["kind"] === undefined) {
    return {
      refuse: `Name the opportunity's kind in fields.kind, one of: ${opportunityKindSchema.options.join(", ")}.`,
    };
  }
  const parsed = opportunityMetadataSchema.safeParse({
    status: "watch",
    applicant: defaultApplicant,
    ...fields,
    title,
  });
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "fields"}: ${issue.message}`,
    );
    return { refuse: `The opportunity was not saved: ${problems.join("; ")}.` };
  }
  const violations = opportunityRuleViolations(parsed.data);
  if (violations.length > 0) {
    return {
      refuse: `The opportunity was not saved: ${violations.join("; ")}.`,
    };
  }
  const id = slugify(title);
  if (await context.entities.get(definition, id)) return { existing: { id } };
  return {
    create: { id, content: input.content ?? "", metadata: parsed.data },
  };
}

/** Prompts and written content reach the same resolution; uploads do not. */
export function opportunityCreateRoutes(
  definition: OpportunityDefinition,
  defaultApplicant: string,
): EntityCreateRouting<OpportunityDefinition["metadata"]> {
  const route = {
    resolve: (context: EntityCreateContext): Promise<Resolution> =>
      resolveOpportunity(context, definition, defaultApplicant),
  };
  return {
    fromPrompt: route,
    fromContent: route,
    fromUpload: {
      reject:
        "An opportunity is written, not uploaded: keep the file as a document and link it in applications.",
    },
  };
}
