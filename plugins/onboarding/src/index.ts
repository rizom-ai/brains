import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  lifecycleStarterRegistrationContract,
  playbookSeedContract,
  type LifecycleStarterRegistration,
} from "@brains/contracts";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  serviceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { isNotFoundError } from "@brains/utils/predicates";
import shippedGuides from "../content/shipped-guides.json";

const onboardingConfigSchema: z.ZodObject<
  { enabled: z.ZodDefault<z.ZodBoolean> },
  z.core.$strict
> = z
  .object({
    enabled: z.boolean().default(false),
  })
  .strict();

export type OnboardingConfig = z.output<typeof onboardingConfigSchema>;
export type OnboardingConfigInput = z.input<typeof onboardingConfigSchema>;

const starter: LifecycleStarterRegistration = {
  id: "onboarding",
  trigger: "first-admin-web-chat",
  playbookId: "onboarding",
  once: true,
  starterText: "Try it with one idea",
  description: "Save a thought and turn it into something you can use.",
  starterPrompt: "Start playbook onboarding.",
};

async function readBundledPlaybook(fileName: string): Promise<string> {
  try {
    return await readFile(
      join(import.meta.dir, "..", "content", "playbook", fileName),
      "utf8",
    );
  } catch (error) {
    if (!isNotFoundError(error)) throw error;
  }

  return readFile(join(import.meta.dir, "onboarding", fileName), "utf8");
}

/**
 * Seed one guided first experience and register its admin chat starter.
 */
const onboardingPackage: ServicePackageDefinition<
  typeof onboardingConfigSchema
> = defineServicePlugin(
  { id: "onboarding", config: onboardingConfigSchema },
  {
    subscriptions: (context) => {
      if (!context.config.enabled) return [];
      const { messaging } = context;
      const runtime = serviceRuntime(context);

      // Import the owner's guide first. The seed never overwrites one they wrote.
      runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
        const seeded = await messaging.request(playbookSeedContract, {
          id: starter.playbookId,
          markdown: await readBundledPlaybook("onboarding.md"),
          shipped: shippedGuides.onboarding,
        });
        if (seeded.status !== "answered") {
          throw new Error(
            `Bundled playbook "${starter.playbookId}" was not seeded: ${seeded.status === "failed" ? seeded.error.message : "no playbook plugin answers"}`,
          );
        }
      });

      runtime.ready(async () => {
        await messaging.request(lifecycleStarterRegistrationContract, starter);
      });
      return [];
    },
  },
);

export default onboardingPackage;
