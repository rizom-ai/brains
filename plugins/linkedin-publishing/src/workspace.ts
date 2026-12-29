import {
  defineAction,
  defineRead,
  defineStudioWorkspace,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type ReadDefinition,
} from "@brains/sdk/services";
import type { ServiceStudio } from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { isExpired, type StoredConnection } from "@brains/linkedin-oauth";
import { z } from "@brains/utils/zod";
import type { LinkedInApp } from "./app";

const CONNECTION_NOTICES = {
  connected: { tone: "good", text: "LinkedIn is connected for publishing." },
  declined: {
    tone: "neutral",
    text: "LinkedIn connection was declined. Connect again when you are ready.",
  },
  failed: {
    tone: "warn",
    text: "LinkedIn could not be connected. Check the app's client secret and redirect URL, then connect again.",
  },
} as const;

type NoInput = z.ZodObject<Record<never, never>>;

export const linkedInPublishingDisconnect: ActionDefinition<
  "disconnect",
  NoInput,
  z.ZodObject<{ disconnected: z.ZodBoolean }>
> = defineAction({
  name: "disconnect",
  description:
    "Forget the Anchor's LinkedIn publishing token; posts to LinkedIn fail until they connect again in Studio. Takes one item, {}.",
  permission: "admin",
  confirmation: {
    kind: "static",
    message:
      "Forget the LinkedIn token? Posts to LinkedIn fail until you connect again.",
  },
  input: z.object({}),
  output: z.object({ disconnected: z.boolean() }),
});

const disconnect = workspaceActionOf(linkedInPublishingDisconnect, {
  label: "Disconnect LinkedIn",
});

type ConnectionOutcome = z.ZodOptional<
  z.ZodEnum<{ connected: "connected"; declined: "declined"; failed: "failed" }>
>;
const querySchema: z.ZodObject<{ connection: ConnectionOutcome }> = z.object({
  connection: z.enum(["connected", "declined", "failed"]).optional(),
});

const connectionSchema = querySchema.shape.connection;

/** Whose page posts appear on: the Anchor's profile or an organization's. */
export type PublishesAs = "member" | "organization";
type PublishesAsSchema = z.ZodEnum<{
  member: "member";
  organization: "organization";
}>;
const publishesAsSchema: PublishesAsSchema = z.enum(["member", "organization"]);

const COPY = {
  member: {
    connect:
      "Connect your LinkedIn account so posts the brain publishes appear on your profile.",
    connected: "Posts the brain publishes to LinkedIn appear as you.",
  },
  organization: {
    connect:
      "Connect LinkedIn so posts the brain publishes appear on your organization's page. Sign in to LinkedIn as an admin of the page.",
    connected:
      "Posts the brain publishes to LinkedIn appear on your organization's page.",
  },
} as const satisfies Record<PublishesAs, Record<string, string>>;

type WorkspaceDataSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"disconnected">;
      expired: z.ZodBoolean;
      startUrl: z.ZodString;
      connection: ConnectionOutcome;
      publishesAs: PublishesAsSchema;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"no-app">;
      connection: ConnectionOutcome;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"connected">;
      expiresAt: z.ZodOptional<z.ZodString>;
      connection: ConnectionOutcome;
      publishesAs: PublishesAsSchema;
    }>,
  ]
>;
const workspaceDataSchema: WorkspaceDataSchema = z.discriminatedUnion(
  "status",
  [
    z.object({
      status: z.literal("disconnected"),
      expired: z.boolean(),
      startUrl: z.string(),
      connection: connectionSchema,
      publishesAs: publishesAsSchema,
    }),
    z.object({
      status: z.literal("no-app"),
      connection: connectionSchema,
    }),
    z.object({
      status: z.literal("connected"),
      expiresAt: z.string().optional(),
      connection: connectionSchema,
      publishesAs: publishesAsSchema,
    }),
  ],
);
type WorkspaceData = z.output<typeof workspaceDataSchema>;

/** Whether the brain can publish to LinkedIn, as whom, and until when. */
export const linkedInPublishingStatus: ReadDefinition<
  "status",
  NoInput,
  WorkspaceDataSchema
> = defineRead({
  name: "status",
  description:
    "Read whether the brain can publish posts to LinkedIn, and whether as the Anchor (member) or on an organization's page: connected and until when, disconnected (or expired) with the URL the Anchor opens to connect, or no-app until an Admin adds the LinkedIn app under Connections in Studio.",
  permission: "admin",
  input: z.object({}),
  output: workspaceDataSchema,
});

function connectionNotice(data: WorkspaceData): {
  type: "notice";
  tone: "good" | "neutral" | "warn";
  text: string;
}[] {
  const notice = data.connection ? CONNECTION_NOTICES[data.connection] : null;
  return notice ? [{ type: "notice", ...notice }] : [];
}

/** Opens the app's form under Connections. */
function appLink(label: string): {
  label: string;
  target: { launch: { target: "connection"; id: string } };
} {
  return {
    label,
    target: { launch: { target: "connection", id: "linkedin-publishing" } },
  };
}

const publishingWorkspace = defineStudioWorkspace({
  id: "linkedin",
  label: "LinkedIn",
  description: "Connect LinkedIn so the brain publishes your posts there.",
  priority: 70,
  permission: "admin",
  section: "publish",
  // Connection tools target the publishing credential, not profile import.
  agent: false,
  query: querySchema,
  data: workspaceDataSchema,
  actions: [disconnect],
  view: ({ data }) => {
    if (data.status === "no-app") {
      return {
        kicker: "Publishing",
        title: "LinkedIn",
        description:
          "Add the LinkedIn app this brain posts with, then connect LinkedIn.",
        status: { label: "No LinkedIn app", tone: "neutral" },
        blocks: [
          ...connectionNotice(data),
          { type: "links", items: [appLink("Add the LinkedIn app")] },
        ],
      };
    }
    if (data.status === "disconnected") {
      return {
        kicker: "Publishing",
        title: "LinkedIn",
        description: COPY[data.publishesAs].connect,
        status: { label: "Not connected", tone: "neutral" },
        blocks: [
          ...connectionNotice(data),
          ...(data.expired
            ? [
                {
                  type: "notice" as const,
                  tone: "warn" as const,
                  text: "Your LinkedIn connection expired. Connect again to keep publishing.",
                },
              ]
            : []),
          {
            type: "links",
            items: [
              {
                label: "Connect LinkedIn",
                target: { external: data.startUrl },
              },
              ...(data.connection === "failed"
                ? [appLink("Check the LinkedIn app")]
                : []),
            ],
          },
        ],
      };
    }
    return {
      kicker: "Publishing",
      title: "LinkedIn",
      description: COPY[data.publishesAs].connected,
      status: { label: "Connected", tone: "good" },
      blocks: [
        ...connectionNotice(data),
        ...(data.expiresAt
          ? [
              {
                type: "text" as const,
                text: `The connection lasts until ${data.expiresAt}.`,
              },
            ]
          : []),
        { type: "action", action: disconnect, input: {} },
      ],
    };
  },
});

function anchorId(caller: OperatorCaller | null): string {
  if (caller?.permission !== "admin" || !caller.isAnchor) {
    throw new SdkError("permission_denied", {
      publicMessage: "The LinkedIn publishing connection belongs to the Anchor",
    });
  }
  return caller.actor.id;
}

/** The LinkedIn app in use, and the token issued for it, if any. */
export interface PublishingConnection {
  app: LinkedInApp | null;
  /** Who connected, when their token was issued for this app and page. */
  userId: string | undefined;
  token: StoredConnection | null;
}

export interface PublishingWorkspaceDeps {
  current(userId: string): Promise<PublishingConnection>;
  /** Forgets the Anchor's token and which account connected. */
  forget(userId: string): Promise<void>;
  /** Absolute URL of the OAuth start route, for Studio's external link. */
  startUrl: string;
  now(): number;
}

/** What Studio's LinkedIn page and the agent's tools run, one place for both. */
export interface PublishingHandlers {
  status(
    caller: OperatorCaller | null,
    outcome?: WorkspaceData["connection"],
  ): Promise<WorkspaceData>;
  disconnect(caller: OperatorCaller | null): Promise<{ disconnected: boolean }>;
}

export function publishingHandlers(
  deps: PublishingWorkspaceDeps,
): PublishingHandlers {
  return {
    status: async (caller, outcome): Promise<WorkspaceData> => {
      const { app, token: connection } = await deps.current(anchorId(caller));
      if (!app) return { status: "no-app", connection: outcome };
      const publishesAs = app.organizationId ? "organization" : "member";
      if (!connection || isExpired(connection, deps.now())) {
        return {
          status: "disconnected",
          expired: connection !== null,
          startUrl: deps.startUrl,
          connection: outcome,
          publishesAs,
        };
      }
      return {
        status: "connected",
        expiresAt: connection.expiresAt,
        connection: outcome,
        publishesAs,
      };
    },
    disconnect: async (caller): Promise<{ disconnected: boolean }> => {
      await deps.forget(anchorId(caller));
      return { disconnected: true };
    },
  };
}

/**
 * Registers the Anchor's LinkedIn publishing workspace when Studio is
 * available and returns its URL, where the OAuth callback sends them back.
 */
export async function registerPublishingWorkspace(
  studio: ServiceStudio,
  deps: PublishingWorkspaceDeps,
  handlers: PublishingHandlers = publishingHandlers(deps),
): Promise<string | undefined> {
  if (!studio.isAvailable()) return undefined;
  const registration = studio.source({
    definition: publishingWorkspace,
    bind: (binding) =>
      publishingWorkspace.bind(binding, {
        load: ({ caller, query }): Promise<WorkspaceData> =>
          handlers.status(caller, query.get(querySchema).connection),
        actions: [
          disconnect.bind(binding, ({ caller }) => handlers.disconnect(caller)),
        ],
      }),
  });
  return studio.register({
    ...registration,
    accessHandler: async (actor) =>
      actor.isAnchor && (await registration.accessHandler(actor)),
  });
}
