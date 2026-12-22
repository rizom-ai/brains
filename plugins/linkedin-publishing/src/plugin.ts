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
import {
  linkedInPublishingTokenContract,
  type LinkedInPublishingToken,
} from "@brains/contracts";
import {
  createOAuthRoutes,
  createOAuthStates,
  isExpired,
  LinkedInConnections,
  LinkedInOAuthClient,
  ORGANIZATION_PUBLISHING_SCOPES,
  PUBLISHING_SCOPES,
  type LinkedInFetch,
  type OAuthPaths,
} from "@brains/linkedin-oauth";
import { z } from "@brains/utils/zod";
import {
  linkedInPublishingDisconnect,
  linkedInPublishingStatus,
  publishingHandlers,
  registerPublishingWorkspace,
  type PublishesAs,
  type PublishingHandlers,
} from "./workspace";
import packageJson from "../package.json";

const PATHS: OAuthPaths = {
  start: "/linkedin/publishing/oauth/start",
  callback: "/linkedin/publishing/oauth/callback",
  brokerReturn: "/linkedin/publishing/oauth/broker/return",
};

const DEFAULT_WORKSPACE_URL = "/studio";
const ACCOUNT_KEY = "account";
const ORGANIZATION_ACCOUNT_KEY = "organization-account";

const oauthConfigSchema: z.ZodObject<{
  clientId: z.ZodString;
  clientSecret: z.ZodString;
  redirectUri: z.ZodURL;
}> = z.object({
  clientId: z
    .string()
    .trim()
    .min(1)
    .describe("Client ID of the LinkedIn app the brain publishes with"),
  clientSecret: z
    .string()
    .trim()
    .min(1)
    .describe("Client secret of the LinkedIn app the brain publishes with"),
  redirectUri: z
    .url({ protocol: /^https?$/ })
    .describe(
      `This brain's callback URL ending at ${PATHS.callback}, registered with the LinkedIn app`,
    ),
});

export const linkedInPublishingConfigSchema: z.ZodObject<{
  oauth: z.ZodOptional<typeof oauthConfigSchema>;
  organizationId: z.ZodOptional<z.ZodString>;
}> = z.object({
  oauth: oauthConfigSchema
    .optional()
    .describe(
      "The instance's own LinkedIn app, separate from the profile import's app: with Share on LinkedIn and Sign In with OpenID Connect, or with the Community Management API to post as an organization",
    ),
  organizationId: z
    .string()
    .regex(/^\d+$/)
    .optional()
    .describe(
      "The number of the LinkedIn organization whose page posts appear on, instead of the Anchor's own profile",
    ),
});

export interface LinkedInPublishingDeps {
  fetch?: LinkedInFetch;
  now?: () => number;
}

/** What the publishing connection holds once set up: the routes it serves. */
export interface LinkedInPublishingState {
  readonly routes: readonly WebRouteDefinition[];
  /** What Studio's LinkedIn page and the agent's tools run; none without the app. */
  readonly linkedIn?: PublishingHandlers | undefined;
}

/** Which account connected, so publishing finds its token with no one signed in. */
const connectedAccountSchema = z.object({ userId: z.string().min(1) });

/**
 * The Anchor's LinkedIn connection for publishing. The Anchor connects from
 * a Studio workspace in Publish; the token stays in their account settings,
 * and the brain's LinkedIn publisher asks for it at publish time, so a new
 * connection applies to the next post without a restart. Inert without the
 * instance's LinkedIn app.
 */
export function createLinkedInPublishingPackage(
  deps: LinkedInPublishingDeps = {},
): ServicePackageDefinition<typeof linkedInPublishingConfigSchema> {
  const now = deps.now ?? Date.now;
  const service = defineServicePlugin(
    {
      id: "linkedin-publishing",
      config: linkedInPublishingConfigSchema,
      setup: (context): LinkedInPublishingState => {
        const { oauth, organizationId } = context.config;
        if (!oauth) return { routes: [] };
        if (new URL(oauth.redirectUri).pathname !== PATHS.callback) {
          throw new Error(
            `linkedin-publishing: oauth.redirectUri must end at ${PATHS.callback}`,
          );
        }
        // A member's token cannot post as an organization, nor the other way
        // round, so each keeps its own connection when the config changes.
        const publishesAs: PublishesAs = organizationId
          ? "organization"
          : "member";
        const accountKey = organizationId
          ? ORGANIZATION_ACCOUNT_KEY
          : ACCOUNT_KEY;
        const runtime = serviceRuntime(context);
        const connections = new LinkedInConnections(
          runtime.accountSettings,
          { pluginId: runtime.pluginId, packageName: packageJson.name },
          organizationId
            ? {
                definitionId: "linkedin-organization-publishing",
                title: "LinkedIn page publishing",
                description:
                  "The LinkedIn connection the brain publishes to your organization's page with. Connect from LinkedIn in Studio's Publish section.",
              }
            : {
                definitionId: "linkedin-publishing",
                title: "LinkedIn publishing",
                description:
                  "The LinkedIn connection the brain publishes your posts with. Connect from LinkedIn in Studio's Publish section.",
              },
        );
        const account = runtime.classRuntimeState.scoped({
          namespace: "linkedin-publishing.connection",
          schema: connectedAccountSchema,
        });

        const token = async (): Promise<LinkedInPublishingToken> => {
          const connected = await account.get(accountKey);
          if (!connected) return { status: "not-connected" };
          // Posts publish as the Anchor: a connection made by someone who is
          // no longer the Anchor, or no longer active, publishes nothing.
          const users = (await runtime.auth()?.listUsers()) ?? [];
          const user = users.find(({ userId }) => userId === connected.userId);
          if (!user?.isAnchor || user.status !== "active") {
            return { status: "not-connected" };
          }
          const connection = await connections.get(connected.userId);
          if (!connection) return { status: "not-connected" };
          if (isExpired(connection, now())) return { status: "expired" };
          return {
            status: "connected",
            accessToken: connection.accessToken,
            ...(organizationId ? { organizationId } : {}),
          };
        };
        // Posts may publish in a job worker; the token answers there too.
        runtime.answer(linkedInPublishingTokenContract, token, {
          everyProcess: true,
        });

        const workspaceDeps = {
          connections,
          forget: async (userId: string): Promise<void> => {
            await connections.forget(userId);
            await account.delete(accountKey);
          },
          publishesAs,
          startUrl: new URL(PATHS.start, oauth.redirectUri).toString(),
          now,
        };
        const linkedIn = publishingHandlers(workspaceDeps);
        let workspaceUrl = DEFAULT_WORKSPACE_URL;
        runtime.registered(async () => {
          const url = await registerPublishingWorkspace(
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
            mode: {
              kind: "direct",
              oauth: new LinkedInOAuthClient(
                {
                  ...oauth,
                  scopes: organizationId
                    ? ORGANIZATION_PUBLISHING_SCOPES
                    : PUBLISHING_SCOPES,
                },
                deps.fetch,
              ),
            },
            states: createOAuthStates(),
            connections: {
              save: async (userId, linkedInToken): Promise<void> => {
                await connections.save(userId, linkedInToken);
                await account.set(accountKey, { userId });
              },
            },
            resolveSession: async (request) =>
              runtime.auth()?.resolveSession(request),
            workspaceUrl: () => workspaceUrl,
            now,
            logger: runtime.logger,
          }),
        };
      },
    },
    {
      // The Anchor's publishing connection, as Studio's LinkedIn page shows it.
      operations: (context) => {
        const { linkedIn } = context.state;
        if (!linkedIn) return [];
        return [
          agentConnections.status(
            "linkedin-publishing",
            linkedInPublishingStatus.bind(context, ({ caller }) =>
              linkedIn.status(caller),
            ),
          ),
          agentConnections.disconnect(
            "linkedin-publishing",
            linkedInPublishingDisconnect.bind(context, ({ caller }) =>
              linkedIn.disconnect(caller),
            ),
          ),
        ];
      },
    },
  );
  return withWebRoutes<
    typeof linkedInPublishingConfigSchema,
    LinkedInPublishingState
  >(service, ({ state }) => state.routes);
}

/** The LinkedIn publishing connection, as the catalog installs it. */
export const linkedInPublishingPackage: ServicePackageDefinition<
  typeof linkedInPublishingConfigSchema
> = createLinkedInPublishingPackage();
