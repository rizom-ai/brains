import { z } from "@brains/sdk/entities";

const text = z.string().trim().min(1);
const labels = z.array(text).min(1);
const maturities = ["draft", "pilot", "ready", "retired"] as const;
type Maturity = (typeof maturities)[number];

/** Flat, editable frontmatter. Neither maturity nor intended audience grants access. */
export const methodMetadataSchema: z.ZodObject<{
  title: z.ZodString;
  purpose: z.ZodString;
  version: z.ZodString;
  maturity: z.ZodEnum<{ [K in Maturity]: K }>;
  steward: z.ZodOptional<z.ZodString>;
  audience: z.ZodOptional<z.ZodArray<z.ZodString>>;
  timeRequired: z.ZodOptional<z.ZodString>;
  outputs: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  title: text,
  purpose: text.meta({ studioWidget: "text", studioColumn: "excerpt" }),
  version: z
    .string()
    .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/u, "Use major.minor, for example 0.1"),
  maturity: z
    .enum(maturities)
    .describe("Stage of development, separate from visibility."),
  steward: text.optional(),
  audience: labels.optional(),
  timeRequired: text.optional(),
  outputs: labels.optional(),
});

export type MethodMetadata = z.output<typeof methodMetadataSchema>;
