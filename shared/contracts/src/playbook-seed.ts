import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type PlaybookSeedSchema = z.ZodObject<
  {
    id: z.ZodString;
    markdown: z.ZodString;
    shipped: z.ZodOptional<z.ZodArray<z.ZodString>>;
  },
  z.core.$strict
>;

const playbookSeedSchema: PlaybookSeedSchema = z
  .object({
    id: z.string().min(1),
    markdown: z.string().min(1),
    /**
     * Fingerprints of the versions this package has shipped. A stored guide
     * that is still one of them is nobody's own, and becomes this version.
     */
    shipped: z.array(z.string().min(1)).optional(),
  })
  .strict();

type PlaybookSeedResultSchema = z.ZodObject<{
  created: z.ZodBoolean;
  updated: z.ZodBoolean;
}>;

const playbookSeedResultSchema: PlaybookSeedResultSchema = z.object({
  created: z.boolean(),
  updated: z.boolean(),
});

/**
 * A package plants a playbook it bundles, as onboarding plants its guides.
 * The playbook type's steward creates it where no playbook with that id
 * exists at any visibility, and brings an earlier shipped version up to date.
 * It never overwrites what an owner wrote.
 */
export const playbookSeedContract: BusContract<
  PlaybookSeedSchema,
  PlaybookSeedResultSchema,
  "request"
> = defineBusContract({
  channel: "playbooks:seed",
  request: playbookSeedSchema,
  response: playbookSeedResultSchema,
  delivery: "request",
});

export type PlaybookSeed = z.output<typeof playbookSeedSchema>;
export type PlaybookSeedResult = z.output<typeof playbookSeedResultSchema>;
