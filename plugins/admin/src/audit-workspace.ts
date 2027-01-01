import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { AuthAuditEvent } from "@brains/contracts";
import {
  defineRead,
  defineStudioWorkspace,
  type OperatorViewBlock,
  type ReadDefinition,
} from "@brains/sdk/services";
import { queryInteger } from "@brains/utils/query";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  adminUserOptions,
  adminWorkspaceSource,
  formatWorkspaceDate,
  requireAuthBackend,
  type AdminWorkspaceSource,
  type Strict,
} from "./workspace-format";

const actionLabels: Readonly<Record<string, string>> = {
  "auth.a2a_peer_trust.granted": "Trusted an A2A peer",
  "auth.a2a_peer_trust.revoked": "Revoked A2A peer trust",
  "auth.access.reinitialized": "Reinitialized access from configuration",
  "auth.external_peer.invited": "Invited a person from an external peer",
  "auth.external_peer.linked": "Linked an external peer",
  "auth.external_peer.unlinked": "Unlinked an external peer",
  "auth.invitation.created": "Person invited",
  "auth.invitation.cancelled": "Invitation cancelled",
  "auth.invitation.manual_delivery_confirmed": "Manual delivery confirmed",
  "auth.invitation.resent": "Invitation resent",
  "auth.identity.attached": "Connected an identity",
  "auth.identity.detached": "Disconnected an identity",
  "auth.identity.delivery_bound": "Bound a verified delivery channel",
  "auth.passkey.authentication_failed": "Recorded a failed passkey sign-in",
  "auth.passkey.migrated": "Migrated a passkey",
  "auth.passkey.registered": "Registered a passkey",
  "auth.passkey.registration_failed": "Recorded a failed passkey registration",
  "auth.passkey.registration_started": "Created a passkey setup link",
  "auth.passkey.revoked": "Revoked a passkey",
  "auth.setup_token.generated": "Generated a setup token",
  "auth.user.created": "Created an account",
  "auth.user.deleted": "Deleted a suspended account",
  "auth.user.grants_revoked": "Revoked account grants",
  "auth.user.role_updated": "Role changed",
  "auth.user.status_updated": "Changed account status",
};

function actionLabel(action: string): string {
  const known = actionLabels[action];
  if (known) return known;
  const words = action.replaceAll(/[._-]+/g, " ").trim();
  return words.length === 0 ? action : capitalize(words);
}

type QueryInteger = z.ZodDefault<
  z.ZodPipe<z.core.$ZodTransform<unknown, unknown>, z.ZodNumber>
>;
type AuditQuerySchema = Strict<{
  actorUserId: z.ZodOptional<z.ZodString>;
  action: z.ZodOptional<z.ZodString>;
  selected: z.ZodOptional<z.ZodString>;
  offset: QueryInteger;
  limit: QueryInteger;
}>;
const auditWorkspaceQuerySchema: AuditQuerySchema = z.strictObject({
  actorUserId: z.string().trim().min(1).max(120).optional(),
  action: z.string().trim().min(1).max(200).optional(),
  selected: z.string().trim().min(1).max(120).optional(),
  offset: z
    .preprocess(queryInteger, z.number().int().min(0).max(100_000))
    .default(0),
  limit: z
    .preprocess(queryInteger, z.number().int().min(1).max(100))
    .default(25),
});

type AuditEventSchema = Strict<{
  id: z.ZodString;
  count: z.ZodOptional<z.ZodNumber>;
  actorUserId: z.ZodOptional<z.ZodString>;
  action: z.ZodString;
  targetType: z.ZodOptional<z.ZodString>;
  targetId: z.ZodOptional<z.ZodString>;
  targetUserId: z.ZodOptional<z.ZodString>;
  createdAt: z.ZodNumber;
}>;
const auditEventSchema: AuditEventSchema = z.strictObject({
  id: z.string().min(1),
  count: z
    .number()
    .int()
    .min(2)
    .optional()
    .describe("At least how many failed sign-ins this one entry stands for"),
  actorUserId: z.string().min(1).optional(),
  action: z.string().min(1),
  targetType: z.string().min(1).optional(),
  targetId: z.string().min(1).optional(),
  targetUserId: z.string().min(1).optional(),
  createdAt: z.number().int().nonnegative(),
});

const auditUserSchema = z.strictObject({
  userId: z.string().min(1),
  displayName: z.string().min(1),
});

type AuditDataSchema = Strict<{
  query: AuditQuerySchema;
  events: z.ZodArray<AuditEventSchema>;
  selectedEvent: z.ZodOptional<AuditEventSchema>;
  users: z.ZodArray<Strict<{ userId: z.ZodString; displayName: z.ZodString }>>;
  actions: z.ZodArray<
    Strict<{ value: z.ZodString; label: z.ZodString; count: z.ZodNumber }>
  >;
  total: z.ZodNumber;
}>;
export type AuditData = z.output<AuditDataSchema>;
const auditWorkspaceDataSchema: AuditDataSchema = z.strictObject({
  query: auditWorkspaceQuerySchema,
  events: z.array(auditEventSchema),
  selectedEvent: auditEventSchema.optional(),
  users: z.array(auditUserSchema),
  actions: z.array(
    z.strictObject({
      value: z.string().min(1),
      label: z.string().min(1),
      count: z.number().int().nonnegative(),
    }),
  ),
  total: z.number().int().nonnegative(),
});

type AuditEvent = z.output<typeof auditEventSchema>;

type AuditReadSchema = Strict<{
  actorUserId: z.ZodOptional<z.ZodString>;
  action: z.ZodOptional<z.ZodString>;
  selected: z.ZodOptional<z.ZodString>;
  offset: z.ZodOptional<z.ZodNumber>;
  limit: z.ZodOptional<z.ZodNumber>;
}>;
const auditReadSchema: AuditReadSchema = z.strictObject({
  actorUserId: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe("Only what this userId did"),
  action: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("Only this audit action, such as auth.user.role_updated"),
  selected: z.string().trim().min(1).max(120).optional(),
  offset: z.number().int().min(0).max(100_000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

/** Who changed access to this brain, and when, newest first. */
export const auditRead: ReadDefinition<
  "audit",
  AuditReadSchema,
  AuditDataSchema
> = defineRead({
  name: "audit",
  description:
    "Read the access audit log, newest first: who did what to whose access and when, such as invitations, role changes, passkeys and peer links, 25 at a time; filter by actorUserId or action, page with offset and limit. Includes the people and the actions recorded, with counts.",
  permission: "admin",
  input: auditReadSchema,
  output: auditWorkspaceDataSchema,
});

/** The audit page, for the Audit tab and the agent's admin_audit. */
export async function readAudit(
  runtime: Pick<ServiceRuntime, "auth">,
  rawQuery: z.input<AuditQuerySchema>,
): Promise<AuditData> {
  const authService: AuthBackend = requireAuthBackend(runtime);
  const normalized = auditWorkspaceQuerySchema.parse(rawQuery);
  const [audit, users] = await Promise.all([
    authService.queryAuditEvents({
      ...(normalized.actorUserId
        ? { actorUserId: normalized.actorUserId }
        : {}),
      ...(normalized.action ? { action: normalized.action } : {}),
      ...(normalized.selected ? { selectedId: normalized.selected } : {}),
      offset: normalized.offset,
      limit: normalized.limit,
    }),
    authService.listUsers(),
  ]);
  return {
    query: normalized,
    events: audit.events.map(eventRecord),
    ...(audit.selectedEvent
      ? { selectedEvent: eventRecord(audit.selectedEvent) }
      : {}),
    users: adminUserOptions(users),
    actions: audit.actions
      .map(({ action: value, count }) => ({
        value,
        label: actionLabel(value),
        count,
      }))
      .sort((left, right) => left.label.localeCompare(right.label)),
    total: audit.total,
  };
}
type AuditViewBlock = OperatorViewBlock<never>;

function eventRecord(event: AuthAuditEvent): AuditEvent {
  const targetUserId = event.metadata?.["userId"];
  const count = auditEventSchema.shape.count.safeParse(
    event.metadata?.["count"],
  );
  return {
    ...(count.data ? { count: count.data } : {}),
    ...(typeof targetUserId === "string" && targetUserId
      ? { targetUserId }
      : {}),
    id: event.id,
    ...(event.actorUserId ? { actorUserId: event.actorUserId } : {}),
    action: event.action,
    ...(event.targetType ? { targetType: event.targetType } : {}),
    ...(event.targetId ? { targetId: event.targetId } : {}),
    createdAt: event.createdAt,
  };
}

/** What happened, and how often when one entry stands for more. */
function eventTitle({ action, count }: AuditEvent): string {
  const label = actionLabel(action);
  return count === undefined
    ? label
    : `${label}, at least ${count.toLocaleString("en-US")} times`;
}

function actorName(
  userId: string | undefined,
  namesById: ReadonlyMap<string, string>,
): string {
  return userId ? (namesById.get(userId) ?? "Former Admin") : "System";
}

function targetName(
  event: AuditEvent,
  namesById: ReadonlyMap<string, string>,
): string {
  if (event.targetId) {
    return (
      namesById.get(event.targetId) ??
      (event.targetUserId ? namesById.get(event.targetUserId) : undefined) ??
      event.targetType ??
      event.targetId
    );
  }
  return event.targetType ?? "Access";
}

const studioAuditWorkspace = defineStudioWorkspace({
  id: "audit",
  label: "Audit",
  // The agent reads it through admin_audit.
  agent: false,
  priority: 90,
  permission: "admin",
  query: auditWorkspaceQuerySchema,
  data: auditWorkspaceDataSchema,
  actions: [],
  view: ({ data }) => {
    const namesById = new Map(
      data.users.map((user) => [user.userId, user.displayName]),
    );
    const selected = data.selectedEvent;
    const collectionQuery = {
      controls: [
        {
          key: "actorUserId",
          label: "Actor",
          value: data.query.actorUserId,
          allLabel: "All actors",
          options: data.users.map((user) => ({
            value: user.userId,
            label: user.displayName,
          })),
        },
        {
          key: "action",
          label: "Action",
          value: data.query.action,
          allLabel: "All actions",
          options: data.actions,
        },
      ],
      ...(data.total > data.query.limit || data.query.offset > 0
        ? {
            pagination: {
              offset: data.query.offset,
              limit: data.query.limit,
              total: data.total,
            },
          }
        : {}),
    };
    const blocks: AuditViewBlock[] = [
      { type: "query", id: "audit-filters", ...collectionQuery },
      {
        type: "detail",
        id: "audit-detail",
        queryKey: "selected",
        empty: "Select an event to inspect its audit record.",
        ...(selected
          ? {
              open: {
                forId: selected.id,
                title: eventTitle(selected),
                blocks: [
                  {
                    type: "key-values",
                    id: "audit-event-fields",
                    items: [
                      {
                        label: "Actor",
                        value: actorName(selected.actorUserId, namesById),
                      },
                      { label: "Action", value: selected.action },
                      {
                        label: "Target",
                        value: targetName(selected, namesById),
                      },
                      {
                        label: "Occurred",
                        value: formatWorkspaceDate(selected.createdAt),
                      },
                      { label: "Event ID", value: selected.id },
                      { label: "Action ID", value: selected.action },
                      ...(selected.targetId
                        ? [{ label: "Target ID", value: selected.targetId }]
                        : []),
                      ...(selected.actorUserId
                        ? [{ label: "Actor ID", value: selected.actorUserId }]
                        : []),
                    ],
                  },
                ],
              },
            }
          : {}),
        master: {
          type: "list",
          id: "audit-events",
          presentation: "standard",
          empty: "No audit events match these filters.",
          items: data.events.map((event) => ({
            id: event.id,
            title: eventTitle(event),
            description: `${actorName(event.actorUserId, namesById)} → ${targetName(event, namesById)}`,
            metadata: [new Date(event.createdAt).toISOString()],
            links: [
              { label: "Details", target: { detail: { itemId: event.id } } },
            ],
          })),
        },
      },
    ];
    return {
      kicker: "Security history",
      title: "Audit",
      description: "Who changed access, what changed, and when.",
      status: {
        label: `${data.total} matching ${data.total === 1 ? "event" : "events"}`,
        tone: "neutral",
      },
      blocks,
    };
  },
});

export function createAuditTabSource(
  runtime: ServiceRuntime,
): AdminWorkspaceSource {
  const registration = runtime.studio.source({
    definition: studioAuditWorkspace,
    bind: (bindingContext) =>
      studioAuditWorkspace.bind(bindingContext, {
        load: ({ query }) =>
          readAudit(runtime, query.get(auditWorkspaceQuerySchema)),
        actions: [],
      }),
  });
  return adminWorkspaceSource(registration, studioAuditWorkspace.actions);
}
