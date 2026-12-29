import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { automationPolicySchema } from "@brains/contracts/owner-capability";

type MemoryVisibilityInput = ContentVisibility | "private" | undefined;

export const summaryMemoryVisibilitySchema: z.ZodPipe<
  z.ZodOptional<
    z.ZodUnion<
      readonly [
        z.ZodEnum<{
          public: "public";
          shared: "shared";
          restricted: "restricted";
        }>,
        z.ZodLiteral<"private">,
      ]
    >
  >,
  z.ZodTransform<ContentVisibility, MemoryVisibilityInput>
> = z
  .union([z.enum(["public", "shared", "restricted"]), z.literal("private")])
  .optional()
  .transform((value): ContentVisibility => {
    if (value === undefined || value === "private") return "restricted";
    return value;
  });

export const summaryConfigSchema: z.ZodObject<{
  ownerAutomation: z.ZodOptional<typeof automationPolicySchema>;
  memoryVisibility: typeof summaryMemoryVisibilitySchema;
  captureInsights: z.ZodDefault<z.ZodBoolean>;
  captureComments: z.ZodDefault<z.ZodBoolean>;
}> = z.object({
  ownerAutomation: automationPolicySchema.optional(),
  memoryVisibility: summaryMemoryVisibilitySchema.describe(
    "Visibility applied to the memory the plugin writes: action items, decisions and insights found in channels",
  ),
  captureInsights: z
    .boolean()
    .default(false)
    .describe(
      "Whether insights are picked up from channels beside action items and decisions",
    ),
  captureComments: z
    .boolean()
    .default(false)
    .describe(
      "Whether what people say in a channel about a passage of an entry they linked to is proposed as a comment thread on it, for a person to accept or dismiss",
    ),
});

export type SummaryConfig = z.output<typeof summaryConfigSchema>;
export type SummaryConfigInput = z.input<typeof summaryConfigSchema>;
