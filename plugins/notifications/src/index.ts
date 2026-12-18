import {
  NOTIFICATION_FAILURES,
  notificationTransportCodeSchema,
  notificationRecipientSchema,
  notificationsSendContract,
  type sendNotificationSchema,
  type NotificationRecipient,
  type SendNotificationResult,
} from "@brains/contracts";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  alertChannels,
  alertRecipient,
  clearRecipientAction,
  notificationsWorkspace,
  sendTestAction,
  setRecipientAction,
  type StoredRecipient,
} from "./studio";

// An unset MAIL_TO drops `address` from brain.yaml during env
// interpolation, and deploy tooling may pass it as an empty string. A
// recipient without an address means "no default recipient", not an invalid
// plugin config — alerts then stay pending on the standard retry path.
const emptyRecipient: z.ZodPipe<
  z.ZodObject<{
    type: z.ZodLiteral<"email">;
    address: z.ZodOptional<z.ZodString>;
  }>,
  z.ZodTransform<undefined, { type: "email"; address?: string | undefined }>
> = z
  .object({ type: z.literal("email"), address: z.string().max(0).optional() })
  .transform((): undefined => undefined);

const notificationsConfigSchema: z.ZodObject<
  {
    defaultRecipient: z.ZodOptional<
      z.ZodUnion<[typeof emptyRecipient, typeof notificationRecipientSchema]>
    >;
  },
  z.core.$loose
> = z.looseObject({
  defaultRecipient: emptyRecipient.or(notificationRecipientSchema).optional(),
});

export type NotificationsConfig = z.output<typeof notificationsConfigSchema>;
export type NotificationsConfigInput = z.input<
  typeof notificationsConfigSchema
>;

type SendRequest = z.output<typeof sendNotificationSchema>;

/**
 * Delivers one notification to `recipient` through the transport registered
 * for its channel type. This plugin never names a transport, so a new one
 * becomes available by registering a delivery provider — no change here.
 */
async function deliver(
  runtime: ServiceRuntime,
  recipient: NotificationRecipient | undefined,
  request: Omit<SendRequest, "recipient">,
): Promise<SendNotificationResult> {
  const { logger } = runtime;
  // A refusal is an answer the sender acts on, not a failure: it arrives as
  // data. A fault in a transport still throws.
  if (!recipient) {
    logger.warn(NOTIFICATION_FAILURES.recipientMissing);
    return { status: "failed", failure: "recipient-missing" };
  }

  const provider = runtime.deliveryProvider(recipient.type);
  if (!provider || !(await provider.isAvailable())) {
    logger.warn(NOTIFICATION_FAILURES.transportMissing, {
      channelType: recipient.type,
    });
    return { status: "failed", failure: "transport-missing" };
  }

  const result = await provider.send({
    recipient: recipient.address,
    subject: request.title,
    text: request.body,
    ...(request.html ? { html: request.html } : {}),
    ...(request.replyTo ? { replyTo: request.replyTo } : {}),
    sensitivity: request.sensitivity,
    // Providers dedupe on this, so mint one when the caller has no natural
    // key rather than leaving retries to double-send.
    idempotencyKey: request.idempotencyKey ?? crypto.randomUUID(),
  });

  if (result.status !== "sent") {
    // The transport's failure code names the cause; it carries no message
    // content.
    logger.warn(NOTIFICATION_FAILURES.deliveryFailed, {
      transportCode: result.failureCode,
    });
    // A code outside the contract's vocabulary is left out rather than
    // passed on as free text.
    const transportCode = notificationTransportCodeSchema.safeParse(
      result.failureCode,
    );
    return {
      status: "failed",
      failure: "delivery-failed",
      ...(transportCode.success && { transportCode: transportCode.data }),
    };
  }

  return result.providerDeliveryId
    ? { status: "sent", deliveryId: result.providerDeliveryId }
    : { status: "sent" };
}

/** Where alerts go, read through the brain this runtime belongs to. */
function recipientFor(
  runtime: ServiceRuntime,
  stored: StoredRecipient,
  configured: NotificationRecipient | undefined,
): ReturnType<typeof alertRecipient> {
  return alertRecipient({
    stored,
    configured,
    channels: () =>
      alertChannels(
        runtime.channelDescriptors(),
        (type) => runtime.deliveryProvider(type) !== undefined,
      ),
    deliverable: async (type) =>
      (await runtime.deliveryProvider(type)?.isAvailable()) ?? false,
    deliverTest: (recipient) =>
      deliver(runtime, recipient, {
        title: "Test alert from your brain",
        body: "This is a test. Your brain's alerts, such as a new contact request, arrive here.",
        sensitivity: "normal",
      }),
  });
}

/**
 * Generic notification routing: delivers a notification to its recipient,
 * or else to the brain's default one, through the transport registered for
 * the recipient's channel type. The default is the address an admin set in
 * Studio under Brain → Notifications, else the configured one.
 */
const notificationsPackage: ServicePackageDefinition<
  typeof notificationsConfigSchema
> = defineServicePlugin(
  {
    id: "notifications",
    config: notificationsConfigSchema,
    setup: ({ runtimeState }) => ({
      // Kept in runtime state, which every process of the brain shares: the
      // worker sends with the address set in the web process.
      stored: runtimeState({
        namespace: "default-recipient",
        schema: notificationRecipientSchema,
      }),
    }),
  },
  {
    subscriptions: (context) => {
      const runtime = serviceRuntime(context);
      const recipients = recipientFor(
        runtime,
        context.state.stored,
        context.config.defaultRecipient,
      );
      // Answered in every process: durable jobs notify from the worker.
      runtime.answer(
        notificationsSendContract,
        async ({ request }): Promise<SendNotificationResult> =>
          deliver(
            runtime,
            request.recipient ?? (await recipients.current()),
            request,
          ),
        { everyProcess: true },
      );
      return [];
    },
    studioWorkspaces: (context) => {
      const recipients = recipientFor(
        serviceRuntime(context),
        context.state.stored,
        context.config.defaultRecipient,
      );
      return [
        notificationsWorkspace.bind(context, {
          load: () => recipients.status(),
          actions: [
            setRecipientAction.bind(context, ({ input }) =>
              recipients.set(input),
            ),
            clearRecipientAction.bind(context, () => recipients.clear()),
            sendTestAction.bind(context, () => recipients.sendTest()),
          ],
        }),
      ];
    },
  },
);

export default notificationsPackage;
