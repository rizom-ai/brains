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
  LinkedInConnections,
  LinkedInOAuthClient,
  ORGANIZATION_PUBLISHING_SCOPES,
  PUBLISHING_SCOPES,
  type LinkedInFetch,
  type OAuthPaths,
} from "@brains/linkedin-oauth";
import { SerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import { linkedInApp, type LinkedInApp } from "./app";
import {
  publishingStatus,
  type PublishingConnection,
} from "./connection-status";
import {
  linkedInPublishingDisconnect,
  linkedInPublishingStatus,
  publishingHandlers,
  registerPublishingWorkspace,
  type PublishingHandlers,
} from "./workspace";
import packageJson from "../package.json";

const PATHS: OAuthPaths = {
  start: "/linkedin/publishing/oauth/start",
  callback: "/linkedin/publishing/oauth/callback",
  brokerReturn: "/linkedin/publishing/oauth/broker/return",
};

const DEFAULT_WORKSPACE_URL = "/studio";
/** A brain with no domain is reached where it runs. */
const LOCAL_ORIGIN = "http://localhost:8080";
const ACCOUNT_KEY = "account";

/** Nothing to configure: the LinkedIn app is entered in Studio, never here. */
export const linkedInPublishingConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$strict
> = z.strictObject({});

export interface LinkedInPublishingDeps {
  fetch?: LinkedInFetch;
  now?: () => number;
}

/** What the publishing connection holds once set up. */
export interface LinkedInPublishingState {
  readonly routes: readonly WebRouteDefinition[];
  /** What Studio's LinkedIn page and the agent's tools run. */
  readonly linkedIn: PublishingHandlers;
}

/**
 * Who connected, so publishing finds their token with no one signed in, and
 * the app and page LinkedIn issued it for: it is worth nothing for another.
 */
const connectedAccountSchema = z.object({
  userId: z.string().min(1),
  clientId: z.string().min(1),
  organizationId: z.string().optional(),
});

/** What consent asks for: posting as the Anchor, or as the app's page. */
function scopesOf(app: LinkedInApp): readonly string[] {
  return app.organizationId
    ? ORGANIZATION_PUBLISHING_SCOPES
    : PUBLISHING_SCOPES;
}

/**
 * The Anchor's LinkedIn connection for publishing. An Admin enters the
 * LinkedIn app under Studio's Connections, and the Anchor connects from a
 * workspace in Settings. The app is read at each use and the token asked for at
 * each publish, so either can change without a restart.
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
        const runtime = serviceRuntime(context);
        const origin = runtime.siteUrl ?? runtime.localSiteUrl ?? LOCAL_ORIGIN;
        const redirectUri = new URL(PATHS.callback, origin).toString();
        const app = linkedInApp(runtime, redirectUri, PATHS.start);
        const connections = new LinkedInConnections(
          runtime.accountSettings,
          { pluginId: runtime.pluginId, packageName: packageJson.name },
          {
            definitionId: "linkedin-publishing",
            title: "LinkedIn publishing",
            description:
              "The LinkedIn connection the brain publishes your posts with. Connect it in Studio, under Settings → Connections → LinkedIn.",
          },
        );
        const account = runtime.classRuntimeState.scoped({
          namespace: "linkedin-publishing.connection",
          schema: connectedAccountSchema,
        });

        /** The app in use, and the person's token when it was issued for it. */
        const current = async (
          userId?: string,
        ): Promise<PublishingConnection> => {
          const [active, connected] = await Promise.all([
            app.active(),
            account.get(ACCOUNT_KEY),
          ]);
          const issued =
            active !== null &&
            connected !== null &&
            (userId === undefined || connected.userId === userId) &&
            connected.clientId === active.clientId &&
            connected.organizationId === active.organizationId;
          return {
            app: active,
            userId: issued ? connected.userId : undefined,
            token: issued ? await connections.get(connected.userId) : null,
          };
        };

        const token = async (): Promise<LinkedInPublishingToken> => {
          const connection = await current();
          const { app: active } = connection;
          const held = publishingStatus(connection, now());
          if (!active || held.status === "disconnected") {
            return { status: "not-connected" };
          }
          // A connection made by someone who is no longer the Anchor, or no
          // longer active, publishes nothing.
          const users = (await runtime.auth()?.listUsers()) ?? [];
          const user = users.find(
            (candidate) => candidate.userId === held.userId,
          );
          if (!user?.isAnchor || user.status !== "active") {
            return { status: "not-connected" };
          }
          if (held.status === "expired") return { status: "expired" };
          return {
            status: "connected",
            accessToken: held.token.accessToken,
            ...(active.organizationId
              ? { organizationId: active.organizationId }
              : {}),
          };
        };
        // Posts may publish in a job worker; the token answers there too.
        runtime.answer(linkedInPublishingTokenContract, token, {
          everyProcess: true,
        });

        // The token and the account it is for change together.
        const changes = new SerialQueue();
        const workspaceDeps = {
          current,
          forget: (userId: string): Promise<void> =>
            changes.run(async () => {
              await connections.forget(userId);
              await account.delete(ACCOUNT_KEY);
            }),
          startUrl: new URL(PATHS.start, origin).toString(),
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
          routes: [
            ...app.routes(),
            ...createOAuthRoutes({
              paths: PATHS,
              mode: {
                kind: "direct",
                oauth: async (): Promise<LinkedInOAuthClient | null> => {
                  const active = await app.active();
                  if (!active) return null;
                  const { clientId, clientSecret } = active;
                  return new LinkedInOAuthClient(
                    {
                      clientId,
                      clientSecret,
                      redirectUri,
                      scopes: scopesOf(active),
                    },
                    deps.fetch,
                  );
                },
              },
              states: createOAuthStates(),
              connections: {
                save: (userId, linkedInToken, issuer): Promise<void> =>
                  changes.run(async () => {
                    const active = await app.active();
                    if (!active)
                      throw new Error("The LinkedIn app was removed");
                    const { clientId, organizationId } = active;
                    if (!issuer?.isFor({ clientId, scopes: scopesOf(active) }))
                      throw new Error("The LinkedIn app was replaced");
                    await connections.save(userId, linkedInToken);
                    await account.set(ACCOUNT_KEY, {
                      userId,
                      clientId,
                      ...(organizationId ? { organizationId } : {}),
                    });
                  }),
              },
              resolveSession: async (request) =>
                runtime.auth()?.resolveSession(request),
              workspaceUrl: () => workspaceUrl,
              now,
              logger: runtime.logger,
            }),
          ],
        };
      },
    },
    {
      // The Anchor's publishing connection, as Studio's LinkedIn page shows it.
      operations: (context) => {
        const { linkedIn } = context.state;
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
