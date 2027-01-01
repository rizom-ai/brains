import { createTransport } from "nodemailer";
import { neverConnected } from "@brains/utils/never-connected";
import { z } from "@brains/utils/zod";

/** How the brain reaches its SMTP relay. */
export interface SmtpOptions {
  readonly host: string;
  readonly port: number;
  /** Implicit TLS (port 465); otherwise STARTTLS, which is required. */
  readonly secure: boolean;
  readonly requireTLS?: boolean;
  readonly forceAuth?: boolean;
  readonly connectionTimeout?: number;
  readonly greetingTimeout?: number;
  readonly socketTimeout?: number;
  readonly auth: { readonly user: string; readonly pass: string };
}

export function smtpOptions(
  relay: {
    host: string;
    port: number;
    user?: string | undefined;
    password?: string | undefined;
  },
  delegated = false,
): SmtpOptions {
  const { host, port, user, password } = relay;
  return {
    host,
    port,
    secure: port === 465,
    ...(port === 465 ? {} : { requireTLS: true }),
    auth: { user: user ?? "", pass: password ?? "" },
    ...(delegated
      ? {
          forceAuth: true,
          connectionTimeout: 12000,
          greetingTimeout: 12000,
          socketTimeout: 15000,
        }
      : {}),
  };
}

/** One message as the relay is handed it. */
export interface SmtpMessage {
  readonly from: { readonly name: string; readonly address: string };
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
  readonly replyTo?: string;
  readonly headers?: Record<string, string>;
}

/** A connection to the relay: what the brain uses of nodemailer's. */
export interface SmtpTransport {
  verify(): Promise<void>;
  sendMail(message: SmtpMessage): Promise<{ messageId?: string }>;
  close(): void;
}

export type SmtpTransportFactory = (options: SmtpOptions) => SmtpTransport;

export const createSmtpTransport: SmtpTransportFactory = (options) => {
  const transport = createTransport(options);
  return {
    verify: async (): Promise<void> => {
      await transport.verify();
    },
    sendMail: async (message): Promise<{ messageId?: string }> => {
      const info: unknown = await transport.sendMail(message);
      const parsed = z.object({ messageId: z.string() }).safeParse(info);
      return parsed.success ? { messageId: parsed.data.messageId } : {};
    },
    close: (): void => transport.close(),
  };
};

/** What nodemailer says of a failure, never its message, which can quote
 * addresses. */
const smtpErrorSchema = z.object({
  code: z
    .string()
    .regex(/^[A-Z_]{1,32}$/)
    .optional(),
  responseCode: z.number().int().min(100).max(599).optional(),
});

/** Nodemailer can report CONN even after sending DATA. Only retry errors
 * known to precede delivery, or explicit temporary refusals. A relay that
 * was never reached has the code of any broken connection, ESOCKET: that
 * one is told by the call the system refused. */
const BEFORE_DELIVERY: ReadonlySet<string> = new Set([
  "EDNS",
  "ETLS",
  "ECONNREFUSED",
]);

export type SmtpSendResult =
  { status: "sent"; id?: string } | { status: "failed"; code: string };

function classify(error: unknown): { code: string; transient: boolean } {
  const parsed = smtpErrorSchema.safeParse(error);
  const { code, responseCode } = parsed.success ? parsed.data : {};
  if (responseCode !== undefined && responseCode >= 400)
    return { code: `smtp_${responseCode}`, transient: responseCode < 500 };
  if (code && BEFORE_DELIVERY.has(code))
    return { code: `smtp_${code.toLowerCase()}`, transient: true };
  if (neverConnected(error))
    return { code: "smtp_not_connected", transient: true };
  if (code === "EAUTH" || code === "EENVELOPE")
    return { code: `smtp_${code.toLowerCase()}`, transient: false };
  return { code: "smtp_delivery_unconfirmed", transient: false };
}

const ATTEMPTS = 3;

/**
 * Hand one message to the relay. A temporary refusal or a connection that
 * never got through is tried again, up to three attempts, a little later
 * each time. SMTP has no idempotency key, so a lost acknowledgement is
 * not a refusal and must not trigger a second send.
 */
export async function sendWithSmtp(
  transport: SmtpTransport,
  message: SmtpMessage,
  retryDelayMs: number,
  attempt = 1,
): Promise<SmtpSendResult> {
  try {
    const info = await transport.sendMail(message);
    return info.messageId
      ? { status: "sent", id: info.messageId }
      : { status: "sent" };
  } catch (error) {
    const { code, transient } = classify(error);
    if (!transient || attempt >= ATTEMPTS) return { status: "failed", code };
    await Bun.sleep(retryDelayMs * 4 ** (attempt - 1));
    return sendWithSmtp(transport, message, retryDelayMs, attempt + 1);
  }
}

/**
 * The sender as a message carries it: the brain's name before the address
 * its configuration gives, or that configuration's own name when the brain
 * has none. A name is one line, never a header of its own.
 */
export function senderOf(
  brainName: string | undefined,
  configured: string,
): { name: string; address: string } {
  const match = /^\s*(.*?)\s*<([^<>]+)>\s*$/u.exec(configured);
  const address = (match?.[2] ?? configured).trim();
  const configuredName = (match?.[1] ?? "").replace(/^"(.*)"$/u, "$1");
  const name = (brainName ?? "").replace(/[\r\n]+/gu, " ").trim();
  return { name: name || configuredName, address };
}

/** The sender as one header value, quoted when the name needs it. */
export function formatSender(sender: {
  name: string;
  address: string;
}): string {
  if (!sender.name) return sender.address;
  const plain = /^[\p{L}\p{N} !#$%&'*+\-/=?^_`{|}~]+$/u.test(sender.name);
  const name = plain
    ? sender.name
    : `"${sender.name.replace(/["\\]/gu, "\\$&")}"`;
  return `${name} <${sender.address}>`;
}
