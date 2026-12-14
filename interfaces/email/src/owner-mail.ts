import {
  OwnerConnection,
  type InterfaceRuntime,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import type {
  ConnectionDetails,
  ConnectionType,
} from "@brains/contracts/owner-connection";
import type { FetchLike } from "@brains/utils/fetch-like";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { EmailConfig } from "./email-interface";
import { smtpOptions, type SmtpTransportFactory } from "./smtp";

const resendKey = z
  .string()
  .trim()
  .regex(/^re_[\w-]+$/)
  .max(512);
const token = z.string().trim().min(1).max(1024).regex(/^\S+$/);
const login = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^[^\r\n\0]+$/);
export const ownerSmtpSchema: z.ZodObject<
  {
    host: z.ZodPipe<z.ZodString, z.ZodCustomStringFormat<"hostname">>;
    port: z.ZodDefault<
      z.ZodUnion<readonly [z.ZodLiteral<465>, z.ZodLiteral<587>]>
    >;
  },
  z.core.$strict
> = z.strictObject({
  host: z.string().trim().toLowerCase().pipe(z.hostname()),
  port: z.union([z.literal(465), z.literal(587)]).default(587),
});
const sender = z.email().max(254);
const settings = z.union([
  // Existing encrypted Resend records have no provider tag.
  z.strictObject({
    provider: z.literal("resend").default("resend"),
    from: sender,
    apiKey: resendKey,
  }),
  z.strictObject({ provider: z.literal("lettermint"), from: sender, token }),
  z.strictObject({
    provider: z.literal("smtp"),
    from: sender,
    relay: ownerSmtpSchema,
    user: login,
    password: login,
  }),
]);
type Settings = z.output<typeof settings>;
const input = z.union([
  z.strictObject({
    provider: z.literal("resend"),
    from: sender,
    apiKey: resendKey.optional(),
  }),
  z.strictObject({
    provider: z.literal("lettermint"),
    from: sender,
    token: token.optional(),
  }),
  z
    .strictObject({
      provider: z.string().regex(/^smtp-[a-f0-9]{24}$/),
      from: sender,
      user: login.optional(),
      password: login.optional(),
    })
    .transform(({ provider, ...fields }) => ({
      ...fields,
      provider: "smtp" as const,
      relayId: provider,
    })),
]);
// Bind even a previously opened form to the exact relay the operator approved.
function relayId({ host, port }: z.output<typeof ownerSmtpSchema>): string {
  return `smtp-${sha256Hex(`${host}:${port}`).slice(0, 24)}`;
}
function providerId(value: Settings): string {
  return value.provider === "smtp" ? relayId(value.relay) : value.provider;
}
function asTransport(value: Settings): EmailConfig {
  const { from } = value;
  if (value.provider === "resend")
    return { transport: "resend", from, apiKey: value.apiKey };
  const smtp =
    value.provider === "lettermint"
      ? {
          host: "smtp.lettermint.co",
          port: 587,
          user: "lettermint",
          password: value.token,
        }
      : { ...value.relay, user: value.user, password: value.password };
  return { transport: "smtp", from, smtp };
}
function mailSurface(config: EmailConfig): ConnectionType {
  const variants: NonNullable<ConnectionType["variants"]> = [];
  if (config.ownerResend)
    variants.push({
      id: "resend",
      title: "Resend",
      fields: [
        {
          kind: "secret",
          key: "apiKey",
          label: "Resend API key",
          hint: "Use a key with domain read and sending access. The test checks the sender domain, not sending permission.",
        },
      ],
    });
  if (config.ownerLettermint)
    variants.push({
      id: "lettermint",
      title: "Lettermint",
      fields: [
        {
          kind: "secret",
          key: "token",
          label: "Lettermint project API token",
          hint: "Enable SMTP in your Lettermint project and verify the sender domain. Testing checks sign-in only, not sender authorization or delivery.",
        },
      ],
    });
  if (config.ownerSmtp) {
    const { host, port } = config.ownerSmtp;
    variants.push({
      id: relayId(config.ownerSmtp),
      title: `SMTP · ${host}:${port}`,
      fields: [
        { kind: "secret", key: "user", label: "SMTP username" },
        {
          kind: "password",
          key: "password",
          label: "SMTP password",
          hint: `Testing checks sign-in to ${host} over ${port === 465 ? "implicit TLS" : "STARTTLS"}, not sender authorization or delivery.`,
        },
      ],
    });
  }
  return {
    kind: "connection",
    id: "mail",
    title: "Outgoing email",
    group: "Email",
    description: `Send invitations and notifications with ${new Intl.ListFormat("en", { type: "disjunction" }).format(variants.map((v) => v.title))}.`,
    guidance:
      "One sender for this Brain. Testing sends no mail. Disconnect before changing providers. Pausing stops new email invitations and notifications.",
    limit: 1,
    fields: [{ kind: "email", key: "from", label: "Sender address" }],
    variants,
  };
}
async function verify(
  value: Settings,
  fetcher: FetchLike,
  createTransport: SmtpTransportFactory,
): Promise<void> {
  if (value.provider === "resend") {
    const response = await fetcher("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${value.apiKey}` },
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
          domain.name.toLowerCase() === value.from.split("@")[1]?.toLowerCase(),
      )
    )
      throw new Error("Verify sender domain first");
    return;
  }
  const smtp = asTransport(value).smtp;
  if (!smtp?.host) throw new Error("Missing relay");
  const transport = createTransport(
    smtpOptions({ ...smtp, host: smtp.host }, true),
  );
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}
export function hasMailDelegation(config: EmailConfig): boolean {
  return (
    config.ownerResend === true ||
    config.ownerLettermint === true ||
    config.ownerSmtp !== undefined
  );
}
export function ownerManagesMail(config: EmailConfig): boolean {
  return (
    hasMailDelegation(config) &&
    config.transport === "resend" &&
    !config.smtp &&
    !config.apiKey &&
    !config.from
  );
}

export function mailConnection(
  runtime: InterfaceRuntime,
  config: EmailConfig,
  fetcher: FetchLike,
  createTransport: SmtpTransportFactory,
): { routes(): WebRouteDefinition[]; active(): Promise<EmailConfig | null> } {
  const surface = mailSurface(config);
  const approved = (id: string): boolean =>
    Boolean(surface.variants?.some((variant) => variant.id === id));
  const connection = new OwnerConnection<Settings, z.output<typeof input>>(
    runtime,
    {
      surface,
      delegated: ownerManagesMail(config),
      schema: settings,
      input,
      blocked: (value): string | undefined =>
        approved(providerId(value))
          ? undefined
          : "The operator changed the available providers or relay. Restore the original policy or disconnect this account to set up another.",
      describe: (value): ConnectionDetails => ({
        identity: `${value.provider === "smtp" ? value.relay.host : value.provider === "lettermint" ? "Lettermint" : "Resend"} · ${value.from}`,
        values: { provider: providerId(value), from: value.from },
      }),
      prepare: async (next, old): Promise<Settings> => {
        const id = next.provider === "smtp" ? next.relayId : next.provider;
        if (!approved(id) || (old && providerId(old) !== id))
          throw new Error("Provider change refused");
        const { from } = next;
        let value: Settings;
        if (next.provider === "resend") {
          const apiKey =
            next.apiKey ??
            (old?.provider === "resend" ? old.apiKey : undefined);
          if (!apiKey) throw new Error("Missing API key");
          value = { provider: "resend", from, apiKey };
        } else if (next.provider === "lettermint") {
          const key =
            next.token ??
            (old?.provider === "lettermint" ? old.token : undefined);
          if (!key) throw new Error("Missing project token");
          value = { provider: "lettermint", from, token: key };
        } else {
          const user =
            next.user ?? (old?.provider === "smtp" ? old.user : undefined);
          const password =
            next.password ??
            (old?.provider === "smtp" ? old.password : undefined);
          if (!user || !password || !config.ownerSmtp)
            throw new Error("Missing relay credentials");
          value = {
            provider: "smtp",
            from,
            user,
            password,
            relay: config.ownerSmtp,
          };
        }
        await verify(value, fetcher, createTransport);
        return value;
      },
    },
  );
  return {
    routes: () => connection.routes(),
    active: async (): Promise<EmailConfig | null> => {
      const current = await connection.active();
      return current ? asTransport(current) : null;
    },
  };
}
