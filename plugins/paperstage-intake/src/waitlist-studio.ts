import {
  analytics,
  defineRead,
  defineServicePlugin,
  defineStudioWorkspace,
  z,
  type ReadDefinition,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { countWaitlist } from "./waitlist";

type CountSchema = z.ZodObject<{
  waiting: z.ZodNumber;
  onNewsletter: z.ZodNumber;
  pending: z.ZodNumber;
}>;

const countSchema: CountSchema = z.object({
  waiting: z.number().int(),
  onNewsletter: z.number().int(),
  pending: z.number().int(),
});

/**
 * The paid waitlist, for the owner: how many left their address on the
 * Pricing page, and how many of them the newsletter has. Counts only; the
 * addresses stay in the brain for the one mail.
 */
export const paidWaitlistWorkspace: ReturnType<
  typeof defineStudioWorkspace<"paid-waitlist", typeof countSchema, []>
> = defineStudioWorkspace({
  id: "paid-waitlist",
  label: "Paid waitlist",
  priority: 70,
  permission: "admin",
  section: "publish",
  // The agent reads the counts through the declared read, not Studio.
  agent: false,
  data: countSchema,
  actions: [],
  view: ({ data }) => ({
    kicker: "Paperstage",
    title: "Paid waitlist",
    description:
      "People who asked on the Pricing page to hear when the paid plan opens. Each is also added to the newsletter; without a newsletter the addition waits until one is set up.",
    blocks: [
      {
        type: "stats" as const,
        id: "paid-waitlist-count",
        items: [
          {
            label: "Waiting",
            value: String(data.waiting),
            caption: "Addresses on the list",
          },
          {
            label: "On the newsletter",
            value: String(data.onNewsletter),
            caption: "Added to the newsletter's list",
          },
          {
            label: "Not added yet",
            value: String(data.pending),
            caption: "Waiting for a newsletter",
          },
        ],
      },
    ],
  }),
});

/** The paid waitlist's counts, for the owner. */
export const paidWaitlistCounts: ReadDefinition<
  "counts",
  z.ZodObject<Record<never, never>>,
  CountSchema
> = defineRead({
  name: "counts",
  description:
    "Read Paperstage's paid waitlist in counts only: how many left their address on the Pricing page, how many of them the newsletter has, and how many are still pending. The addresses stay in the brain.",
  permission: "admin",
  input: z.object({}),
  output: countSchema,
});

const waitlistConfigSchema: z.ZodObject<
  { asReport: z.ZodOptional<z.ZodBoolean> },
  z.core.$strict
> = z.strictObject({ asReport: z.boolean().optional() });

/**
 * The paid waitlist's page in Studio, installed with the try-it page, which
 * keeps the list. Reading it needs no newsletter.
 */
export function createPaperstageWaitlistPackage(): ServicePackageDefinition<
  typeof waitlistConfigSchema
> {
  return defineServicePlugin(
    {
      id: "paperstage-waitlist",
      config: waitlistConfigSchema,
    },
    {
      operations: (context) => {
        const { classRuntimeState } = serviceRuntime(context);
        const counts = paidWaitlistCounts.bind(context, () =>
          countWaitlist(classRuntimeState),
        );
        return [
          context.config.asReport
            ? analytics.report("paperstage-waitlist", counts)
            : counts,
        ];
      },
      studioWorkspaces: (context) => {
        const { classRuntimeState } = serviceRuntime(context);
        return [
          paidWaitlistWorkspace.bind(context, {
            load: () => countWaitlist(classRuntimeState),
            actions: [],
          }),
        ];
      },
    },
  );
}
