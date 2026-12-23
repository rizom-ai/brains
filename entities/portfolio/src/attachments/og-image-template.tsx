import type { JSX } from "react";
import { z } from "@brains/utils/zod";
import { OgCard } from "@rizom/brain-ui/internal";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/presentation";

export const CASE_STUDY_OG_IMAGE_ATTACHMENT_TYPE = "og-image";
export const CASE_STUDY_OG_IMAGE_TEMPLATE_NAME = "portfolio:og-image";

export const caseStudyOgImageTemplateSchema: z.ZodObject<{
  title: z.ZodString;
  description: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  year: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
  brandLabel: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  coverImageUrl: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}> = z.object({
  title: z.string().min(1),
  description: z.string().nullable().default(null),
  year: z.number().nullable().default(null),
  brandLabel: z.string().nullable().default(null),
  coverImageUrl: z.string().nullable().default(null),
});

export type CaseStudyOgImageTemplateData = z.output<
  typeof caseStudyOgImageTemplateSchema
>;

/** What a provider builds; absent fields render as null. */
export type CaseStudyOgImageTemplateInput = z.input<
  typeof caseStudyOgImageTemplateSchema
>;

export const caseStudyOgImageTemplate: Template =
  createTemplate<CaseStudyOgImageTemplateData>({
    name: "og-image",
    description: "Open Graph image for a project",
    schema: caseStudyOgImageTemplateSchema,
    requiredPermission: "public",
    layout: { formats: { image: renderCaseStudyOgImage } },
  });

function renderCaseStudyOgImage(
  data: CaseStudyOgImageTemplateData,
): JSX.Element {
  return (
    <OgCard
      brandLabel={data.brandLabel ?? data.title}
      eyebrow="Project"
      title={data.title}
      subtitle={data.description ?? undefined}
      tag={data.year ?? undefined}
    />
  );
}
