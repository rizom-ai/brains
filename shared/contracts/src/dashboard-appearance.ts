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

/** Only IDs from the public image library. Never CSS, HTML or remote URLs. */
export const dashboardAppearanceSchema: z.ZodObject<
  {
    revision: z.ZodNumber;
    accent: z.ZodEnum<{ [K in (typeof dashboardAccents)[number]]: K }>;
    introduction: z.ZodString;
    logoId: z.ZodNullable<z.ZodString>;
    coverId: z.ZodNullable<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  revision: z.number().int().nonnegative(),
  accent: z.enum(dashboardAccents),
  introduction: z.string().max(dashboardIntroductionLimit),
  logoId: image,
  coverId: image,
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
  title: z.ZodString;
  description: z.ZodString;
  href: z.ZodString;
}> = z.object({
  appearance: dashboardAppearanceSchema,
  title: z.string(),
  description: z.string(),
  href: z.string().regex(/^\/(?![/\\])/),
});
export type DashboardAppearanceView = z.output<
  typeof dashboardAppearanceViewSchema
>;
