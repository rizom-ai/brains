import { z } from "@brains/utils/zod";

export const dashboardAppearancePath = "/api/console/appearance";
export const dashboardAccents = [
  "vermilion",
  "pine",
  "ocean",
  "plum",
  "ochre",
] as const;
export const dashboardIntroductionLimit = 280;
const image = z.string().min(1).max(512).nullable();

export const dashboardFeatureKinds = [
  "works",
  "questions",
  "topics",
  "skills",
  "peers",
] as const;
export type DashboardFeatureKind = (typeof dashboardFeatureKinds)[number];
const featureKind: z.ZodEnum<{ [K in DashboardFeatureKind]: K }> = z.enum(
  dashboardFeatureKinds,
);
const featured: z.ZodRecord<typeof featureKind & z.core.$partial, z.ZodString> =
  z.partialRecord(featureKind, z.string().min(1).max(512));
const choice: z.ZodObject<{
  kind: typeof featureKind;
  id: z.ZodString;
  title: z.ZodString;
}> = z.object({ kind: featureKind, id: z.string(), title: z.string() });
export type DashboardChoice = z.output<typeof choice>;

/** Only references to public records. Never CSS, HTML or remote URLs. */
export const dashboardAppearanceSchema: z.ZodObject<
  {
    revision: z.ZodNumber;
    accent: z.ZodEnum<{ [K in (typeof dashboardAccents)[number]]: K }>;
    introduction: z.ZodString;
    logoId: z.ZodNullable<z.ZodString>;
    coverId: z.ZodNullable<z.ZodString>;
    featured: z.ZodOptional<typeof featured>;
  },
  z.core.$strict
> = z.strictObject({
  revision: z.number().int().nonnegative(),
  accent: z.enum(dashboardAccents),
  introduction: z.string().max(dashboardIntroductionLimit),
  logoId: image,
  coverId: image,
  featured: featured.optional(),
});
export type DashboardAppearance = z.output<typeof dashboardAppearanceSchema>;
export const defaultDashboardAppearance: DashboardAppearance = {
  revision: 0,
  accent: "vermilion",
  introduction: "",
  logoId: null,
  coverId: null,
};

export const dashboardAppearanceViewSchema: z.ZodObject<{
  appearance: typeof dashboardAppearanceSchema;
  choices: z.ZodArray<typeof choice>;
  title: z.ZodString;
  description: z.ZodString;
  href: z.ZodString;
}> = z.object({
  appearance: dashboardAppearanceSchema,
  choices: z.array(choice),
  title: z.string(),
  description: z.string(),
  href: z.string().regex(/^\/(?![/\\])/),
});
export type DashboardAppearanceView = z.output<
  typeof dashboardAppearanceViewSchema
>;
