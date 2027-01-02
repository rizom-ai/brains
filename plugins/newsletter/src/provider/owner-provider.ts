import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  OwnerConnection,
  serviceRuntime,
  withApiRoutes,
  withTools,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  beforePublishing,
  isPublishNotSent,
  PublishNotSentError,
  publishRefusal,
  publishRefusalReason,
} from "@brains/contracts";
import type { ConnectionDetails } from "@brains/contracts/owner-connection";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { Logger } from "@brains/utils/logger";
import { ButtondownNewsletterProvider } from "./buttondown-provider";
import { ResendNewsletterProvider } from "./resend/resend-provider";
import { confirmRoutes } from "./confirm-route";
import { pictureRoutes } from "./pictures";
import { registerNewsletterProvider } from "./register-provider";
import type { NewsletterSignups } from "./signup";
import {
  signupAdmission,
  subscribeRoute,
  type SignupState,
} from "./subscribe-route";
import { createNewsletterSubscriberTools } from "./tools";
import type { NewsletterDeliveryProvider } from "./contracts";

const key = z.string().trim().min(1).max(512).regex(/^\S+$/);
const audience = {
  segment: z.string().regex(/^[\w-]{1,128}$/),
  sender: z.email(),
};
const input = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("buttondown"), apiKey: key.optional() }),
  z.strictObject({
    provider: z.literal("resend"),
    ...audience,
    apiKey: key.optional(),
  }),
]);
const settings = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("buttondown"), apiKey: key }),
  z.strictObject({ provider: z.literal("resend"), ...audience, apiKey: key }),
]);
const config: z.ZodObject<{ autoSendOnPublish: z.ZodBoolean }> = z.object({
  autoSendOnPublish: z.boolean(),
});
interface State extends SignupState {
  routes: WebRouteDefinition[];
  provider: NewsletterDeliveryProvider;
  signups: NewsletterSignups;
}

/** Resolve at each operation, not at registration: a worker must observe a pause
 * or a key rotation even if the web process has never restarted. */
export function ownerNewsletterPackage(
  fetcher: FetchLike = fetch,
): ServicePackageDefinition<typeof config> {
  const service = defineServicePlugin({
    id: "owner-newsletter",
    config,
    setup: (context): State => {
      const runtime = serviceRuntime(context);
      // Provider clients log response details, which may echo credentials or addresses.
      const log: Logger = {
        child: () => log,
        setUseStderr: () => undefined,
        silly: () => undefined,
        verbose: () => undefined,
        debug: () => undefined,
        info: () => undefined,
        warn: () => runtime.logger.warn("Newsletter provider warning"),
        error: () => runtime.logger.warn("Newsletter provider request failed"),
      };
      const deps = {
        fetch: (
          url: string | URL | Request,
          init?: RequestInit,
        ): Promise<Response> =>
          fetcher(url, {
            ...init,
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          }),
      };
      function provider(
        value: z.output<typeof settings>,
      ): NewsletterDeliveryProvider {
        return value.provider === "buttondown"
          ? new ButtondownNewsletterProvider(
              { apiKey: value.apiKey, doubleOptIn: true },
              log,
              deps,
            )
          : new ResendNewsletterProvider(
              {
                apiKey: value.apiKey,
                from: value.sender,
                segmentId: value.segment,
              },
              log,
              deps,
            );
      }
      const connection = new OwnerConnection(runtime, {
        surface: {
          kind: "connection",
          id: "newsletter",
          title: "Newsletter",
          group: "Publishing",
          description: "Send newsletters through Buttondown or Resend.",
          guidance:
            "Use a separate newsletter key. Buttondown requires subscriber confirmation. Resend needs a verified sender and segment, and the brain's own email, which mails the confirmation. Disconnect before switching providers or lists.",
          afterChange: "Rebuild the site to update signup forms.",
          limit: 1,
          fields: [{ kind: "secret", key: "apiKey", label: "API key" }],
          variants: [
            { id: "buttondown", title: "Buttondown", fields: [] },
            {
              id: "resend",
              title: "Resend",
              fields: [
                {
                  kind: "email",
                  key: "sender",
                  label: "Sender address",
                  prefill: true,
                },
                {
                  kind: "text",
                  key: "segment",
                  label: "Segment ID",
                  fixed: true,
                },
              ],
            },
          ],
        },
        delegated: true,
        schema: settings,
        input,
        prerequisite: context.config.autoSendOnPublish
          ? "The operator enabled automatic sending on post publication."
          : "Automatic sending on post publication is off.",
        describe: (value): ConnectionDetails =>
          value.provider === "buttondown"
            ? {
                identity: "Buttondown · double opt-in",
                values: { provider: value.provider },
              }
            : {
                identity: `Resend · ${value.sender}`,
                values: {
                  provider: value.provider,
                  segment: value.segment,
                  sender: value.sender,
                },
              },
        prepare: async (next, old): Promise<z.output<typeof settings>> => {
          // Never reuse a saved credential against a different provider or list.
          if (
            old &&
            (next.provider !== old.provider ||
              (old.provider === "resend" &&
                next.provider === "resend" &&
                old.segment !== next.segment))
          )
            throw new Error("Disconnect the current list first");
          const value = settings.parse({
            ...next,
            apiKey: next.apiKey ?? old?.apiKey,
          });
          if (value.provider === "resend") {
            const response = await deps.fetch(
              "https://api.resend.com/domains",
              { headers: { Authorization: `Bearer ${value.apiKey}` } },
            );
            if (!response.ok) throw new Error("No domain access");
            const { data } = z
              .object({
                data: z.array(
                  z.object({ name: z.string(), status: z.string() }),
                ),
              })
              .parse(await response.json());
            if (
              !data.some(
                (domain) =>
                  domain.status === "verified" &&
                  domain.name.toLowerCase() ===
                    value.sender.split("@")[1]?.toLowerCase(),
              )
            )
              throw new Error("Unverified domain");
          }
          if (!(await provider(value).validateCredentials()))
            throw new Error("Check the list");
          return value;
        },
      });
      async function active(): Promise<NewsletterDeliveryProvider> {
        const value = await connection.active();
        if (!value) throw publishRefusal("Newsletter delivery is not active");
        return provider(value);
      }
      async function run<T>(
        use: (client: NewsletterDeliveryProvider) => Promise<T>,
        client: () => Promise<NewsletterDeliveryProvider> = active,
      ): Promise<T> {
        const delivery = await client();
        try {
          return await use(delivery);
        } catch (error) {
          const message = "Newsletter provider request failed";
          throw isPublishNotSent(error)
            ? new PublishNotSentError(message, {
                publicMessage: publishRefusalReason(error),
              })
            : new Error(message);
        }
      }
      const live: NewsletterDeliveryProvider = {
        name: "owner-newsletter",
        publish: (...issue) =>
          run(
            (client) => client.publish(...issue),
            () => beforePublishing(active),
          ),
        findPublished: (...issue) =>
          run(
            async (client) =>
              (await client.findPublished?.(...issue)) ?? {
                outcome: "unknown",
              },
          ),
        signupConfirmation: () => run((client) => client.signupConfirmation()),
        createSubscriber: (subscriber) =>
          run((client) => client.createSubscriber(subscriber)),
        isSubscribed: (email) =>
          run(async (client) => (await client.isSubscribed?.(email)) ?? false),
        unsubscribe: (email) => run((client) => client.unsubscribe(email)),
        listSubscribers: (filters) =>
          run((client) => client.listSubscribers(filters)),
        validateCredentials: async () =>
          Boolean(await connection.active()) &&
          run((client) => client.validateCredentials()),
      };
      const signups = registerNewsletterProvider(runtime, live, {
        pluginId: runtime.pluginId,
        signupAction: `/api/${runtime.pluginId}/subscribe`,
        autoSendOnPublish: context.config.autoSendOnPublish,
        available: async () => Boolean(await connection.active()),
      });
      return {
        provider: live,
        signups,
        routes: [
          ...connection.routes(),
          ...confirmRoutes(signups, runtime),
          ...pictureRoutes(runtime),
        ],
        admission: signupAdmission(runtime),
      };
    },
  });
  return withWebRoutes<typeof config, State>(
    withApiRoutes<typeof config, State>(
      withTools<typeof config, State>(service, ({ state }) =>
        createNewsletterSubscriberTools(state.provider, state.signups),
      ),
      ({ state }) => [subscribeRoute(state)],
    ),
    ({ state }) => state.routes,
  );
}
