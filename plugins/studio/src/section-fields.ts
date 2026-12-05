import {
  sitePageTextsContract,
  siteSectionOfTextContract,
} from "@brains/contracts";
import {
  generateMarkdownWithFrontmatter,
  type GetEntityRequest,
} from "@brains/sdk/internal/entity-runtime";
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

/** The default language's text of a section, beside a translation of it. */
export interface SectionReference {
  /** The language it is written in, as the site declares it. */
  language: string;
  values: Record<string, unknown>;
}

/**
 * The default language's text of the section a site text in another
 * language is the copy of, as its fields, shown beside the translation for
 * reference and never filling it in (docs/plans/site-copy-in-the-brain.md).
 * None for a text in the default language, and none while the default
 * language has no readable text of its section.
 */
export async function sectionReference(
  context: StudioContext,
  entity: { entityType: string; id: string },
  visibilityScope: GetEntityRequest["visibilityScope"],
): Promise<SectionReference | undefined> {
  if (entity.entityType !== SITE_TEXT_TYPE) return undefined;
  const section = await context.messaging.request(siteSectionOfTextContract, {
    id: entity.id,
  });
  if (
    section.status !== "answered" ||
    !section.data ||
    section.data.original === entity.id
  )
    return undefined;
  const { template, original } = section.data;
  const [source, originalSection] = await Promise.all([
    context.entityService.getEntityRaw({
      entityType: SITE_TEXT_TYPE,
      id: original,
      visibilityScope,
      source: true,
    }),
    context.messaging.request(siteSectionOfTextContract, { id: original }),
  ]);
  const fields = context.templateFields(template);
  if (!source || !fields) return undefined;
  try {
    return {
      language:
        (originalSection.status === "answered"
          ? originalSection.data?.language
          : undefined) ?? "Original",
      values: fields.read(
        splitEntityContent(SITE_TEXT_TYPE, source.content, context).body,
      ),
    };
  } catch {
    // A default text that does not fit its section has nothing to show.
    return undefined;
  }
}

/** The texts a page still lacks in a language other than the default. */
export interface PageTexts {
  /** The language, as the site declares it. */
  language: string;
  /** How many sections of the page take a text. */
  total: number;
  /** The sections without a text yet, in the page's order. */
  missing: string[];
}

/**
 * The texts a page of site texts lacks in its language, for the folder that
 * holds them (`zh-tw/contact`): a page is built in a language other than
 * the default only once every section has its text there. None for the
 * default language, whose sections show their design's default, and none
 * for a folder that is no page.
 */
export async function pageTextsOf(
  context: StudioContext,
  entityType: string,
  prefix: readonly string[] | null,
  visibilityScope: GetEntityRequest["visibilityScope"],
): Promise<PageTexts | undefined> {
  if (entityType !== SITE_TEXT_TYPE || !prefix?.length) return undefined;
  const page = await context.messaging.request(sitePageTextsContract, {
    page: prefix.join(":"),
  });
  if (page.status !== "answered" || !page.data || page.data.isDefault)
    return undefined;
  const { language, texts } = page.data;
  const kept = await Promise.all(
    texts.map(
      async (id) =>
        (await context.entityService.getEntityRaw({
          entityType: SITE_TEXT_TYPE,
          id,
          visibilityScope,
        })) !== null,
    ),
  );
  return {
    language: language ?? "",
    total: texts.length,
    missing: texts
      .filter((_, index) => !kept[index])
      .map((id) => id.slice(id.lastIndexOf(":") + 1)),
  };
}
