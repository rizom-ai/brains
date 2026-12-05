import { siteSectionOfTextContract } from "@brains/contracts";
import { generateMarkdownWithFrontmatter } from "@brains/sdk/internal/entity-runtime";
import type { StoredBodyFields } from "@brains/sdk/internal/service-runtime";
import { splitEntityContent } from "./editor-content";
import type { StudioContext } from "./studio-context";

/** The type of a site's texts, each the copy of one section of a page. */
export const SITE_TEXT_TYPE = "site-content";

/**
 * A site text's fields: those of the section it is the copy of, its text
 * written by the section's template (docs/plans/site-copy-in-the-brain.md).
 * None for a text no page has, and none for one whose text does not fit its
 * section, which is edited as its text until it does.
 */
export async function sectionFields(
  context: StudioContext,
  entity: { entityType: string; id: string; content: string },
): Promise<StoredBodyFields | undefined> {
  if (entity.entityType !== SITE_TEXT_TYPE) return undefined;
  const section = await context.messaging.request(siteSectionOfTextContract, {
    id: entity.id,
  });
  if (section.status !== "answered" || !section.data) return undefined;
  const fields = context.templateFields(section.data.template);
  if (!fields) return undefined;
  const split = (
    document: string,
  ): { frontmatter: Record<string, unknown>; body: string } =>
    splitEntityContent(SITE_TEXT_TYPE, document, context);
  try {
    fields.read(split(entity.content).body);
  } catch {
    return undefined;
  }
  return Object.freeze({
    schema: fields.schema,
    read: (document: string) => fields.read(split(document).body),
    write: (document: string, values: Record<string, unknown>) =>
      generateMarkdownWithFrontmatter(
        fields.write(values),
        split(document).frontmatter,
      ),
  });
}

/**
 * The fields an entry keeps in its body, as Studio edits them beside its
 * header: a site text's section's, or else its type's own.
 */
export async function entryBodyFields(
  context: StudioContext,
  entity: { entityType: string; id: string; content: string },
): Promise<StoredBodyFields | undefined> {
  return (
    (await sectionFields(context, entity)) ??
    context.shapes.bodyFields(entity.entityType)
  );
}
