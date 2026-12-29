import {
  defineServicePlugin,
  deriveConsoleSurfaces,
  instantiatePluginPackageDefinition,
  internalFullScope,
  serviceRuntime,
  withAuthAuthority,
  withTools,
  withWebRoutes,
  type Plugin,
  type RegisteredWebRoute,
  type ServicePackageDefinition,
  type ServiceRuntime,
} from "@brains/plugins";
import { join } from "node:path";
import {
  authIdentityLinkedChannel,
  peopleGroupCreatedChannel,
  authPrincipalResolveContract,
} from "@brains/contracts";
import { notificationsSendContract } from "@brains/contracts";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
  Tool,
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { AUTH_BRAIN_ANCHOR_CONFIG_KINDS } from "@brains/contracts";
import { AuthService } from "./auth-service";
import { PREVIEW_LOGIN_PATH } from "./preview-login";
import {
  BRAIN_SIGN_IN_CALLBACK_PATH,
  BRAIN_SIGN_IN_CLIENT_PATH,
  BRAIN_SIGN_IN_START_PATH,
} from "./brain-sign-in";
import type { AuthRuntimeReplicaOptions } from "./runtime-db";
import {
  DEFAULT_SETUP_TOKEN_TTL_SECONDS,
  type PasskeySetupRequired,
} from "./setup-flow";
import {
  renderOnboardingEmail,
  type OnboardingDetails,
} from "./onboarding-emails";
import {
  CHAT_INTERACTION_ID,
  MCP_INTERACTION_ID,
  STUDIO_INTERACTION_ID,
  studioAiToolsHref,
} from "@brains/contracts";
import packageJson from "../package.json";

const SETUP_URL_TOOL = "auth-service_get_passkey_setup_url";
/** Not a tool: it ends a mailed link, so only the operator can run it. */
const NEW_SETUP_LINK_COMMAND = "brain auth new-setup-link";

/** First-passkey setup email recipient. The email's copy is built in. */
const setupEmailSchema: z.ZodString = z.string().email();

const authRuntimeReplicaSchema: z.ZodObject<
  {
    syncUrl: z.ZodString;
    authToken: z.ZodString;
    syncIntervalMs: z.ZodOptional<z.ZodNumber>;
  },
  z.core.$strict
> = z
  .object({
    /** Private remote libSQL primary URL. */
    syncUrl: z
      .string()
      .url()
      .regex(/^(?:libsql|https):\/\//),
    /** Authentication token for the private remote primary. */
    authToken: z.string().min(1),
    /** Remote-to-local sync cadence in milliseconds. */
    syncIntervalMs: z.number().int().positive().optional(),
  })
  .strict();

// The replica options belong to the runtime database; the config schema must
// accept every value typed by them and yield nothing outside them.
function expectReplicaOptions(
  value: z.output<typeof authRuntimeReplicaSchema>,
): AuthRuntimeReplicaOptions {
  return value;
}
function expectReplicaOptionsInput(
  value: AuthRuntimeReplicaOptions,
): z.input<typeof authRuntimeReplicaSchema> {
  return value;
}
void expectReplicaOptions;
void expectReplicaOptionsInput;

export const authServiceConfigSchema: z.ZodObject<{
  issuer: z.ZodOptional<z.ZodString>;
  anchor: z.ZodDefault<
    z.ZodEnum<{ person: "person"; team: "team"; organization: "organization" }>
  >;
  trustedIssuers: z.ZodDefault<z.ZodArray<z.ZodString>>;
  allowLocalhostIssuers: z.ZodOptional<z.ZodBoolean>;
  storageDir: z.ZodOptional<z.ZodString>;
  replica: z.ZodOptional<typeof authRuntimeReplicaSchema>;
  setupTokenTtlSeconds: z.ZodDefault<z.ZodNumber>;
  setupEmail: z.ZodOptional<typeof setupEmailSchema>;
}> = z.object({
  /** Public issuer origin. Defaults to the brain site URL, then localhost dev. */
  issuer: z.string().optional(),
  /** Config-declared Anchor profile flavor. Team and organization are collective. */
  anchor: z.enum(AUTH_BRAIN_ANCHOR_CONFIG_KINDS).default("person"),
  /** Additional trusted issuer origins, for example a preview host. */
  trustedIssuers: z.array(z.string()).default([]),
  /** Allow localhost/127.0.0.1 request issuers. Defaults to true only for localhost issuers. */
  allowLocalhostIssuers: z.boolean().optional(),
  /** Runtime auth storage directory. Defaults to ./data/auth, outside brain-data/content. */
  storageDir: z.string().optional(),
  /** Private remote libSQL primary for embedded-replica backup and PITR. */
  replica: authRuntimeReplicaSchema.optional(),
  /** First-passkey setup token lifetime in seconds. */
  setupTokenTtlSeconds: z
    .number()
    .int()
    .positive()
    .default(DEFAULT_SETUP_TOKEN_TTL_SECONDS),
  /** Optional first-passkey setup email recipient. */
  setupEmail: setupEmailSchema.optional(),
  /** Deployment secret for encrypted per-account plugin settings. */
});

export type AuthServiceConfig = z.output<typeof authServiceConfigSchema>;
export type AuthServiceConfigInput = z.input<typeof authServiceConfigSchema>;

type PasskeySetupToolData =
  | { status: "setup_required"; setupUrl: string; expiresAt: number }
  | { status: "complete" }
  | { status: "unavailable"; reason: string };

interface PasskeySetupToolResponse {
  success: true;
  data: PasskeySetupToolData;
}

export function resolveAuthStorageDir(configured: string | undefined): string {
  return configured ?? join(".", "data", "auth");
}

/**
 * What onboarding emails say about the brain: its character's purpose, and the
 * chat, Studio and AI tools pages it serves. A page the brain does not serve
 * is left out; AI tools needs both Studio and MCP over HTTP.
 */
async function resolveOnboardingDetails(
  runtime: ServiceRuntime,
): Promise<OnboardingDetails> {
  const purpose = runtime.identity.get().purpose.trim();
  const interactions =
    (await runtime.identity.getAppInfo().catch(() => undefined))
      ?.interactions ?? [];
  const href = (id: string): string | undefined =>
    interactions.find(
      (interaction) =>
        interaction.id === id && interaction.href.startsWith("/"),
    )?.href;
  const chat = href(CHAT_INTERACTION_ID);
  const studio = href(STUDIO_INTERACTION_ID);
  const aiTools =
    studio && href(MCP_INTERACTION_ID) ? studioAiToolsHref(studio) : undefined;
  return {
    ...(purpose ? { purpose } : {}),
    links: {
      ...(chat ? { chat } : {}),
      ...(studio ? { studio } : {}),
      ...(aiTools ? { aiTools } : {}),
    },
  };
}

async function resolveProfileDisplayName(
  runtime: ServiceRuntime,
  profileEntityId: string,
): Promise<string | undefined> {
  if (profileEntityId === "anchor-profile/anchor-profile") {
    const name = runtime.identity.getProfile().name.trim();
    return name && name !== "Unknown" ? name : undefined;
  }

  const separator = profileEntityId.indexOf("/");
  if (separator <= 0 || separator === profileEntityId.length - 1) {
    return undefined;
  }
  const entity = await runtime.entityReads.getEntity({
    entityType: profileEntityId.slice(0, separator),
    id: profileEntityId.slice(separator + 1),
    visibilityScope: internalFullScope("profile display name for auth admin"),
  });
  const name = entity?.metadata["name"];
  return typeof name === "string" ? name : undefined;
}

/** Where a newly registered operator lands: Studio when the brain serves it. */
export function homePathFor(
  routes: readonly Pick<RegisteredWebRoute, "fullPath" | "definition">[],
): string {
  return (
    deriveConsoleSurfaces(routes, {
      activeId: "auth-service",
      permissionLevel: "admin",
      hasActiveSession: true,
    }).find((surface) => surface.id === "studio")?.href ?? "/"
  );
}

/** What the auth service keeps once it has set up: its service and its tools' state. */
interface AuthServiceState {
  readonly service: AuthService;
  readonly hasPasskeyCredentials: boolean;
}

/**
 * Hand the first-passkey setup link to the brain's owner: by email when mail
 * can deliver it, and in the log otherwise, since nobody can sign in yet to
 * ask for it. The log says when it went by mail: a mail that never arrives
 * would otherwise leave no trace of how to get in. A link the operator made at
 * the machine stands until it is used or expires: none is sent or logged in
 * its place.
 */
async function announceSetupLink(
  runtime: ServiceRuntime,
  config: AuthServiceConfig,
  service: AuthService,
): Promise<void> {
  const setup = await service.getPasskeySetupRequired();
  const mail =
    setup && config.setupEmail
      ? await requestSetupEmail(
          runtime,
          config,
          service,
          setup,
          config.setupEmail,
        )
      : "not-configured";
  const handedOut = await service.handedOutSetupLink();
  if (handedOut === "operator") {
    runtime.logger.warn(
      `Nobody can sign in yet: a setup link made on this machine is active, so no other is sent or logged. If it is lost, get a new one on this machine with: ${NEW_SETUP_LINK_COMMAND}`,
    );
    return;
  }
  if (handedOut === "mailed") {
    runtime.logger.warn(
      `Nobody can sign in yet: the setup link was sent by mail. If it did not arrive, check MAIL_TO and get a new link on this machine with: ${NEW_SETUP_LINK_COMMAND}`,
    );
    return;
  }
  if (!setup || mail === "configured") return;

  runtime.logger.warn(
    `Passkey setup required: ${setup.setupUrl} (works once, until ${new Date(setup.expiresAt * 1000).toISOString()}; restart the brain for a new link)`,
  );
}

/** Email the setup link, and say whether the brain has mail to do so with. */
async function requestSetupEmail(
  runtime: ServiceRuntime,
  config: AuthServiceConfig,
  service: AuthService,
  setup: PasskeySetupRequired,
  recipient: string,
): Promise<"configured" | "not-configured"> {
  if (await service.hasSetupEmailDelivery(setup.setupTokenId, recipient)) {
    return "configured";
  }

  const greetingName =
    config.anchor === "person"
      ? await resolveProfileDisplayName(
          runtime,
          "anchor-profile/anchor-profile",
        )
      : undefined;
  const { links } = await resolveOnboardingDetails(runtime);
  const email = renderOnboardingEmail({
    kind: "anchor-setup",
    setupUrl: setup.setupUrl,
    expiresAt: setup.expiresAt,
    links,
    ...(greetingName ? { greetingName } : {}),
  });
  // Before it leaves: a brain killed right after keeps the link it mailed.
  await service.beginSetupEmail(setup.setupTokenId, recipient);
  const delivered = await runtime.messaging.request(notificationsSendContract, {
    recipient: { type: "email", address: recipient },
    title: email.subject,
    body: email.text,
    html: email.html,
    sensitivity: "secret",
  });
  if (
    delivered.status === "unavailable" ||
    (delivered.status === "answered" &&
      delivered.data.status === "failed" &&
      delivered.data.failure === "transport-missing")
  ) {
    await service.cancelSetupEmail(setup.setupTokenId);
    return "not-configured";
  }
  if (delivered.status !== "answered" || delivered.data.status !== "sent") {
    runtime.logger.warn(
      `Passkey setup email delivery was not confirmed; get the link with: brain tool ${SETUP_URL_TOOL}`,
    );
    return "configured";
  }

  await service.recordSetupEmailDelivery(
    setup.setupTokenId,
    recipient,
    delivered.data.deliveryId ? { deliveryId: delivered.data.deliveryId } : {},
  );
  return "configured";
}

/**
 * The brain's auth service: passkeys, OAuth for MCP clients, sessions, the
 * account and administration endpoints, and the backends the brain reads
 * identity and account settings through, which it binds as the brain's auth
 * authority.
 */
const authServiceDefinition = defineServicePlugin({
  id: "auth-service",
  config: authServiceConfigSchema,
  setup: async (context): Promise<AuthServiceState> => {
    const { config } = context;
    const runtime = serviceRuntime(context);
    const { authAuthority } = runtime;
    // Per-account settings are sealed by the shell; without its key the
    // brain keeps none.
    const accountSettingsSealer = runtime.sealer("account-settings");
    const issuer =
      config.issuer ??
      (runtime.preferLocalUrls
        ? (runtime.localSiteUrl ?? runtime.siteUrl)
        : (runtime.siteUrl ?? runtime.localSiteUrl));
    const service = new AuthService({
      storageDir: resolveAuthStorageDir(config.storageDir),
      ...(config.replica ? { replica: config.replica } : {}),
      anchor: config.anchor,
      anchorProfileEntityId: "anchor-profile/anchor-profile",
      resolveProfileDisplayName: (
        profileEntityId,
      ): Promise<string | undefined> =>
        resolveProfileDisplayName(runtime, profileEntityId),
      ...(issuer ? { issuer } : {}),
      ...(runtime.previewUrl ? { previewUrl: runtime.previewUrl } : {}),
      trustedIssuers: config.trustedIssuers,
      ...(config.allowLocalhostIssuers !== undefined
        ? { allowLocalhostIssuers: config.allowLocalhostIssuers }
        : {}),
      setupTokenTtlSeconds: config.setupTokenTtlSeconds,
      resolveHomePath: (): string =>
        runtime
          .consoleSurfaces({
            activeId: "auth-service",
            permissionLevel: "admin",
            hasActiveSession: true,
          })
          .find((surface) => surface.id === "studio")?.href ?? "/",
      ...(accountSettingsSealer ? { accountSettingsSealer } : {}),
      onAccountDeleted: (actorId): void => {
        authAuthority.accountSettings.accountDeleted(actorId);
      },
      onIdentityLinked: (linked): void => {
        // After the sign-in: whoever listens must not hold it up or fail it.
        void runtime.messaging
          .broadcast(authIdentityLinkedChannel, linked)
          .catch((error: unknown) => {
            runtime.logger.warn("Could not announce a linked identity", {
              error,
            });
          });
      },
      onPeopleGroupCreated: (created): void => {
        void runtime.messaging
          .broadcast(peopleGroupCreatedChannel, created)
          .catch((error: unknown) => {
            runtime.logger.warn("Could not announce a new people group", {
              error,
            });
          });
      },
      accountSettingsRegistry: authAuthority.accountSettings.registry,
      autoStartInvitationDeliveryRecovery: false,
      // Issued once the brain is ready, which a worker or a one-shot command
      // never is: a token it issued would replace the one whose link the
      // running brain logged.
      issuesSetupLinks: false,
      getInvitationDeliveryProvider: (
        channelType,
      ): ChannelDeliveryProvider | undefined =>
        runtime.deliveryProvider(channelType),
      getChannelDescriptor: (channelType): ChannelDescriptor | undefined =>
        runtime.channelDescriptor(channelType),
      listChannelDescriptors: (): ChannelDescriptor[] =>
        runtime.channelDescriptors(),
      isChannelTypeRegistered: (channelType): boolean =>
        Boolean(runtime.channelDescriptor(channelType)),
      getOnboardingDetails: (): Promise<OnboardingDetails> =>
        resolveOnboardingDetails(runtime),
      logger: runtime.logger,
    });
    await service.initialize();
    // Closed last, once every binding to it is released.
    context.lifecycle.onCleanup(() => service.close());
    const accountSettingsBackend = service.getAccountSettingsBackend();
    if (accountSettingsBackend) {
      authAuthority.accountSettings.bindBackend(accountSettingsBackend);
    }
    const principalState =
      await service.initializeConfiguredInterfacePrincipals(
        authAuthority.principals.configuredSeeds(),
      );
    authAuthority.principals.replaceRuntimeState(principalState);
    authAuthority.bind(service);

    // In the worker too: a job runs as its requester, whose account is
    // resolved where the job runs.
    runtime.answer(
      authPrincipalResolveContract,
      async ({ request }) => {
        const principal = await service.resolveActorPrincipal(request.actor);
        return {
          principal: principal
            ? {
                userId: principal.userId,
                personId: principal.personId,
                ...(principal.canonicalId
                  ? { canonicalId: principal.canonicalId }
                  : {}),
                displayName: principal.displayName,
                permissionLevel: principal.permissionLevel,
              }
            : null,
        };
      },
      { everyProcess: true },
    );
    runtime.registered(() => service.startInvitationDeliveryRecovery());
    runtime.ready(() => announceSetupLink(runtime, config, service));

    return {
      service,
      hasPasskeyCredentials: await service.hasPasskeyCredentials(),
    };
  },
});

/** The tool its class registered under its own name. */
const withAuthTools = withTools<
  typeof authServiceConfigSchema,
  AuthServiceState
>(withAuthAuthority(authServiceDefinition), ({ state }): readonly Tool[] => [
  {
    name: SETUP_URL_TOOL,
    description:
      "Get the first-passkey setup URL when passkey setup is required. Admin-only.",
    inputSchema: {},
    visibility: "admin",
    ...(state.hasPasskeyCredentials ? { agentTool: false } : {}),
    handler: async (): Promise<PasskeySetupToolResponse> => {
      const { service } = state;
      if (await service.hasPasskeyCredentials()) {
        return {
          success: true,
          data: { status: "complete" as const },
        };
      }

      const setup = await service.getPasskeySetupRequired();
      if (setup) {
        return {
          success: true,
          data: {
            status: "setup_required" as const,
            setupUrl: setup.setupUrl,
            expiresAt: setup.expiresAt,
          },
        };
      }

      return {
        success: true,
        data: {
          status: "unavailable" as const,
          reason: "Passkey setup URL is not available.",
        },
      };
    },
    sideEffects: "none",
  } satisfies Tool<PasskeySetupToolResponse>,
]);

/** The auth service's declared package: the routes its class served. */
export const authServicePackage: ServicePackageDefinition<
  typeof authServiceConfigSchema
> = withWebRoutes<typeof authServiceConfigSchema, AuthServiceState>(
  withAuthTools,
  ({ state }): readonly WebRouteDefinition[] => {
    const handler = (
      request: Request,
      transport?: WebRouteTransportContext,
    ): Promise<Response> =>
      state.service.handleRequest(request, transport?.visitorAddress);
    return [
      {
        path: "/.well-known/oauth-authorization-server",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/.well-known/oauth-authorization-server",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/.well-known/openid-configuration",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/.well-known/openid-configuration",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/userinfo",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/userinfo",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/userinfo",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/.well-known/jwks.json",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/.well-known/jwks.json",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/.well-known/oauth-protected-resource",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/.well-known/oauth-protected-resource",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: BRAIN_SIGN_IN_CLIENT_PATH,
        method: "GET",
        public: true,
        handler,
      },
      {
        path: BRAIN_SIGN_IN_START_PATH,
        method: "POST",
        public: true,
        handler,
      },
      {
        path: BRAIN_SIGN_IN_CALLBACK_PATH,
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/setup",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/login",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: PREVIEW_LOGIN_PATH,
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/logout",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/authorize",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/authorize",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/register",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/register",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/token",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/token",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/revoke",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/revoke",
        method: "OPTIONS",
        public: true,
        handler,
      },
      {
        path: "/auth/account",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/auth/account/mutations",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/auth/account/plugin-settings",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/auth/account/passkeys/options",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/auth/account/passkeys/verify",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/anchor",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/users",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/audit",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/channels",
        method: "GET",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/mutations",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/auth/admin/reconciliation",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/webauthn/register/options",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/webauthn/register/verify",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/webauthn/auth/options",
        method: "POST",
        public: true,
        handler,
      },
      {
        path: "/webauthn/auth/verify",
        method: "POST",
        public: true,
        handler,
      },
    ];
  },
);

/** The auth service, installed under the plugin id its class had. */
export function authServicePlugin(config: AuthServiceConfigInput = {}): Plugin {
  const [plugin] = instantiatePluginPackageDefinition(
    authServicePackage,
    config,
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "auth-service" },
  );
  if (!plugin) throw new Error("The auth service did not install");
  return plugin;
}

/** The auth service a brain bound, read from its auth registry. */
export function authServiceOf(registry: { get(): unknown }): AuthService {
  const service = registry.get();
  if (!(service instanceof AuthService)) {
    throw new Error("No auth service is bound");
  }
  return service;
}
