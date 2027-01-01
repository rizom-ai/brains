import type {
  AuthBackend,
  ServiceRuntime,
  RuntimeStudioOperatorBlock,
  RuntimeStudioOperatorPanelBlock,
  RuntimeStudioOperatorRegionBlock,
} from "@brains/sdk/internal/service-runtime";
import {
  defineAction,
  defineRead,
  defineStudioWorkspace,
  defineWorkspaceAction,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type OperatorView,
  type OperatorViewBlock,
  type ReadDefinition,
} from "@brains/sdk/services";
import { personDisplayNameSchema } from "@brains/contracts";
import { queryInteger } from "@brains/utils/query";
import {
  invitationChannelSchema,
  invitationDeliveryFields,
  invitationDeliveryModes,
  invitationRoleField,
  setupResultPresentation as setupResultPresentationFor,
} from "./setup-forms";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { randomUUID } from "node:crypto";
import {
  adminWorkspaceSource,
  formatWorkspaceDate,
  mutationContext,
  requireAuthBackend,
  type AdminWorkspaceSource,
  type PreparedConfirmation,
  type Strict,
} from "./workspace-format";

const TERMINAL_INVITATION_STATES = new Set(["claimed", "expired", "cancelled"]);
const CLOSED_INVITATION_STATES = new Set(["claimed", "cancelled"]);

type QueryInteger = z.ZodDefault<
  z.ZodOptional<z.ZodPipe<z.core.$ZodTransform<unknown, unknown>, z.ZodNumber>>
>;
type InvitationStateEnum = z.ZodEnum<{
  pending: "pending";
  history: "history";
}>;
type InvitationQuerySchema = Strict<{
  state: z.ZodDefault<z.ZodOptional<InvitationStateEnum>>;
  selected: z.ZodOptional<z.ZodString>;
  offset: QueryInteger;
  limit: QueryInteger;
}>;

const invitationQuerySchema: InvitationQuerySchema = z.strictObject({
  state: z.enum(["pending", "history"]).optional().default("pending"),
  selected: z.string().trim().min(1).max(200).optional(),
  offset: z
    .preprocess(queryInteger, z.number().int().min(0))
    .optional()
    .default(0),
  limit: z
    .preprocess(queryInteger, z.number().int().min(1).max(100))
    .optional()
    .default(25),
});

/** What inviting someone answers: how it went, and the link when one was made. */
export const invitationSetupResultSchema: Strict<{
  status: z.ZodString;
  setupUrl: z.ZodNullable<z.ZodURL>;
  expiresAt: z.ZodNullable<z.ZodString>;
}> = z.strictObject({
  status: z.string(),
  setupUrl: z.url().nullable(),
  expiresAt: z.string().nullable(),
});

const createInvitationInputSchema: Strict<{
  idempotencyKey: z.ZodString;
  displayName: z.ZodString;
  role: z.ZodEnum<{ admin: "admin"; trusted: "trusted"; public: "public" }>;
  deliveryType: z.ZodString;
  deliverySubject: z.ZodString;
  deliveryLabel: z.ZodOptional<z.ZodString>;
  deliveryMode: z.ZodEnum<{ automatic: "automatic"; manual: "manual" }>;
}> = z.strictObject({
  idempotencyKey: z.string().min(1),
  displayName: personDisplayNameSchema,
  role: z.enum(["admin", "trusted", "public"]),
  deliveryType: z.string().trim().min(1).max(100),
  deliverySubject: z.string().trim().min(1).max(500),
  deliveryLabel: z.string().trim().max(200).optional(),
  deliveryMode: z.enum(["automatic", "manual"]),
});

type InvitationIdSchema = Strict<{ invitationId: z.ZodString }>;
const invitationIdInputSchema: InvitationIdSchema = z.strictObject({
  invitationId: z.string().min(1),
});

type ManualConfirmationSchema = Strict<{
  invitationId: z.ZodString;
  deliveryAttemptId: z.ZodString;
}>;
const manualConfirmationInputSchema: ManualConfirmationSchema = z.strictObject({
  invitationId: z.string().min(1),
  deliveryAttemptId: z.string().min(1),
});

type InvitationMutationResultSchema = Strict<{
  invitationId: z.ZodString;
  state: z.ZodString;
}>;
const invitationMutationResultSchema: InvitationMutationResultSchema =
  z.strictObject({
    invitationId: z.string(),
    state: z.string(),
  });

const createInvitation = defineWorkspaceAction({
  name: "create-invitation",
  label: "Add a person",
  // Its output is a setup link, a credential: shown in Studio, never to the agent.
  agent: false,
  permission: "admin",
  input: createInvitationInputSchema,
  output: invitationSetupResultSchema,
});

const resendInvitation = defineWorkspaceAction({
  name: "resend-invitation",
  label: "Resend",
  // Its output is a setup link, a credential: shown in Studio, never to the agent.
  agent: false,
  permission: "admin",
  catalog: true,
  confirmation: {
    kind: "static",
    message: "Create a new single-use setup link for this invitation?",
  },
  input: invitationIdInputSchema,
  output: invitationSetupResultSchema,
});

export const cancelInvitation: ActionDefinition<
  "cancel-invitation",
  InvitationIdSchema,
  InvitationMutationResultSchema
> = defineAction({
  name: "cancel-invitation",
  description:
    "Cancel an open invitation and revoke its pending setup link. Takes { invitationId }, as admin_invitations lists it. The admin is asked to confirm.",
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: invitationIdInputSchema,
  output: invitationMutationResultSchema,
});

export const confirmManualDelivery: ActionDefinition<
  "confirm-manual-delivery",
  ManualConfirmationSchema,
  InvitationMutationResultSchema
> = defineAction({
  name: "confirm-manual-delivery",
  description:
    "Record that an invitation delivered by hand reached its person. Takes { invitationId, deliveryAttemptId }, as admin_invitations lists them.",
  permission: "admin",
  input: manualConfirmationInputSchema,
  output: invitationMutationResultSchema,
});

const cancelInvitationAction = workspaceActionOf(cancelInvitation, {
  label: "Cancel",
});
const confirmManualDeliveryAction = workspaceActionOf(confirmManualDelivery, {
  label: "Confirm delivered",
});

type InvitationRowSchema = Strict<{
  id: z.ZodString;
  displayName: z.ZodString;
  role: z.ZodString;
  state: z.ZodString;
  destination: z.ZodString;
  updatedAt: z.ZodNumber;
  deliveryAttemptId: z.ZodOptional<z.ZodString>;
}>;
const invitationRowSchema: InvitationRowSchema = z.strictObject({
  id: z.string(),
  displayName: z.string(),
  role: z.string(),
  state: z.string(),
  destination: z.string(),
  updatedAt: z.number(),
  deliveryAttemptId: z.string().optional(),
});

type InvitationsDataSchema = Strict<{
  query: InvitationQuerySchema;
  idempotencyKey: z.ZodString;
  channels: z.ZodArray<typeof invitationChannelSchema>;
  invitations: z.ZodArray<InvitationRowSchema>;
  selectedInvitation: z.ZodOptional<InvitationRowSchema>;
  selectedTotal: z.ZodNumber;
  pendingCount: z.ZodNumber;
  historyCount: z.ZodNumber;
  failureCount: z.ZodNumber;
}>;
export type InvitationsData = z.output<InvitationsDataSchema>;

const invitationsDataSchema: InvitationsDataSchema = z.strictObject({
  query: invitationQuerySchema,
  idempotencyKey: z.string(),
  channels: z.array(invitationChannelSchema),
  invitations: z.array(invitationRowSchema),
  selectedInvitation: invitationRowSchema.optional(),
  selectedTotal: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  historyCount: z.number().int().nonnegative(),
  failureCount: z.number().int().nonnegative(),
});

type InvitationsReadSchema = Strict<{
  state: z.ZodOptional<InvitationStateEnum>;
  selected: z.ZodOptional<z.ZodString>;
  offset: z.ZodOptional<z.ZodNumber>;
  limit: z.ZodOptional<z.ZodNumber>;
}>;
const invitationsReadSchema: InvitationsReadSchema = z.strictObject({
  state: z
    .enum(["pending", "history"])
    .optional()
    .describe(
      "pending, the default, or history: claimed, expired and cancelled",
    ),
  selected: z.string().trim().min(1).max(200).optional(),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

/** The invitations, open or past, as the Invitations tab lists them. */
export const invitationsRead: ReadDefinition<
  "invitations",
  InvitationsReadSchema,
  InvitationsDataSchema
> = defineRead({
  name: "invitations",
  description:
    "Read this brain's invitations, pending by default or history: each one's id, person, role, state, destination, and the deliveryAttemptId of one delivered by hand; plus counts and the delivery channels. Act on them with admin_act.",
  permission: "admin",
  input: invitationsReadSchema,
  output: invitationsDataSchema,
});

type InvitationAction =
  | typeof createInvitation
  | typeof resendInvitation
  | typeof cancelInvitationAction
  | typeof confirmManualDeliveryAction;
type InvitationBlock = OperatorViewBlock<InvitationAction>;
type InvitationPrimaryAction = NonNullable<
  OperatorView<typeof createInvitation>["primaryAction"]
>;

function requiredInvitationBlock(
  blocks: readonly RuntimeStudioOperatorBlock[],
  id: string,
): RuntimeStudioOperatorBlock {
  const matches = blocks.filter((block) => block.id === id);
  if (matches.length !== 1 || !matches[0]) {
    throw new Error(
      `Invitations tab composition requires block "${id}" exactly once`,
    );
  }
  return matches[0];
}

function requiredInvitationRegion(
  blocks: readonly RuntimeStudioOperatorBlock[],
  id: string,
): RuntimeStudioOperatorRegionBlock {
  const block = requiredInvitationBlock(blocks, id);
  switch (block.type) {
    case "tabs":
    case "detail":
    case "columns":
      throw new Error(
        `Invitations tab composition block "${id}" must be a region`,
      );
    default:
      return block;
  }
}

export function composeInvitationTabSections(
  blocks: readonly RuntimeStudioOperatorBlock[],
  peerAside: readonly RuntimeStudioOperatorRegionBlock[],
): {
  readonly blocks: readonly Exclude<
    RuntimeStudioOperatorBlock,
    { type: "tabs" }
  >[];
} {
  const totals = requiredInvitationBlock(blocks, "invitation-totals");
  if (totals.type !== "stats") {
    throw new Error(
      'Invitations tab composition block "invitation-totals" must be stats',
    );
  }
  const unavailable = blocks.some(
    (block) => block.id === "create-invitation-unavailable",
  )
    ? [requiredInvitationRegion(blocks, "create-invitation-unavailable")]
    : [];
  const collection = requiredInvitationBlock(blocks, "invitations");
  if (collection.type !== "detail")
    throw new Error("Invitations composition requires a detail collection");
  const delivery = requiredInvitationRegion(blocks, "invitation-delivery");
  if (delivery.type !== "card")
    throw new Error("Invitations composition requires delivery capabilities");
  const peerPanels = peerAside.flatMap<RuntimeStudioOperatorPanelBlock>(
    (block) => (block.type === "card" ? [...block.blocks] : [block]),
  );
  return {
    blocks: [
      ...unavailable,
      requiredInvitationRegion(blocks, "invitation-filters"),
      collection,
      {
        ...delivery,
        presentation: "disclosure",
        blocks: [...delivery.blocks, totals, ...peerPanels],
      },
    ],
  };
}

const setupResultPresentation = setupResultPresentationFor("Invitation setup");

function invitationActions(
  invitation: z.output<typeof invitationRowSchema>,
): Extract<InvitationBlock, { type: "actions" }>["items"] {
  if (CLOSED_INVITATION_STATES.has(invitation.state)) return [];
  return [
    ...(invitation.deliveryAttemptId
      ? [
          {
            action: confirmManualDeliveryAction,
            input: {
              invitationId: invitation.id,
              deliveryAttemptId: invitation.deliveryAttemptId,
            },
          },
        ]
      : []),
    ...(invitation.state !== "sending"
      ? [
          {
            action: resendInvitation,
            input: { invitationId: invitation.id },
            capability: {
              id:
                invitation.state === "failed"
                  ? "retry-invitation"
                  : "resend-invitation",
              label: invitation.state === "failed" ? "Retry" : "Resend",
            },
            result: setupResultPresentation,
          },
        ]
      : []),
    ...(invitation.state !== "expired"
      ? [
          {
            action: cancelInvitationAction,
            input: { invitationId: invitation.id },
          },
        ]
      : []),
  ];
}

function invitationStateLabel(
  invitation: z.output<typeof invitationRowSchema>,
): string {
  if (invitation.state === "pending" && invitation.deliveryAttemptId)
    return "Manual delivery pending";
  if (invitation.state === "failed") return "Delivery failed";
  return capitalize(invitation.state);
}

const studioInvitationsWorkspace = defineStudioWorkspace({
  // The agent reads and acts through admin_invitations and admin_act.
  agent: false,
  id: "invitations",
  label: "Invitations",
  priority: 11,
  permission: "admin",
  query: invitationQuerySchema,
  data: invitationsDataSchema,
  actions: [
    createInvitation,
    resendInvitation,
    cancelInvitationAction,
    confirmManualDeliveryAction,
  ],
  badge: ({ data }) => data.pendingCount,
  view: ({ data }) => {
    const blocks: InvitationBlock[] = [
      {
        type: "stats",
        id: "invitation-totals",
        items: [
          { label: "Pending", value: data.pendingCount },
          { label: "History", value: data.historyCount },
          {
            label: "Delivery failures",
            value: data.failureCount,
            tone: data.failureCount > 0 ? "warn" : "neutral",
          },
        ],
      },
    ];
    const deliveryModes = invitationDeliveryModes(data.channels);
    let primaryAction: InvitationPrimaryAction | undefined;
    if (data.channels.length > 0 && deliveryModes.length > 0) {
      primaryAction = {
        action: createInvitation,
        input: { idempotencyKey: data.idempotencyKey },
        form: {
          presentation: "disclosure",
          submitLabel: "Create invitation",
          fields: {
            displayName: { label: "Display name", control: "text" },
            role: invitationRoleField("person"),
            ...invitationDeliveryFields(data.channels, deliveryModes),
          },
        },
        result: setupResultPresentation,
      };
    } else {
      blocks.push({
        type: "notice",
        id: "create-invitation-unavailable",
        tone: "warn",
        text: "No invitation delivery channel is currently available.",
      });
    }
    const selected = data.selectedInvitation;
    blocks.push(
      {
        type: "query",
        id: "invitation-filters",
        controls: [
          {
            key: "state",
            label: "View",
            value: data.query.state,
            options: [
              { value: "pending", label: "Pending", count: data.pendingCount },
              { value: "history", label: "History", count: data.historyCount },
            ],
          },
        ],
        ...(data.selectedTotal > data.query.limit || data.query.offset > 0
          ? {
              pagination: {
                offset: data.query.offset,
                limit: data.query.limit,
                total: data.selectedTotal,
              },
            }
          : {}),
      },
      {
        type: "detail",
        id: "invitations",
        queryKey: "selected",
        empty: "Select an invitation to review its delivery.",
        master: {
          type: "list",
          id: "invitation-records",
          presentation: "standard",
          empty:
            data.query.state === "pending"
              ? "No pending invitations."
              : "No invitation history yet.",
          items: data.invitations.map((invitation) => ({
            id: invitation.id,
            title: invitation.displayName,
            description: `${capitalize(invitation.role)} · ${invitationStateLabel(invitation)}`,
            metadata: [
              invitation.destination,
              `Updated ${new Date(invitation.updatedAt).toISOString()}`,
            ],
            links: [
              {
                label: "Review",
                target: { detail: { itemId: invitation.id } },
              },
            ],
          })),
        },
        ...(selected
          ? {
              open: {
                forId: selected.id,
                title: selected.displayName,
                blocks: [
                  {
                    type: "key-values",
                    id: "invitation-fields",
                    items: [
                      { label: "Role", value: capitalize(selected.role) },
                      {
                        label: "Delivery",
                        value: invitationStateLabel(selected),
                      },
                      { label: "Destination", value: selected.destination },
                      ...(selected.deliveryAttemptId
                        ? [
                            {
                              label: "Setup link",
                              value:
                                "Once you’ve sent the link privately, choose Confirm delivered so they can register. If you’ve lost the link, choose Resend to replace it.",
                            },
                          ]
                        : []),
                      {
                        label: "Updated",
                        value: formatWorkspaceDate(selected.updatedAt),
                      },
                    ],
                  },
                  {
                    type: "actions",
                    id: "invitation-actions",
                    items: invitationActions(selected),
                  },
                ],
              },
            }
          : data.query.selected
            ? {
                open: {
                  forId: data.query.selected,
                  title: "Invitation unavailable",
                  blocks: [
                    {
                      type: "notice",
                      tone: "neutral",
                      text: "This invitation is no longer available. Return to the list to choose another.",
                    },
                  ],
                },
              }
            : {}),
      },
      {
        type: "card",
        id: "invitation-delivery",
        label: "Delivery capabilities",
        blocks: [
          {
            type: "key-values",
            items: data.channels.map((channel) => ({
              label: channel.displayName,
              value: channel.deliveryModes.map(capitalize).join(" · "),
            })),
          },
        ],
      },
    );
    return {
      kicker: "Access administration",
      title: "Invitations",
      description:
        "Create, deliver, retry, and revoke passkey invitations without moving auth authority into Studio.",
      status: {
        label: `${data.pendingCount} pending`,
        tone: data.failureCount > 0 ? "warn" : "neutral",
      },
      ...(primaryAction ? { primaryAction } : {}),
      blocks,
    };
  },
});

function setupResult(
  access: Awaited<ReturnType<AuthBackend["createInvitation"]>>,
): SetupResult {
  return {
    status:
      access.invitation.state === "sent"
        ? "Delivery provider accepted the invitation."
        : access.invitation.state === "failed"
          ? "Invitation saved, but delivery failed."
          : "Manual delivery: copy this link before closing. Send it privately to the invited person, then choose Review → Confirm delivered. They can’t register until you confirm.",
    setupUrl: access.registration?.setupUrl ?? null,
    expiresAt: access.registration
      ? new Date(access.registration.expiresAt * 1_000).toISOString()
      : null,
  };
}

type InvitationMutationResult = z.output<InvitationMutationResultSchema>;
type SetupResult = z.output<typeof invitationSetupResultSchema>;

/** What the Invitations tab and the agent's admin tools run, one place for both. */
export interface InvitationHandlers {
  read(input: z.input<InvitationQuerySchema>): Promise<InvitationsData>;
  /** With a peer, for a person known first through another brain. */
  create(
    caller: OperatorCaller | null,
    input: z.output<typeof createInvitationInputSchema> & { peerId?: string },
  ): Promise<SetupResult>;
  resend(
    caller: OperatorCaller | null,
    input: z.output<InvitationIdSchema>,
  ): Promise<SetupResult>;
  cancel(
    caller: OperatorCaller | null,
    input: z.output<InvitationIdSchema>,
  ): Promise<InvitationMutationResult>;
  prepareCancel(input: z.output<InvitationIdSchema>): PreparedConfirmation;
  confirmDelivery(
    caller: OperatorCaller | null,
    input: z.output<ManualConfirmationSchema>,
  ): Promise<InvitationMutationResult>;
}

export function createInvitationHandlers(
  runtime: Pick<ServiceRuntime, "auth">,
): InvitationHandlers {
  const auth = (): AuthBackend => requireAuthBackend(runtime);
  // Deliveries made by hand wait here for their confirmation, for Studio
  // and the agent alike.
  const pendingManualDeliveries = new Map<string, string>();
  const remember = (
    access: Awaited<ReturnType<AuthBackend["createInvitation"]>>,
  ): void => {
    if (
      access.invitation.state === "pending" &&
      access.registration?.deliveryAttemptId
    ) {
      pendingManualDeliveries.set(
        access.invitation.id,
        access.registration.deliveryAttemptId,
      );
    }
  };
  return {
    read: async (rawQuery): Promise<InvitationsData> => {
      const normalized = invitationQuerySchema.parse(rawQuery);
      const [users, channels] = await Promise.all([
        auth().listAdminUsers(),
        auth().listInvitationChannels(),
      ]);
      const availableChannels = channels.filter(
        (channel) => channel.deliveryModes.length > 0,
      );
      const invitations = users.filter((user) => user.invitation !== undefined);
      const pending = invitations.filter(
        (user) =>
          user.invitation &&
          !TERMINAL_INVITATION_STATES.has(user.invitation.state),
      );
      const history = invitations.filter(
        (user) =>
          user.invitation &&
          TERMINAL_INVITATION_STATES.has(user.invitation.state),
      );
      const selected = normalized.state === "pending" ? pending : history;
      const invitationRows = invitations.flatMap((user) => {
        const invitation = user.invitation;
        if (!invitation) return [];
        const destination =
          user.identities.find((identity) => identity.type !== "passkey")
            ?.label ??
          user.externalPeers[0]?.peerId ??
          "Not recorded";
        const deliveryAttemptId = pendingManualDeliveries.get(invitation.id);
        return [
          {
            id: invitation.id,
            displayName: user.displayName,
            role: user.role,
            state: invitation.state,
            destination,
            updatedAt:
              invitation.claimedAt ??
              invitation.cancelledAt ??
              invitation.expiredAt ??
              invitation.sentAt ??
              invitation.updatedAt,
            ...(deliveryAttemptId ? { deliveryAttemptId } : {}),
          },
        ];
      });
      const rowsById = new Map(invitationRows.map((row) => [row.id, row]));
      const selectedInvitation = normalized.selected
        ? rowsById.get(normalized.selected)
        : undefined;
      return {
        query: normalized,
        idempotencyKey: randomUUID(),
        channels: availableChannels.map((channel) => ({
          type: channel.type,
          displayName: channel.displayName,
          subjectLabel: channel.subjectLabel,
          deliveryModes: channel.deliveryModes,
        })),
        invitations: selected
          .slice(normalized.offset, normalized.offset + normalized.limit)
          .flatMap((user) => {
            const row = user.invitation
              ? rowsById.get(user.invitation.id)
              : undefined;
            return row ? [row] : [];
          }),
        ...(selectedInvitation ? { selectedInvitation } : {}),
        selectedTotal: selected.length,
        pendingCount: pending.length,
        historyCount: history.length,
        failureCount: pending.filter(
          (user) => user.invitation?.state === "failed",
        ).length,
      };
    },
    create: async (caller, input): Promise<SetupResult> => {
      const access = await auth().createInvitation(
        {
          idempotencyKey: input.idempotencyKey,
          displayName: input.displayName,
          role: input.role,
          ...(input.peerId ? { peerId: input.peerId } : {}),
          delivery: {
            type: input.deliveryType,
            subject: input.deliverySubject,
            ...(input.deliveryLabel ? { label: input.deliveryLabel } : {}),
            mode: input.deliveryMode,
          },
        },
        mutationContext(caller),
      );
      remember(access);
      return setupResult(access);
    },
    resend: async (caller, input): Promise<SetupResult> => {
      const access = await auth().resendInvitation(
        input.invitationId,
        mutationContext(caller),
      );
      remember(access);
      return setupResult(access);
    },
    cancel: async (caller, input): Promise<InvitationMutationResult> => {
      const invitation = await auth().cancelInvitation(
        input.invitationId,
        mutationContext(caller),
      );
      pendingManualDeliveries.delete(input.invitationId);
      return { invitationId: invitation.id, state: invitation.state };
    },
    prepareCancel: (input): PreparedConfirmation => ({
      summary: "Cancel this invitation and revoke its pending setup link?",
      revision: input.invitationId,
    }),
    confirmDelivery: async (
      caller,
      input,
    ): Promise<InvitationMutationResult> => {
      const invitation = await auth().confirmManualInvitationDelivery(
        input.invitationId,
        input.deliveryAttemptId,
        mutationContext(caller),
      );
      pendingManualDeliveries.delete(input.invitationId);
      return { invitationId: invitation.id, state: invitation.state };
    },
  };
}

export function createInvitationsTabSource(
  runtime: ServiceRuntime,
  handlers: InvitationHandlers = createInvitationHandlers(runtime),
): AdminWorkspaceSource {
  const registration = runtime.studio.source({
    definition: studioInvitationsWorkspace,
    bind: (bindingContext) =>
      studioInvitationsWorkspace.bind(bindingContext, {
        actions: [
          createInvitation.bind(bindingContext, ({ input, caller }) =>
            handlers.create(caller, input),
          ),
          resendInvitation.bind(bindingContext, ({ input, caller }) =>
            handlers.resend(caller, input),
          ),
          cancelInvitationAction.bind(
            bindingContext,
            ({ input, caller }) => handlers.cancel(caller, input),
            ({ input }) => handlers.prepareCancel(input),
          ),
          confirmManualDeliveryAction.bind(
            bindingContext,
            ({ input, caller }) => handlers.confirmDelivery(caller, input),
          ),
        ],
        load: ({ query }) => handlers.read(query.get(invitationQuerySchema)),
      }),
  });
  return adminWorkspaceSource(registration, studioInvitationsWorkspace.actions);
}
