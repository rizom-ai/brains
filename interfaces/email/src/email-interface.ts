import {
  authPrincipalResolveContract,
  createExternalActorId,
  emailSourceReadContract,
  inboundEmailContract,
  type EmailSourceReadRequest,
  type EmailSourceReadResponse,
  type InboundEmailSender,
} from "@brains/contracts";
import {
  interfaceRuntime,
  withChannels,
  withDaemon,
  withWebRoutes,
  OwnerConnection,
  type FirstPartySlotContext,
  type InterfaceRuntime,
  type ChannelDeliveryInput,
  type ChannelDeliveryResult,
  type DaemonHealth,
  type ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import type { PluginPackageDefinition } from "@brains/sdk";
import { defineInterface } from "@brains/sdk/interfaces";
import { getErrorMessage } from "@brains/utils/error";
import { type FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import {
  createInboundEmailClient,
  InboundEmailHold,
  intakeInboundEmail,
  emailImapConfigSchema,
  type EmailImapConfig,
  type InboundEmailClientFactory,
  type InboundEmailCursor,
  inboundEmailCursorSchema,
} from "./inbound-email";
import {
  InboundEmailSupervisor,
  type InboundEmailSleep,
} from "./inbound-supervisor";
import {
  EmailSourceLocatorStore,
  emailSourceLocatorSchema,
} from "./source-locator-store";
import { readEmailSource } from "./source-reader";
import {
  createSmtpTransport,
  formatSender,
  senderOf,
  sendWithSmtp,
  type SmtpTransportFactory,
} from "./smtp";

/**
 * How long intake may stay held at one email before the listener reports
 * itself unhealthy: past it, mail is stuck rather than briefly delayed.
 */
export const INBOUND_EMAIL_HELD_THRESHOLD_MS: number = 30 * 60_000;

// Unset env vars interpolate to empty strings in brain.yaml; an optional
// outbound setting left empty means "absent", not invalid — inbound-only
// postures must still boot.
const optionalConfigString: z.ZodOptional<
  z.ZodUnion<
    [z.ZodPipe<z.ZodString, z.ZodTransform<undefined, string>>, z.ZodString]
  >
> = z
  .string()
  .max(0)
  .transform((): undefined => undefined)
  .or(z.string().min(1))
  .optional();

type SmtpConfigSchema = z.ZodObject<{
  host: typeof optionalConfigString;
  port: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
  user: typeof optionalConfigString;
  password: typeof optionalConfigString;
}>;
/** The relay an SMTP transport hands mail to. Port 587 takes STARTTLS,
 * which is required; port 465 takes implicit TLS. */
const smtpConfigSchema: SmtpConfigSchema = z.object({
  host: optionalConfigString,
  port: z.coerce.number().int().min(1).max(65_535).default(587),
  user: optionalConfigString,
  password: optionalConfigString,
});

export const emailConfigSchema: z.ZodObject<{
  ownerResend: z.ZodOptional<z.ZodBoolean>;
  transport: z.ZodDefault<z.ZodEnum<{ resend: "resend"; smtp: "smtp" }>>;
  apiKey: typeof optionalConfigString;
  from: typeof optionalConfigString;
  smtp: z.ZodOptional<SmtpConfigSchema>;
  imap: z.ZodOptional<typeof emailImapConfigSchema>;
}> = z.object({
  ownerResend: z.boolean().optional(),
  transport: z.enum(["resend", "smtp"]).default("resend"),
  apiKey: optionalConfigString,
  /** The address mail is sent from; the brain's name goes before it. */
  from: optionalConfigString,
  smtp: smtpConfigSchema.optional(),
  imap: emailImapConfigSchema.optional(),
});

export type EmailConfig = z.output<typeof emailConfigSchema>;
export type EmailConfigInput = z.input<typeof emailConfigSchema>;

const mailKey = z
  .string()
  .trim()
  .regex(/^re_[\w-]+$/)
  .max(512);
const mail = z.strictObject({ apiKey: mailKey, from: z.email() });
const mailInput = mail.extend({ apiKey: mailKey.optional() });
function mailConnection(
  runtime: InterfaceRuntime,
  config: EmailConfig,
  fetcher: FetchLike,
): OwnerConnection<z.output<typeof mail>, z.output<typeof mailInput>> {
  return new OwnerConnection(runtime, {
    surface: {
      kind: "connection",
      id: "mail",
      title: "Outgoing email",
      group: "Email",
      description: "Send invitations and notifications with Resend.",
      guidance:
        "Use a Resend key with domain read and sending access. Testing checks your domain without sending mail. Pausing stops new invitations and notifications by email.",
      limit: 1,
      fields: [
        { kind: "secret", key: "apiKey", label: "Resend API key" },
        { kind: "email", key: "from", label: "Sender address" },
      ],
    },
    delegated: Boolean(
      config.ownerResend &&
      config.transport === "resend" &&
      !config.smtp &&
      !config.apiKey &&
      !config.from,
    ),
    schema: mail,
    input: mailInput,
    describe: ({ from }) => ({ identity: from, values: { from } }),
    prepare: async (
      { apiKey, from },
      previous,
    ): Promise<z.output<typeof mail>> => {
      const key = apiKey ?? previous?.apiKey;
      if (!key) throw new Error("Missing mail key");
      const response = await fetcher("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      });
      if (!response.ok) throw new Error("Domain check failed");
      const { data } = z
        .object({
          data: z.array(z.object({ name: z.string(), status: z.string() })),
        })
        .parse(await response.json());
      if (
        !data.some(
          (domain) =>
            domain.status === "verified" &&
            domain.name.toLowerCase() === from.split("@")[1]?.toLowerCase(),
        )
      )
        throw new Error("Verify sender domain first");
      return { apiKey: key, from };
    },
  });
}

const resendEmailResponseSchema: z.ZodObject<
  { id: z.ZodOptional<z.ZodString> },
  z.core.$loose
> = z.looseObject({
  id: z.string().trim().min(1).max(1_000).optional(),
});

type EmailDeliveryThreading = NonNullable<ChannelDeliveryInput["threading"]>;
const emailMessageIdSchema: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(2_000)
  .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value), {
    message: "Email threading identifiers cannot contain controls",
  });
const emailDeliveryThreadingSchema: z.ZodObject<
  {
    inReplyTo: z.ZodString;
    references: z.ZodArray<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  inReplyTo: emailMessageIdSchema,
  references: z.array(emailMessageIdSchema).max(100),
});

function expectEmailDeliveryThreading(
  value: z.output<typeof emailDeliveryThreadingSchema>,
): EmailDeliveryThreading {
  return value;
}
void expectEmailDeliveryThreading;

function expectEmailDeliveryThreadingInput(
  value: EmailDeliveryThreading,
): z.input<typeof emailDeliveryThreadingSchema> {
  return value;
}
void expectEmailDeliveryThreadingInput;

export type EmailSendResult =
  { status: "sent"; id?: string } | { status: "failed"; code: string };

/** Resend's error name only: its message can name addresses or domains. */
const resendErrorSchema = z.object({
  name: z.string().regex(/^[a-z_]{1,64}$/),
});

async function resendFailureCode(response: Response): Promise<string> {
  const body: unknown = await response.json().catch((): undefined => {
    // A body that is not JSON still has its status.
    return undefined;
  });
  const parsed = resendErrorSchema.safeParse(body);
  return parsed.success
    ? `resend_${parsed.data.name}`
    : `resend_http_${response.status}`;
}

/**
 * Whether a failed delivery must keep recipient and subject out of the logs.
 *
 * Only an explicit "normal" opts out. A caller that never considered
 * sensitivity gets the safe treatment rather than leaking an address.
 */
export function shouldRedactDelivery(
  sensitivity: ChannelDeliveryInput["sensitivity"],
): boolean {
  return sensitivity !== "normal";
}

export interface EmailInterfaceDependencies {
  fetchImpl?: FetchLike;
  smtpTransportFactory?: SmtpTransportFactory;
  /** The wait before an SMTP send is tried again; it grows each time. */
  retryDelayMs?: number;
  imapClientFactory?: InboundEmailClientFactory;
  inboundSleep?: InboundEmailSleep;
  /** The clock health measures a held intake by; defaults to Date.now. */
  now?: () => number;
}

/** What a mailbox keeps: the IMAP cursor and where each source can be read. */
interface InboundStores {
  readonly config: EmailImapConfig;
  readonly cursor: ClassRuntimeStateStore<InboundEmailCursor>;
  readonly sourceLocators: EmailSourceLocatorStore;
}

/** The mailbox the interface reads, when it is configured with one. */
interface EmailState {
  readonly inbound: InboundStores | undefined;
}

type EmailSlotContext = FirstPartySlotContext<EmailConfig, EmailState>;

export type EmailInterfaceDefinition = PluginPackageDefinition<
  typeof emailConfigSchema,
  "interface"
>;

/**
 * The Email interface: the email channel and its Resend sender, and, with a
 * mailbox, the IMAP listener that hands inbound mail to the brain and the
 * source reads an Admin asks for. The collaborators default to the real
 * ones; a test hands its own.
 */
export function createEmailInterface(
  dependencies: EmailInterfaceDependencies = {},
): EmailInterfaceDefinition {
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const smtpTransportFactory =
    dependencies.smtpTransportFactory ?? createSmtpTransport;
  const retryDelayMs = dependencies.retryDelayMs ?? 1_000;
  const imapClientFactory =
    dependencies.imapClientFactory ?? createInboundEmailClient;
  const inboundSleep = dependencies.inboundSleep;
  const now = dependencies.now ?? Date.now;

  const email = defineInterface({
    id: "email",
    config: emailConfigSchema,
    setup: (context): EmailState => {
      const imap = context.config.imap;
      if (!imap) return { inbound: undefined };
      const runtime = interfaceRuntime(context);
      const inbound: InboundStores = {
        config: imap,
        cursor: runtime.classRuntimeState.scoped({
          namespace: "email.inbound.uid-cursor",
          schema: inboundEmailCursorSchema,
        }),
        sourceLocators: new EmailSourceLocatorStore(
          runtime.classRuntimeState.scoped({
            namespace: "email.inbound.source-locators",
            schema: emailSourceLocatorSchema,
          }),
        ),
      };
      runtime.answer(emailSourceReadContract, async ({ request }) =>
        readSource(inbound, imapClientFactory, request),
      );
      return { inbound };
    },
  });

  /** The IMAP listener, email:email, when the interface has a mailbox. */
  const withListener = withDaemon(email, (context: EmailSlotContext) => {
    const { inbound } = context.state;
    if (!inbound) return undefined;
    const runtime = interfaceRuntime(context);
    const { logger } = runtime;
    const hold = new InboundEmailHold(now);
    const supervisor = new InboundEmailSupervisor({
      config: inbound.config,
      createClient: imapClientFactory,
      intake: async (client, selection): Promise<number> =>
        intakeInboundEmail(client, selection, {
          cursor: inbound.cursor,
          publish: async (message) =>
            runtime.request(inboundEmailContract, message),
          resolveSender: async (
            address,
          ): Promise<InboundEmailSender | undefined> =>
            resolveInboundSender(runtime, address),
          recordSourceLocator: async (sourceRef, mailbox, uid) =>
            inbound.sourceLocators.record(sourceRef, mailbox, uid),
          pruneSourceLocators: async () => inbound.sourceLocators.prune(),
          hold,
          backfillDays: inbound.config.backfillDays,
          now,
          logger,
        }),
      logger,
      ...(inboundSleep ? { sleep: inboundSleep } : {}),
    });

    return {
      id: "email",
      start: async (): Promise<void> => {
        // Every plugin has registered by the time daemons start, so whether
        // anything answers email:inbound is settled. Without an owner, intake
        // would stop at the first email and never move on.
        if (!runtime.hasOwner(inboundEmailContract)) {
          throw new Error(
            `Inbound email needs a package that answers ${inboundEmailContract.name}: add email-workflows to the brain, or remove the email interface's imap settings`,
          );
        }
        try {
          await supervisor.start();
          logger.info(
            supervisor.isConnected()
              ? "Inbound email listener connected"
              : "Inbound email listener started; awaiting connection",
          );
        } catch {
          throw new Error("Inbound email listener failed to start");
        }
      },
      stop: async (): Promise<void> => {
        try {
          await supervisor.stop();
          logger.info("Inbound email listener disconnected");
        } catch {
          throw new Error("Inbound email listener failed to disconnect");
        }
      },
      healthCheck: async (): Promise<DaemonHealth> =>
        listenerHealth(supervisor, hold.heldForMs()),
    };
  });

  /**
   * The Email channel and its sender, over Resend or an SMTP relay.
   * Registered in the worker too, so contact alerts and other background
   * jobs can send email.
   */
  const managed = withWebRoutes(withListener, (context: EmailSlotContext) =>
    context.config.ownerResend
      ? mailConnection(
          interfaceRuntime(context),
          context.config,
          fetchImpl,
        ).routes()
      : [],
  );
  return withChannels(managed, (context) => {
    const { config } = context;
    const descriptor = {
      type: "email",
      displayName: "Email",
      subjectLabel: "Email address",
      subjectPattern: {
        source: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
        flags: "i",
      },
      manualDelivery: true,
    };
    const runtime = interfaceRuntime(context);
    const transport = transportOf(config, {
      fetchImpl,
      smtpTransportFactory,
      retryDelayMs,
    });
    if (
      !transport &&
      config.ownerResend &&
      config.transport === "resend" &&
      !config.smtp &&
      !config.apiKey &&
      !config.from
    ) {
      const connection = mailConnection(runtime, config, fetchImpl);
      return [
        {
          descriptor,
          delivery: {
            isAvailable: async () => Boolean(await connection.active()),
            send: async (
              input: ChannelDeliveryInput,
            ): Promise<ChannelDeliveryResult> => {
              const current = await connection.active();
              if (!current)
                return {
                  status: "failed" as const,
                  failureCode: "mail:disabled",
                };
              return deliver(
                { kind: "resend", fetchImpl, ...current },
                senderOf(runtime.identity.getProfile().name, current.from),
                runtime.logger,
                input,
              );
            },
          },
        },
      ];
    }
    if (!transport) {
      runtime.logger.warn(
        config.transport === "smtp"
          ? "Email interface transport is disabled because the SMTP relay or from is missing"
          : "Email interface transport is disabled because apiKey or from is missing",
      );
      return [{ descriptor }];
    }
    const { logger } = runtime;
    // Every message is sent under the brain's own name, read at send time,
    // so a renamed brain needs no restart.
    const sender = (): { name: string; address: string } =>
      senderOf(runtime.identity.getProfile().name, transport.from);
    // The one way to send email. Senders resolve this provider by channel
    // type rather than publishing to a transport-specific channel, so they
    // never need to know the transport exists.
    return [
      {
        descriptor,
        delivery: {
          isAvailable: async (): Promise<boolean> => true,
          send: async (input: ChannelDeliveryInput) =>
            deliver(transport, sender(), logger, input),
        },
      },
    ];
  });
}

/**
 * The listener's health: unhealthy while disconnected, or once intake has
 * been held at one email past {@link INBOUND_EMAIL_HELD_THRESHOLD_MS}. It
 * names how long, never the email.
 */
function listenerHealth(
  supervisor: InboundEmailSupervisor,
  heldForMs: number | undefined,
): DaemonHealth {
  const connected = supervisor.isConnected();
  const stuck =
    heldForMs !== undefined && heldForMs > INBOUND_EMAIL_HELD_THRESHOLD_MS;
  const message = !connected
    ? supervisor.isRunning()
      ? "Inbound email listener awaiting connection"
      : "Inbound email listener disconnected"
    : stuck
      ? `Inbound email intake has been held for ${Math.floor(heldForMs / 60_000)} minutes`
      : "Inbound email listener connected";
  return {
    status: connected && !stuck ? "healthy" : "error",
    message,
    lastCheck: new Date(),
    ...(heldForMs === undefined ? {} : { details: { heldForMs } }),
  };
}

async function resolveInboundSender(
  runtime: InterfaceRuntime,
  address: string,
): Promise<InboundEmailSender | undefined> {
  const resolution = await runtime.request(authPrincipalResolveContract, {
    actor: {
      kind: "external",
      externalActorId: createExternalActorId(
        "email",
        address.trim().toLowerCase(),
      ),
    },
  });
  const principal =
    resolution.status === "answered" ? resolution.data.principal : undefined;
  return principal
    ? {
        personId: principal.personId,
        displayName: principal.displayName,
        permissionLevel: principal.permissionLevel,
      }
    : undefined;
}

async function readSource(
  inbound: InboundStores,
  imapClientFactory: InboundEmailClientFactory,
  request: EmailSourceReadRequest,
): Promise<EmailSourceReadResponse> {
  if (request.actor.permissionLevel !== "admin") {
    return { kind: "unavailable" };
  }

  try {
    const locator = await inbound.sourceLocators.resolve(request.sourceRef);
    if (!locator) return { kind: "unavailable" };
    const timeout = AbortSignal.timeout(10_000);
    const signal = request.signal
      ? AbortSignal.any([request.signal, timeout])
      : timeout;
    // readEmailSource parses its own success path and returns
    // EmailSourceReadResponse, which is z.output of this same schema — so
    // the compiler already guarantees the shape and re-parsing here only
    // re-trims strings that were trimmed one call ago.
    return await readEmailSource(
      inbound.config,
      imapClientFactory,
      locator,
      signal,
    );
  } catch {
    // One fixed outcome for every failure: a caller must not learn from
    // it whether the message exists or the mailbox refused us.
    return { kind: "unavailable" };
  }
}

interface ResendTransport {
  readonly kind: "resend";
  readonly apiKey: string;
  readonly from: string;
  readonly fetchImpl: FetchLike;
}

interface SmtpTransportConfig {
  readonly kind: "smtp";
  readonly from: string;
  readonly send: (
    message: Parameters<typeof sendWithSmtp>[1],
  ) => Promise<EmailSendResult>;
}

type OutboundTransport = ResendTransport | SmtpTransportConfig;

/** The configured way out, or none when a setting it needs is missing. */
function transportOf(
  config: EmailConfig,
  dependencies: {
    fetchImpl: FetchLike;
    smtpTransportFactory: SmtpTransportFactory;
    retryDelayMs: number;
  },
): OutboundTransport | undefined {
  if (!config.from) return undefined;
  if (config.transport === "resend")
    return config.apiKey
      ? {
          kind: "resend",
          apiKey: config.apiKey,
          from: config.from,
          fetchImpl: dependencies.fetchImpl,
        }
      : undefined;
  const smtp = config.smtp;
  if (!smtp?.host) return undefined;
  const options = {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    ...(smtp.port === 465 ? {} : { requireTLS: true }),
    auth: { user: smtp.user ?? "", pass: smtp.password ?? "" },
  };
  return {
    kind: "smtp",
    from: config.from,
    // One connection per message: the brain sends little, and a held
    // connection would outlive a relay that dropped it.
    send: async (message): Promise<EmailSendResult> => {
      const transport = dependencies.smtpTransportFactory(options);
      try {
        return await sendWithSmtp(
          transport,
          message,
          dependencies.retryDelayMs,
        );
      } finally {
        transport.close();
      }
    },
  };
}

async function deliver(
  transport: OutboundTransport,
  sender: { name: string; address: string },
  logger: InterfaceRuntime["logger"],
  input: ChannelDeliveryInput,
): Promise<
  | { status: "sent"; providerDeliveryId?: string }
  | {
      status: "failed";
      failureCode: string;
    }
> {
  const secret = shouldRedactDelivery(input.sensitivity);

  try {
    const message = {
      to: input.recipient,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.threading
        ? { threading: emailDeliveryThreadingSchema.parse(input.threading) }
        : {}),
      // An address only: never a header line of its own.
      ...(input.replyTo ? { replyTo: z.email().parse(input.replyTo) } : {}),
      idempotencyKey: input.idempotencyKey,
    };
    const result =
      transport.kind === "resend"
        ? await sendWithResend(transport, formatSender(sender), message)
        : await transport.send({
            from: sender,
            to: message.to,
            subject: message.subject,
            text: message.text,
            ...(message.html ? { html: message.html } : {}),
            ...(message.replyTo ? { replyTo: message.replyTo } : {}),
            ...(message.threading
              ? {
                  headers: {
                    "In-Reply-To": message.threading.inReplyTo,
                    References: message.threading.references.join(" "),
                  },
                }
              : {}),
          });
    if (result.status === "sent")
      return {
        status: "sent" as const,
        ...(result.id ? { providerDeliveryId: result.id } : {}),
      };
    logger.warn(
      secret
        ? "Email delivery failed for a secret message"
        : "Email delivery failed",
      {
        failureCode: result.code,
        ...(secret ? {} : { to: input.recipient, subject: input.subject }),
      },
    );
    return { status: "failed" as const, failureCode: result.code };
  } catch (error) {
    if (secret) {
      logger.warn("Email delivery failed for a secret message");
    } else {
      logger.warn("Email delivery failed", {
        to: input.recipient,
        subject: input.subject,
        error: getErrorMessage(error),
      });
    }
    return {
      status: "failed" as const,
      failureCode: "email_delivery_failed",
    };
  }
}

async function sendWithResend(
  resend: ResendTransport,
  from: string,
  input: {
    to: string;
    subject: string;
    text: string;
    html?: string | undefined;
    threading?: EmailDeliveryThreading | undefined;
    replyTo?: string | undefined;
    idempotencyKey?: string | undefined;
  },
): Promise<EmailSendResult> {
  const response = await resend.fetchImpl("https://api.resend.com/emails", {
    redirect: "error",
    method: "POST",
    headers: {
      Authorization: `Bearer ${resend.apiKey}`,
      "Content-Type": "application/json",
      ...(input.idempotencyKey
        ? { "Idempotency-Key": input.idempotencyKey }
        : {}),
    },
    body: JSON.stringify({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      ...(input.threading
        ? {
            headers: {
              "In-Reply-To": input.threading.inReplyTo,
              References: input.threading.references.join(" "),
            },
          }
        : {}),
    }),
  });

  if (!response.ok) {
    return { status: "failed", code: await resendFailureCode(response) };
  }

  const body = resendEmailResponseSchema.parse(await response.json());
  return body.id ? { status: "sent", id: body.id } : { status: "sent" };
}
