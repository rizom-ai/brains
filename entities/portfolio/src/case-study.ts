import { caseStudyFrontmatterSchema } from "./schemas/case-study";
import { createTemplate } from "@brains/sdk/internal/presentation";
import { defineEntity, z, type EntityDefinition } from "@brains/sdk/entities";
import {
  restatingMetadata,
  withBodyTemplate,
  withFrontmatterSchema,
} from "@brains/sdk/internal/entity-runtime";
import { paginationInfoSchema } from "@brains/sdk/internal/presentation";
import { caseStudyAtproto } from "./atproto-projection";
import { createCaseStudyOgImageProvider } from "./attachments/og-image-provider";
import {
  CASE_STUDY_OG_IMAGE_ATTACHMENT_TYPE,
  caseStudyOgImageTemplate,
} from "./attachments/og-image-template";
import { createCaseStudyPrintableProvider } from "./attachments/printable-provider";
import {
  CASE_STUDY_PRINTABLE_ATTACHMENT_TYPE,
  caseStudyPrintableTemplate,
} from "./attachments/printable-template";
import { caseStudyGeneration } from "./handlers/generation-handler";
import { caseStudyFromPrompt, caseStudyFromText } from "./lib/create-from-text";
import { caseStudyEvals } from "./lib/eval-handlers";
import {
  caseStudyBodyTemplate,
  caseStudyMarkdown,
} from "./lib/case-study-markdown";
import { caseStudyMetadataSchema } from "./schemas/case-study";
import { caseStudyFromTextTemplate } from "./templates/from-text-template";
import { caseStudyGenerationTemplate } from "./templates/generation-template";
import {
  CaseStudyDetailTemplate,
  type CaseStudyDetailProps,
} from "./templates/case-study-detail";
import {
  CaseStudyListTemplate,
  type CaseStudyListProps,
} from "./templates/case-study-list";
import {
  caseStudyRenderSchema,
  caseStudyViewSchema,
} from "./templates/case-study-view";
import { internalPublishProvider } from "@brains/contracts";

/** The pages once site-builder has filled their projects' link fields. */
const caseStudyListRenderSchema = z.object({
  caseStudies: z.array(caseStudyRenderSchema),
  pageTitle: z.string().nullable().default(null),
  pagination: paginationInfoSchema.nullable(),
  baseUrl: z.string().nullable().default(null),
});

const caseStudyDetailRenderSchema = z.object({
  caseStudy: caseStudyRenderSchema,
  prevCaseStudy: caseStudyRenderSchema.nullable(),
  nextCaseStudy: caseStudyRenderSchema.nullable(),
});

const caseStudyListSchema = z.object({
  caseStudies: z.array(caseStudyViewSchema),
  pageTitle: z.string().nullable().default(null),
  pagination: paginationInfoSchema.nullable(),
  baseUrl: z.string().nullable().default(null),
});

const caseStudyDetailSchema = z.object({
  caseStudy: caseStudyViewSchema,
  prevCaseStudy: caseStudyViewSchema.nullable(),
  nextCaseStudy: caseStudyViewSchema.nullable(),
});

/**
 * A portfolio project or case study: its sections in the body, its
 * frontmatter its metadata. It is written from the writer's text or
 * generated from a prompt naming the year it began, rendered on the site,
 * as a printable and a social card, published by the site itself, and as
 * an ai.rizom.brain.project record. Once stored, its file states its slug,
 * resolved or not, so later writes put it where a stated slug goes, as the
 * project adapter wrote it; the vault scaffolds a new project with its four
 * sections.
 */
export const caseStudy: EntityDefinition<
  "case-study",
  typeof caseStudyMetadataSchema
> = withFrontmatterSchema(
  withBodyTemplate(
    restatingMetadata(
      defineEntity({
        type: "case-study",
        purpose:
          "A portfolio project or case study. Can be rendered as a printable PDF or a social image.",
        metadata: caseStudyMetadataSchema,
        markdown: caseStudyMarkdown,
        config: { projectionSourceRole: "secondary" },
        coverImage: true,
        stub: ({ id, title }) => ({
          content: "",
          metadata: {
            title,
            slug: id,
            authoredSlug: true,
            status: "generating",
            description: "",
            year: new Date().getUTCFullYear(),
          },
        }),
        templates: {
          "case-study-list": createTemplate<
            z.output<typeof caseStudyListSchema>,
            CaseStudyListProps
          >({
            name: "case-study-list",
            description: "Portfolio project list page template",
            schema: caseStudyListSchema,
            dataSourceId: "portfolio:entities",
            requiredPermission: "public",
            layout: {
              component: CaseStudyListTemplate,
              renderSchema: caseStudyListRenderSchema,
            },
          }),
          "case-study-detail": createTemplate<
            z.output<typeof caseStudyDetailSchema>,
            CaseStudyDetailProps
          >({
            name: "case-study-detail",
            description: "Individual project case study template",
            schema: caseStudyDetailSchema,
            dataSourceId: "portfolio:entities",
            requiredPermission: "public",
            layout: {
              component: CaseStudyDetailTemplate,
              renderSchema: caseStudyDetailRenderSchema,
            },
          }),
          generation: caseStudyGenerationTemplate,
          "from-text": caseStudyFromTextTemplate,
          "og-image": caseStudyOgImageTemplate,
          "case-study-printable": caseStudyPrintableTemplate,
        },
        create: {
          fromContent: caseStudyFromText,
          fromPrompt: caseStudyFromPrompt,
        },
        generation: caseStudyGeneration,
        attachments: [
          {
            type: CASE_STUDY_PRINTABLE_ATTACHMENT_TYPE,
            provider: (context) => createCaseStudyPrintableProvider(context),
          },
          {
            type: CASE_STUDY_OG_IMAGE_ATTACHMENT_TYPE,
            provider: (context) => createCaseStudyOgImageProvider(context),
          },
        ],
        // Projects publish to the site itself, so the provider records the
        // outcome and nothing more.
        publish: {
          provider: internalPublishProvider,
        },
        atproto: caseStudyAtproto,
        evals: caseStudyEvals,
      }),
      (stored) => ({ ...stored, authoredSlug: true }),
    ),
    caseStudyBodyTemplate,
  ),
  caseStudyFrontmatterSchema,
);
