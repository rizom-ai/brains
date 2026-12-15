import {
  defineAction,
  defineRead,
  defineStudioWorkspace,
  defineWorkspaceAction,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type ReadDefinition,
} from "@brains/sdk/services";
import type { ServiceStudio } from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { LinkedInApiError, type LinkedInClient } from "./lib/linkedin-client";
import {
  isExpired,
  type LinkedInConnections,
  type StoredConnection,
} from "@brains/linkedin-oauth";
import type {
  ProfileImportFieldName,
  ProfileImportOutcome,
} from "@brains/contracts";
import type { ProfileImport } from "./lib/profile-import";
import { inspectRichDomains } from "./lib/snapshot-shape";

const FIELD_LABELS: Record<ProfileImportFieldName, string> = {
  name: "Name",
  headline: "Headline",
  industry: "Industry",
  location: "Location",
  website: "Website",
  story: "Story",
};

const OUTCOME_LABELS: Record<ProfileImportOutcome, string> = {
  fill: "Fill",
  preserve: "Keep yours",
  unchanged: "Same",
};

const CONNECTION_NOTICES = {
  connected: { tone: "good", text: "LinkedIn is connected." },
  declined: {
    tone: "neutral",
    text: "LinkedIn connection was declined. Connect again when you are ready.",
  },
  failed: {
    tone: "warn",
    text: "LinkedIn could not be connected. Start the connection again.",
  },
} as const;

const CELL_LENGTH = 200;

type NoInput = z.ZodObject<Record<never, never>>;
type ImportOutput = z.ZodObject<{
  filled: z.ZodArray<z.ZodString>;
  kept: z.ZodArray<z.ZodString>;
}>;

export const linkedInImportProfile: ActionDefinition<
  "import-profile",
  NoInput,
  ImportOutput
> = defineAction({
  name: "import-profile",
  description:
    "Fill the Anchor's profile from their connected LinkedIn profile: empty fields are filled, fields they wrote stay. The Anchor is asked to confirm, with what will be filled. Takes one item, {}.",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: z.object({}),
  output: z.object({ filled: z.array(z.string()), kept: z.array(z.string()) }),
});

export const linkedInDisconnect: ActionDefinition<
  "disconnect",
  NoInput,
  z.ZodObject<{ disconnected: z.ZodBoolean }>
> = defineAction({
  name: "disconnect",
  description:
    "Forget the Anchor's LinkedIn token; imported profile values stay. Takes one item, {}.",
  permission: "admin",
  confirmation: {
    kind: "static",
    message:
      "Forget the LinkedIn token? Imported profile values stay; importing again needs a new connection.",
  },
  input: z.object({}),
  output: z.object({ disconnected: z.boolean() }),
});

const importProfile = workspaceActionOf(linkedInImportProfile, {
  label: "Import from LinkedIn",
});
const disconnect = workspaceActionOf(linkedInDisconnect, {
  label: "Disconnect LinkedIn",
});

const inspectShapes = defineWorkspaceAction({
  name: "inspect-shapes",
  label: "Inspect LinkedIn data shapes",
  // A diagnostic for the brain's developers, in Studio only.
  agent: false,
  permission: "admin",
  input: z.object({}),
  output: z.object({ shapes: z.string() }),
});

type ConnectionOutcome = z.ZodOptional<
  z.ZodEnum<{ connected: "connected"; declined: "declined"; failed: "failed" }>
>;
const querySchema: z.ZodObject<{ connection: ConnectionOutcome }> = z.object({
  connection: z.enum(["connected", "declined", "failed"]).optional(),
});

type FieldSchema = z.ZodObject<{
  field: z.ZodEnum<{
    name: "name";
    headline: "headline";
    industry: "industry";
    location: "location";
    website: "website";
    story: "story";
  }>;
  current: z.ZodNullable<z.ZodString>;
  imported: z.ZodString;
  outcome: z.ZodEnum<{
    fill: "fill";
    preserve: "preserve";
    unchanged: "unchanged";
  }>;
}>;
const fieldSchema: FieldSchema = z.object({
  field: z.enum([
    "name",
    "headline",
    "industry",
    "location",
    "website",
    "story",
  ]),
  current: z.string().nullable(),
  imported: z.string(),
  outcome: z.enum(["fill", "preserve", "unchanged"]),
});

const connectionSchema = querySchema.shape.connection;

type WorkspaceDataSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"disconnected">;
      expired: z.ZodBoolean;
      startUrl: z.ZodString;
      connection: ConnectionOutcome;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"unavailable">;
      message: z.ZodString;
      startUrl: z.ZodString;
      connection: ConnectionOutcome;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"ready">;
      fields: z.ZodArray<FieldSchema>;
      connection: ConnectionOutcome;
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
    }),
    z.object({
      status: z.literal("unavailable"),
      message: z.string(),
      startUrl: z.string(),
      connection: connectionSchema,
    }),
    z.object({
      status: z.literal("ready"),
      fields: z.array(fieldSchema),
      connection: connectionSchema,
    }),
  ],
);
type WorkspaceData = z.output<typeof workspaceDataSchema>;

/** Whether LinkedIn is connected, and what an import would fill and keep. */
export const linkedInStatus: ReadDefinition<
  "status",
  NoInput,
  WorkspaceDataSchema
> = defineRead({
  name: "status",
  description:
    "Read the Anchor's LinkedIn import: whether LinkedIn is connected, and if it is, each profile field with the current value, LinkedIn's value and whether an import fills or keeps it. Disconnected, it gives the URL the Anchor opens to connect. Import or disconnect with linkedin-import_act.",
  permission: "admin",
  input: z.object({}),
  output: workspaceDataSchema,
});

function cell(value: string | null): string {
  if (value === null) return "—";
  return value.length > CELL_LENGTH
    ? `${value.slice(0, CELL_LENGTH - 1)}…`
    : value;
}

function list(names: readonly string[]): string {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function connectLink(
  startUrl: string,
  label: string,
): {
  type: "links";
  items: { label: string; target: { external: string } }[];
} {
  return { type: "links", items: [{ label, target: { external: startUrl } }] };
}

function connectionNotice(data: WorkspaceData): {
  type: "notice";
  tone: "good" | "neutral" | "warn";
  text: string;
}[] {
  const notice = data.connection ? CONNECTION_NOTICES[data.connection] : null;
  return notice ? [{ type: "notice", ...notice }] : [];
}

const linkedInWorkspace = defineStudioWorkspace({
  id: "linkedin",
  label: "LinkedIn",
  description:
    "Fill your profile from LinkedIn without touching what you wrote.",
  priority: 70,
  permission: "admin",
  section: "library",
  query: querySchema,
  // The agent reads and acts on the import through linkedin-import_status and _act.
  agent: false,
  data: workspaceDataSchema,
  actions: [importProfile, disconnect, inspectShapes],
  view: ({ data }) => {
    if (data.status === "disconnected") {
      return {
        kicker: "Profile import",
        title: "LinkedIn",
        description:
          "Connect your LinkedIn account to fill your profile from it. Only members in the European Economic Area can connect.",
        status: { label: "Not connected", tone: "neutral" },
        blocks: [
          ...connectionNotice(data),
          ...(data.expired
            ? [
                {
                  type: "notice" as const,
                  tone: "warn" as const,
                  text: "Your LinkedIn connection expired. Connect again to import.",
                },
              ]
            : []),
          connectLink(data.startUrl, "Connect LinkedIn"),
        ],
      };
    }
    if (data.status === "unavailable") {
      return {
        kicker: "Profile import",
        title: "LinkedIn",
        status: { label: "Connection needs attention", tone: "warn" },
        blocks: [
          ...connectionNotice(data),
          { type: "notice", tone: "warn", text: data.message },
          connectLink(data.startUrl, "Connect LinkedIn again"),
          { type: "action", action: disconnect, input: {} },
        ],
      };
    }
    const fills = data.fields.some((field) => field.outcome === "fill");
    return {
      kicker: "Profile import",
      title: "LinkedIn",
      description:
        "What LinkedIn holds for each profile field, and what an import would do with it.",
      status: {
        label: fills ? "Ready to import" : "Profile already complete",
        tone: fills ? "good" : "neutral",
      },
      ...(fills ? { primaryAction: { action: importProfile, input: {} } } : {}),
      blocks: [
        ...connectionNotice(data),
        {
          type: "table",
          id: "linkedin-fields",
          empty: "LinkedIn holds no profile fields for this account.",
          columns: [
            { key: "field", label: "Field" },
            { key: "current", label: "Your profile" },
            { key: "imported", label: "LinkedIn" },
            { key: "outcome", label: "Import" },
          ],
          rows: data.fields.map((field) => ({
            id: field.field,
            cells: {
              field: FIELD_LABELS[field.field],
              current: cell(field.current),
              imported: cell(field.imported),
              outcome: OUTCOME_LABELS[field.outcome],
            },
          })),
        },
        {
          type: "card",
          id: "linkedin-shapes",
          label: "Data shapes",
          blocks: [
            {
              type: "text",
              text: "Field names, value types and record forms of your skills, positions, education and certifications on LinkedIn, with every value replaced, for writing import fixtures.",
            },
            {
              type: "action",
              action: inspectShapes,
              input: {},
              result: {
                title: "LinkedIn data shapes",
                fields: { shapes: { label: "Shapes (JSON)", copyable: true } },
              },
            },
          ],
        },
        { type: "action", action: disconnect, input: {} },
      ],
    };
  },
});

function anchorId(caller: OperatorCaller | null): string {
  if (caller?.permission !== "admin" || !caller.isAnchor) {
    throw new SdkError("permission_denied", {
      publicMessage: "The LinkedIn import belongs to the Anchor alone",
    });
  }
  return caller.actor.id;
}

function unavailableMessage(error: unknown): string {
  if (error instanceof LinkedInApiError && [401, 403].includes(error.status)) {
    return "LinkedIn refused the connection. It may have been revoked; connect again.";
  }
  return `LinkedIn could not be read: ${getErrorMessage(error)}`;
}

export interface LinkedInWorkspaceDeps {
  profileImport: ProfileImport;
  /** A snapshot client reading with the given token. */
  clientFor(accessToken: string): LinkedInClient;
  connections: LinkedInConnections;
  /** Absolute URL of the OAuth start route, for Studio's external link. */
  startUrl: string;
}

/** The Anchor's live LinkedIn connection; refuses without one. */
function connectedOf(
  deps: LinkedInWorkspaceDeps,
): (caller: OperatorCaller | null) => Promise<StoredConnection> {
  return async (caller) => {
    const connection = await deps.connections.get(anchorId(caller));
    if (!connection || isExpired(connection)) {
      throw new SdkError("conflict", {
        publicMessage: "Connect LinkedIn before importing.",
      });
    }
    return connection;
  };
}

/** What Studio's LinkedIn page and the agent's tools run, one place for both. */
export interface LinkedInHandlers {
  status(
    caller: OperatorCaller | null,
    outcome?: WorkspaceData["connection"],
  ): Promise<WorkspaceData>;
  importProfile(
    caller: OperatorCaller | null,
  ): Promise<{ filled: string[]; kept: string[] }>;
  prepareImport(
    caller: OperatorCaller | null,
  ): Promise<{ summary: string; revision: string }>;
  disconnect(caller: OperatorCaller | null): Promise<{ disconnected: boolean }>;
}

export function linkedInHandlers(
  deps: LinkedInWorkspaceDeps,
): LinkedInHandlers {
  const connected = connectedOf(deps);
  return {
    status: async (caller, outcome): Promise<WorkspaceData> => {
      const userId = anchorId(caller);
      const connection = await deps.connections.get(userId);
      if (!connection || isExpired(connection)) {
        return {
          status: "disconnected",
          expired: connection !== null,
          startUrl: deps.startUrl,
          connection: outcome,
        };
      }
      try {
        const preview = await deps.profileImport.preview(
          connection.accessToken,
        );
        return { status: "ready", fields: preview.fields, connection: outcome };
      } catch (error) {
        return {
          status: "unavailable",
          message: unavailableMessage(error),
          startUrl: deps.startUrl,
          connection: outcome,
        };
      }
    },
    importProfile: async (
      caller,
    ): Promise<{ filled: string[]; kept: string[] }> =>
      deps.profileImport.apply((await connected(caller)).accessToken),
    prepareImport: async (
      caller,
    ): Promise<{ summary: string; revision: string }> => {
      const preview = await deps.profileImport.preview(
        (await connected(caller)).accessToken,
      );
      const labelled = (outcome: ProfileImportOutcome): string[] =>
        preview.fields
          .filter((field) => field.outcome === outcome)
          .map((field) => FIELD_LABELS[field.field].toLowerCase());
      const filled = labelled("fill");
      const kept = labelled("preserve");
      if (filled.length === 0) {
        throw new SdkError("conflict", {
          publicMessage: "Your profile already has everything LinkedIn holds.",
        });
      }
      return {
        summary: `Fill your ${list(filled)} from LinkedIn?${kept.length > 0 ? ` Your ${list(kept)} stay as you wrote them.` : ""}`,
        revision: preview.revision,
      };
    },
    disconnect: async (caller): Promise<{ disconnected: boolean }> => {
      await deps.connections.forget(anchorId(caller));
      return { disconnected: true };
    },
  };
}

/**
 * Registers the Anchor's LinkedIn workspace when Studio is available and
 * returns its URL, where the OAuth callback sends the owner back.
 */
export async function registerLinkedInWorkspace(
  studio: ServiceStudio,
  deps: LinkedInWorkspaceDeps,
  handlers: LinkedInHandlers = linkedInHandlers(deps),
): Promise<string | undefined> {
  if (!studio.isAvailable()) return undefined;
  const connected = connectedOf(deps);
  const registration = studio.source({
    definition: linkedInWorkspace,
    bind: (binding) =>
      linkedInWorkspace.bind(binding, {
        load: ({ caller, query }): Promise<WorkspaceData> =>
          handlers.status(caller, query.get(querySchema).connection),
        actions: [
          importProfile.bind(
            binding,
            ({ caller }) => handlers.importProfile(caller),
            ({ caller }) => handlers.prepareImport(caller),
          ),
          inspectShapes.bind(binding, async ({ caller }) => {
            const shapes = await inspectRichDomains(
              deps.clientFor((await connected(caller)).accessToken),
            );
            return { shapes: JSON.stringify(shapes, null, 2) };
          }),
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
