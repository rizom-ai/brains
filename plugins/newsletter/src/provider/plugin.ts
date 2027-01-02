import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  serviceRuntime,
  withApiRoutes,
  withTools,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { ButtondownNewsletterProvider } from "./buttondown-provider";
import type { ButtondownClientDeps } from "./lib/buttondown-client";
import { pictureRoutes } from "./pictures";
import { registerNewsletterProvider } from "./register-provider";
import type { NewsletterSignups } from "./signup";
import {
  signupAdmission,
  subscribeRoute,
  type SignupState,
} from "./subscribe-route";
import { createNewsletterSubscriberTools } from "./tools";

type ButtondownPluginConfigSchema = z.ZodObject<{
  apiKey: z.ZodOptional<z.ZodString>;
  doubleOptIn: z.ZodDefault<z.ZodBoolean>;
  autoSendOnPublish: z.ZodDefault<z.ZodBoolean>;
}>;

export const buttondownConfigSchema: ButtondownPluginConfigSchema = z.object({
  apiKey: z.string().optional().describe("Buttondown API key"),
  doubleOptIn: z
    .boolean()
    .default(true)
    .describe("Require email confirmation for new subscribers"),
  autoSendOnPublish: z
    .boolean()
    .default(false)
    .describe("Automatically send newsletter when a blog post is published"),
});

export type ButtondownPluginConfig = z.output<typeof buttondownConfigSchema>;
export type ButtondownPluginConfigInput = z.input<
  typeof buttondownConfigSchema
>;

/** What the service holds once set up: no provider without an API key. */
interface ButtondownState extends SignupState {
  readonly provider: ButtondownNewsletterProvider | undefined;
  readonly signups?: NewsletterSignups;
  readonly routes?: WebRouteDefinition[];
}

/**
 * Buttondown newsletter delivery and subscriber integration: with an API
 * key, it publishes newsletters, offers the subscriber tools and the
 * signup route, and adds the signup form to the site's footer.
 */
export function createButtondownPackage(
  deps: ButtondownClientDeps = {},
): ServicePackageDefinition<typeof buttondownConfigSchema> {
  const service = defineServicePlugin({
    id: "buttondown",
    config: buttondownConfigSchema,
    setup: (context): ButtondownState => {
      const { config } = context;
      if (!config.apiKey) return { provider: undefined };
      const runtime = serviceRuntime(context);
      const provider = new ButtondownNewsletterProvider(
        { apiKey: config.apiKey, doubleOptIn: config.doubleOptIn },
        runtime.logger,
        deps,
      );
      const signups = registerNewsletterProvider(runtime, provider, {
        // The id the package installs under, which the slot names.
        pluginId: runtime.pluginId,
        signupAction: `/api/${runtime.pluginId}/subscribe`,
        autoSendOnPublish: config.autoSendOnPublish,
      });
      return {
        provider,
        signups,
        routes: pictureRoutes(runtime),
        admission: signupAdmission(runtime),
      };
    },
  });
  return withWebRoutes<typeof buttondownConfigSchema, ButtondownState>(
    withApiRoutes<typeof buttondownConfigSchema, ButtondownState>(
      withTools<typeof buttondownConfigSchema, ButtondownState>(
        service,
        ({ state }) =>
          state.provider && state.signups
            ? createNewsletterSubscriberTools(state.provider, state.signups)
            : [],
      ),
      ({ config, state }) => (config.apiKey ? [subscribeRoute(state)] : []),
    ),
    ({ state }) => state.routes ?? [],
  );
}
