import {
  defineServicePlugin,
  connections as agentConnections,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { LinkedInClient, type LinkedInFetch } from "./lib/linkedin-client";
import {
  createOAuthRoutes,
  createOAuthStates,
  LinkedInBrokerClient,
  LinkedInConnections,
  LinkedInOAuthClient,
  PORTABILITY_SCOPES,
  type ConsentMode,
  type OAuthPaths,
} from "@brains/linkedin-oauth";
import { ProfileImport } from "./lib/profile-import";
const PATHS: OAuthPaths = {
  start: "/linkedin/oauth/start",
  callback: "/linkedin/oauth/callback",
  brokerReturn: "/linkedin/oauth/broker/return",
};
import {
  linkedInDisconnect,
  linkedInHandlers,
  linkedInImportProfile,
  linkedInStatus,
  registerLinkedInWorkspace,
  type LinkedInHandlers,
} from "./workspace";
import packageJson from "../package.json";

const DEFAULT_WORKSPACE_URL = "/studio";

const oauthConfigSchema: z.ZodObject<{
  clientId: z.ZodString;
  clientSecret: z.ZodString;
  redirectUri: z.ZodURL;
}> = z.object({
  clientId: z.string().trim().min(1).describe("LinkedIn app client ID"),
  clientSecret: z.string().trim().min(1).describe("LinkedIn app client secret"),
  redirectUri: z
    .url({ protocol: /^https?$/ })
    .describe(
      `This brain's callback URL ending at ${PATHS.callback}, registered with the LinkedIn app`,
    ),
});

const brokerConfigSchema: z.ZodObject<{
  url: z.ZodURL;
  instanceId: z.ZodString;
  secret: z.ZodString;
  returnUri: z.ZodURL;
}> = z.object({
  url: z.url({ protocol: /^https$/ }).describe("The managed broker's origin"),
  instanceId: z.string().trim().min(1).describe("This brain's broker instance"),
  secret: z.string().min(32).describe("This brain's broker instance secret"),
  returnUri: z
    .url({ protocol: /^https?$/ })
    .describe(
      `This brain's return URL ending at ${PATHS.brokerReturn}, registered with the broker`,
    ),
});

export const linkedInImportConfigSchema: z.ZodObject<{
  oauth: z.ZodOptional<typeof oauthConfigSchema>;
  broker: z.ZodOptional<typeof brokerConfigSchema>;
}> = z.object({
  oauth: oauthConfigSchema
    .optional()
    .describe("The instance's own LinkedIn app, for direct-mode OAuth"),
  broker: brokerConfigSchema
    .optional()
    .describe("The managed broker holding the shared LinkedIn app"),
});

type LinkedInImportConfig = z.output<typeof linkedInImportConfigSchema>;

export interface LinkedInImportDeps {
  fetch?: LinkedInFetch;
  now?: () => number;
}

/** What the LinkedIn import holds once set up: the routes it serves, if any. */
export interface LinkedInImportState {
  readonly routes: readonly WebRouteDefinition[];
  /** What Studio's LinkedIn page and the agent's tools run; none without the app. */
  readonly linkedIn?: LinkedInHandlers | undefined;
}

/** The consent mode a config names, checked as the class checked it. */
function consentMode(
  config: LinkedInImportConfig,
  deps: LinkedInImportDeps,
): ConsentMode | null {
  const { oauth, broker } = config;
  if (oauth && broker) {
    throw new Error(
      "linkedin-import: configure either oauth (direct) or broker, not both",
    );
  }
  if (oauth && new URL(oauth.redirectUri).pathname !== PATHS.callback) {
    throw new Error(
      `linkedin-import: oauth.redirectUri must end at ${PATHS.callback}`,
    );
  }
  if (broker && new URL(broker.returnUri).pathname !== PATHS.brokerReturn) {
    throw new Error(
      `linkedin-import: broker.returnUri must end at ${PATHS.brokerReturn}`,
    );
  }
  if (oauth) {
    const client = new LinkedInOAuthClient(
      { ...oauth, scopes: PORTABILITY_SCOPES },
      deps.fetch,
    );
    return {
      kind: "direct",
      oauth: async (): Promise<LinkedInOAuthClient> => client,
    };
  }
  if (broker) {
    return {
      kind: "broker",
      broker: new LinkedInBrokerClient(broker, deps.fetch),
    };
  }
  return null;
}

/**
 * Imports the owner's LinkedIn profile into the anchor profile. The Anchor
 * connects LinkedIn from a Studio workspace only they see; the token stays in
 * their account settings. Inert without the instance's LinkedIn app.
 */
export function createLinkedInImportPackage(
  deps: LinkedInImportDeps = {},
): ServicePackageDefinition<typeof linkedInImportConfigSchema> {
  const service = defineServicePlugin(
    {
      id: "linkedin-import",
      config: linkedInImportConfigSchema,
      setup: (context): LinkedInImportState => {
        const { config } = context;
        const mode = consentMode(config, deps);
        const ownUrl = config.oauth?.redirectUri ?? config.broker?.returnUri;
        if (!mode || !ownUrl) return { routes: [] };
        const runtime = serviceRuntime(context);
        const connections = new LinkedInConnections(
          runtime.accountSettings,
          { pluginId: runtime.pluginId, packageName: packageJson.name },
          {
            definitionId: "linkedin",
            title: "LinkedIn",
            description:
              "The LinkedIn connection the LinkedIn import reads your profile with. Connect from the LinkedIn workspace, or paste a member token with the r_dma_portability_3rd_party scope.",
          },
        );
        const workspaceDeps = {
          profileImport: new ProfileImport(runtime.messaging, deps.fetch),
          clientFor: (accessToken: string): LinkedInClient =>
            new LinkedInClient(accessToken, deps.fetch),
          connections,
          startUrl: new URL(PATHS.start, ownUrl).toString(),
        };
        const linkedIn = linkedInHandlers(workspaceDeps);
        let workspaceUrl = DEFAULT_WORKSPACE_URL;
        runtime.registered(async () => {
          const url = await registerLinkedInWorkspace(
            runtime.studio,
            workspaceDeps,
            linkedIn,
          );
          if (url) workspaceUrl = url;
        });
        return {
          linkedIn,
          routes: createOAuthRoutes({
            paths: PATHS,
            mode,
            states: createOAuthStates(),
            connections,
            resolveSession: async (request) =>
              runtime.auth()?.resolveSession(request),
            workspaceUrl: () => workspaceUrl,
            now: deps.now ?? Date.now,
            logger: runtime.logger,
          }),
        };
      },
    },
    {
      // The Anchor's import, as Studio's LinkedIn page shows and runs it.
      operations: (context) => {
        const { linkedIn } = context.state;
        if (!linkedIn) return [];
        return [
          agentConnections.status(
            "linkedin-import",
            linkedInStatus.bind(context, ({ caller }) =>
              linkedIn.status(caller),
            ),
          ),
          linkedInImportProfile.bind(
            context,
            ({ caller }) => linkedIn.importProfile(caller),
            ({ caller }) => linkedIn.prepareImport(caller),
          ),
          agentConnections.disconnect(
            "linkedin-import",
            linkedInDisconnect.bind(context, ({ caller }) =>
              linkedIn.disconnect(caller),
            ),
          ),
        ];
      },
    },
  );
  return withWebRoutes<typeof linkedInImportConfigSchema, LinkedInImportState>(
    service,
    ({ state }) => state.routes,
  );
}

/** The LinkedIn import, as the catalog installs it. */
export const linkedInImportPackage: ServicePackageDefinition<
  typeof linkedInImportConfigSchema
> = createLinkedInImportPackage();
