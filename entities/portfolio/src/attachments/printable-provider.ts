import {
  createPrintableProvider,
  preferredSlug,
  type PrintableProviderFactory,
} from "@brains/media-page-composer";
import type { CaseStudy } from "../schemas/case-study";
import { caseStudySchema } from "../schemas/case-study";
import {
  CASE_STUDY_PRINTABLE_ATTACHMENT_TYPE,
  CASE_STUDY_PRINTABLE_TEMPLATE_NAME,
  type CaseStudyPrintableTemplateInput,
} from "./printable-template";

export const createCaseStudyPrintableProvider: PrintableProviderFactory =
  createPrintableProvider<CaseStudy, CaseStudyPrintableTemplateInput>({
    sourceEntityType: "case-study",
    entitySchema: caseStudySchema,
    attachmentType: CASE_STUDY_PRINTABLE_ATTACHMENT_TYPE,
    templateName: CASE_STUDY_PRINTABLE_TEMPLATE_NAME,
    themeMode: "light",
    buildContent: async (caseStudy, helpers) => {
      // A project reads back as its body, its frontmatter its metadata.
      const parsed = caseStudy.metadata;
      const content = caseStudy.content;
      const coverImageUrl = await helpers.resolveImageDataUrl(
        parsed.coverImageId,
      );

      return {
        title: parsed.title,
        body: content,
        ...(parsed.description ? { description: parsed.description } : {}),
        year: parsed.year,
        ...(parsed.publishedAt ? { publishedAt: parsed.publishedAt } : {}),
        ...(parsed.url ? { url: parsed.url, canonicalUrl: parsed.url } : {}),
        ...(coverImageUrl ? { coverImageUrl } : {}),
        ...(helpers.brandLabel ? { brandLabel: helpers.brandLabel } : {}),
      };
    },
    pageTitle: (content) => content.title,
    slug: (caseStudy) =>
      preferredSlug(caseStudy.metadata.slug, caseStudy.metadata.title),
  });
