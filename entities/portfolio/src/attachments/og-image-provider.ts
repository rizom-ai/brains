import {
  createOgImageProvider,
  preferredSlug,
  type OgImageProviderFactory,
} from "@brains/media-page-composer";
import type { CaseStudy } from "../schemas/case-study";
import { caseStudySchema } from "../schemas/case-study";
import {
  CASE_STUDY_OG_IMAGE_ATTACHMENT_TYPE,
  CASE_STUDY_OG_IMAGE_TEMPLATE_NAME,
  type CaseStudyOgImageTemplateInput,
} from "./og-image-template";

export const createCaseStudyOgImageProvider: OgImageProviderFactory =
  createOgImageProvider<CaseStudy, CaseStudyOgImageTemplateInput>({
    sourceEntityType: "case-study",
    entitySchema: caseStudySchema,
    attachmentType: CASE_STUDY_OG_IMAGE_ATTACHMENT_TYPE,
    templateName: CASE_STUDY_OG_IMAGE_TEMPLATE_NAME,
    themeMode: "light",
    buildContent: async (caseStudy, helpers) => {
      // A project reads back as its body, its frontmatter its metadata.
      const parsed = caseStudy.metadata;
      const coverImageUrl = await helpers.resolveImageDataUrl(
        parsed.coverImageId,
      );

      return {
        title: parsed.title,
        ...(parsed.description ? { description: parsed.description } : {}),
        year: parsed.year,
        ...(coverImageUrl ? { coverImageUrl } : {}),
        ...(helpers.brandLabel ? { brandLabel: helpers.brandLabel } : {}),
      };
    },
    pageTitle: (content) => content.title,
    slug: (caseStudy) =>
      preferredSlug(caseStudy.metadata.slug, caseStudy.metadata.title),
  });
