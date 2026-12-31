import {
  notificationRecipientSchema,
  type NotificationRecipient,
  type SendNotificationResult,
} from "@brains/contracts";
import {
  defineStudioWorkspace,
  defineWorkspaceAction,
  SdkError,
  type OperatorViewBlock,
  z,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";

/** The channel types a notification recipient can name, from its schema. */
const RECIPIENT_TYPES: readonly NotificationRecipient["type"][] =
  notificationRecipientSchema.options.map((option) => option.shape.type.value);

const channelSchema: z.ZodObject<{
  type: z.ZodEnum<{ email: "email"; matrix: "matrix" }>;
  displayName: z.ZodString;
  subjectLabel: z.ZodString;
}> = z.object({
  type: z.enum(RECIPIENT_TYPES),
  displayName: z.string(),
  subjectLabel: z.string(),
});

export type AlertChannel = z.output<typeof channelSchema>;

/** Where alerts go, where that came from, and what could carry them. */
export const alertRecipientSchema: z.ZodObject<{
  recipient: z.ZodNullable<typeof notificationRecipientSchema>;
  source: z.ZodEnum<{ studio: "studio"; config: "config"; none: "none" }>;
  configured: z.ZodNullable<typeof notificationRecipientSchema>;
  channels: z.ZodArray<typeof channelSchema>;
  deliverable: z.ZodBoolean;
}> = z.object({
  recipient: notificationRecipientSchema.nullable(),
  source: z.enum(["studio", "config", "none"]),
  configured: notificationRecipientSchema.nullable(),
  /** The channels a registered transport delivers to. */
  channels: z.array(channelSchema),
  /** Whether a transport can deliver to the current recipient now. */
  deliverable: z.boolean(),
});

export type AlertRecipientStatus = z.output<typeof alertRecipientSchema>;

type SetRecipientInput = z.ZodObject<{
  type: z.ZodEnum<{ email: "email"; matrix: "matrix" }>;
  address: z.ZodString;
}>;
type NoInput = z.ZodObject<Record<never, never>>;

export const setRecipientAction: WorkspaceActionDefinition<
  "set-recipient",
  SetRecipientInput,
  z.ZodObject<{ set: z.ZodBoolean }>
> = defineWorkspaceAction({
  name: "set-recipient",
  label: "Set address",
  permission: "admin",
  input: z.object({
    type: z.enum(RECIPIENT_TYPES).describe("The channel alerts go through"),
    address: z
      .string()
      .trim()
      .min(1)
      .max(320)
      .describe(
        "An email address, or a Matrix user ID such as @name:example.org",
      ),
  }),
  output: z.object({ set: z.boolean() }),
});

export const clearRecipientAction: WorkspaceActionDefinition<
  "clear-recipient",
  NoInput,
  z.ZodObject<{ cleared: z.ZodBoolean }>
> = defineWorkspaceAction({
  name: "clear-recipient",
  label: "Use configured address",
  permission: "admin",
  input: z.object({}),
  output: z.object({ cleared: z.boolean() }),
});

export const sendTestAction: WorkspaceActionDefinition<
  "send-test",
  NoInput,
  z.ZodObject<{ sent: z.ZodBoolean }>
> = defineWorkspaceAction({
  name: "send-test",
  label: "Send a test",
  permission: "admin",
  input: z.object({}),
  output: z.object({ sent: z.boolean() }),
});

const SOURCE_LABEL: Record<AlertRecipientStatus["source"], string> = {
  studio: "Set in Studio",
  config: "From configuration",
  none: "No address",
};

type AlertsAction =
  | typeof setRecipientAction
  | typeof clearRecipientAction
  | typeof sendTestAction;
type AlertsBlock = OperatorViewBlock<AlertsAction>;
type AlertsControl = Extract<AlertsBlock, { type: "actions" }>["items"][number];

/** Set or change the address, among the channels a transport delivers to. */
function setControl(data: AlertRecipientStatus): AlertsControl[] {
  const { recipient, channels } = data;
  const first = channels[0];
  if (!first) return [];
  return [
    {
      action: setRecipientAction,
      input: recipient
        ? { type: recipient.type, address: recipient.address }
        : { type: first.type },
      form: {
        presentation: "disclosure",
        submitLabel: recipient ? "Change address" : "Set address",
        fields: {
          type: {
            label: "Channel",
            control: "select",
            options: channels.map((channel) => ({
              value: channel.type,
              label: channel.displayName,
            })),
          },
          address: {
            label: "Address",
            control: "text",
            labelBy: {
              field: "type",
              values: channels.map((channel) => ({
                value: channel.type,
                label: channel.subjectLabel,
              })),
            },
          },
        },
      },
    },
  ];
}

function alertsBlocks(data: AlertRecipientStatus): AlertsBlock[] {
  const { recipient, configured, channels } = data;
  const channelName = (type: string): string =>
    channels.find((channel) => channel.type === type)?.displayName ?? type;
  const blocks: AlertsBlock[] = [];
  if (!recipient)
    blocks.push({
      type: "notice",
      id: "alerts-no-address",
      tone: "warn",
      text: "No address is set, so alerts are not delivered.",
    });
  else {
    if (!data.deliverable)
      blocks.push({
        type: "notice",
        id: "alerts-undeliverable",
        tone: "warn",
        text: "Nothing can deliver to this address right now, so alerts are not delivered.",
      });
    blocks.push({
      type: "key-values",
      id: "alerts-recipient",
      items: [
        { label: "Sends to", value: recipient.address },
        { label: "Channel", value: channelName(recipient.type) },
        {
          label: "Set",
          value:
            data.source === "studio"
              ? "In Studio"
              : "From the brain's configuration",
        },
        ...(data.source === "studio" && configured
          ? [{ label: "Configured address", value: configured.address }]
          : []),
      ],
    });
  }
  if (channels.length === 0)
    blocks.push({
      type: "notice",
      id: "alerts-no-channel",
      tone: "warn",
      text: "No channel that can carry alerts, such as email, is set up in this brain.",
    });
  const clear: AlertsControl[] =
    data.source !== "studio"
      ? []
      : configured
        ? [{ action: clearRecipientAction, input: {} }]
        : [
            {
              action: clearRecipientAction,
              input: {},
              label: "Remove address",
              destructive: true,
            },
          ];
  blocks.push({
    type: "actions",
    id: "alerts-actions",
    items: [
      ...setControl(data),
      ...(recipient ? [{ action: sendTestAction, input: {} }] : []),
      ...clear,
    ],
  });
  return blocks;
}

/** Alerts, under Settings: where the brain's alerts go. */
export const notificationsWorkspace: ReturnType<
  typeof defineStudioWorkspace<
    "notifications",
    typeof alertRecipientSchema,
    [
      typeof setRecipientAction,
      typeof clearRecipientAction,
      typeof sendTestAction,
    ]
  >
> = defineStudioWorkspace({
  id: "notifications",
  label: "Alerts",
  description: "Where the brain writes when something needs you.",
  keywords: ["Notifications", "Alert email", "Notification address"],
  priority: 55,
  permission: "admin",
  section: "settings",
  data: alertRecipientSchema,
  actions: [setRecipientAction, clearRecipientAction, sendTestAction],
  view: ({ data }) => ({
    kicker: "Where the brain sends its alerts",
    title: "Alerts",
    description:
      "Alerts, such as a new contact request, go to one address. Set it here, or leave it to the brain's configuration.",
    status: {
      label: SOURCE_LABEL[data.source],
      tone: data.recipient && data.deliverable ? "good" : "warn",
    },
    blocks: alertsBlocks(data),
  }),
});

/** The store holding the address set in Studio, by the one key it uses. */
export interface StoredRecipient {
  get(key: string): Promise<NotificationRecipient | null>;
  set(key: string, value: NotificationRecipient): Promise<void>;
  delete(key: string): Promise<boolean>;
}

/** What the recipient handlers read from the brain. */
export interface AlertRecipientDependencies {
  readonly stored: StoredRecipient;
  readonly configured: NotificationRecipient | undefined;
  /** The channels registered transports deliver to. */
  channels(): AlertChannel[];
  /** Whether a transport can deliver to this channel now. */
  deliverable(type: NotificationRecipient["type"]): Promise<boolean>;
  /** Sends a test alert through the same path every notification takes. */
  deliverTest(
    recipient: NotificationRecipient | undefined,
  ): Promise<SendNotificationResult>;
}

const STORED_KEY = "default";

const FORMAT_REFUSAL: Record<NotificationRecipient["type"], string> = {
  email: "That is not an email address.",
  matrix: "That is not a Matrix user ID, such as @name:example.org.",
};

function refuse(publicMessage: string): never {
  throw new SdkError("invalid_input", { publicMessage });
}

/** The channels of `descriptors` a recipient can name. */
export function alertChannels(
  descriptors: readonly {
    type: string;
    displayName: string;
    subjectLabel?: string | undefined;
  }[],
  hasTransport: (type: string) => boolean,
): AlertChannel[] {
  return descriptors.flatMap((descriptor) => {
    const type = RECIPIENT_TYPES.find((known) => known === descriptor.type);
    return type && hasTransport(type)
      ? [
          {
            type,
            displayName: descriptor.displayName,
            subjectLabel: descriptor.subjectLabel ?? descriptor.displayName,
          },
        ]
      : [];
  });
}

/**
 * Where alerts go: the address set in Studio, else the configured one. What
 * Studio and the agent's workspace tools run, one place for both.
 */
export function alertRecipient(dependencies: AlertRecipientDependencies): {
  current(): Promise<NotificationRecipient | undefined>;
  status(): Promise<AlertRecipientStatus>;
  set(input: {
    type: NotificationRecipient["type"];
    address: string;
  }): Promise<{
    set: boolean;
  }>;
  clear(): Promise<{ cleared: boolean }>;
  sendTest(): Promise<{ sent: boolean }>;
} {
  const { stored, configured } = dependencies;
  const current = async (): Promise<NotificationRecipient | undefined> =>
    (await stored.get(STORED_KEY)) ?? configured;
  return {
    current,
    status: async (): Promise<AlertRecipientStatus> => {
      const studio = await stored.get(STORED_KEY);
      const recipient = studio ?? configured ?? null;
      return {
        recipient,
        source: studio ? "studio" : configured ? "config" : "none",
        configured: configured ?? null,
        channels: dependencies.channels(),
        deliverable: recipient
          ? await dependencies.deliverable(recipient.type)
          : false,
      };
    },
    set: async (input): Promise<{ set: boolean }> => {
      if (
        !dependencies.channels().some((channel) => channel.type === input.type)
      )
        refuse("This brain cannot deliver alerts to that channel.");
      const recipient = notificationRecipientSchema.safeParse(input);
      if (!recipient.success) refuse(FORMAT_REFUSAL[input.type]);
      await stored.set(STORED_KEY, recipient.data);
      return { set: true };
    },
    clear: async (): Promise<{ cleared: boolean }> => ({
      cleared: await stored.delete(STORED_KEY),
    }),
    sendTest: async (): Promise<{ sent: boolean }> => {
      const result = await dependencies.deliverTest(await current());
      if (result.status === "sent") return { sent: true };
      switch (result.failure) {
        case "recipient-missing":
          return refuse("Set an address first.");
        case "transport-missing":
          return refuse("Nothing can deliver to this address right now.");
        case "delivery-failed":
          return refuse(
            result.transportCode
              ? `The test alert was not delivered (${result.transportCode}).`
              : "The test alert was not delivered.",
          );
      }
    },
  };
}
