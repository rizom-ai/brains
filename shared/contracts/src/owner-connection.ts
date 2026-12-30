import { z } from "@brains/utils/zod";

// Only data crosses into Studio. The host owns paths, rendering and transport.
const identifier = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,62}$/)
  .refine((value) => !Object.hasOwn(Object.prototype, value));
const text = z.string().trim().min(1).max(600);
const key = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9]{0,63}$/)
  .refine((value) => !Object.hasOwn(Object.prototype, value));
const field = z
  .strictObject({
    key,
    label: text,
    hint: text.optional(),
    kind: z.enum(["secret", "password", "text", "email", "list", "toggle"]),
    checked: z.boolean().optional(),
    enabledBy: key.optional(),
    fixed: z.boolean().optional(),
    optional: z.boolean().optional(),
    prefill: z.boolean().optional(),
  })
  .refine(
    ({ kind, prefill }) => !prefill || kind === "text" || kind === "email",
    { message: "Only a text or email field can be filled in by a link" },
  );
/** A page on this brain, never another site. */
const localPath = z.string().regex(/^(?:\/[a-zA-Z0-9_-]+)+$/);
export interface ConnectionField {
  key: string;
  label: string;
  kind: "secret" | "password" | "text" | "email" | "list" | "toggle";
  hint?: string | undefined;
  checked?: boolean | undefined;
  enabledBy?: string | undefined;
  fixed?: boolean | undefined;
  /** A field that may be left empty. */
  optional?: boolean | undefined;
  /**
   * A setup link may fill this field in. Anyone can write a link, so leave it
   * off where a wrong value sends a credential or content somewhere else.
   */
  prefill?: boolean | undefined;
}
const base = { id: identifier, title: text, group: text, description: text };
const connection = z
  .strictObject({
    ...base,
    kind: z.literal("connection"),
    workspace: z.literal("models").optional(),
    guidance: text,
    limit: z.number().int().min(1).max(20),
    fields: z.array(field).min(1).max(20),
    variants: z
      .array(
        z.strictObject({
          id: identifier,
          title: text,
          fields: z.array(field).max(20),
        }),
      )
      .min(1)
      .max(10)
      .optional(),
    afterChange: text.optional(),
    replace: z.strictObject({ label: text, hint: text }).optional(),
    next: z.strictObject({ label: text, path: localPath }).optional(),
  })
  .refine((spec) => {
    const variants = spec.variants ?? [];
    if (new Set(variants.map((v) => v.id)).size !== variants.length)
      return false;
    return (variants.length ? variants : [{ fields: [] }]).every((variant) => {
      const fields = [...spec.fields, ...variant.fields];
      return (
        new Set(fields.map((f) => f.key)).size === fields.length &&
        fields.every(
          (f) =>
            f.key !== "provider" &&
            (!f.enabledBy ||
              (f.kind === "toggle" &&
                fields.some(
                  (dep) =>
                    dep.key === f.enabledBy &&
                    dep.kind === "toggle" &&
                    !dep.enabledBy,
                ))),
        )
      );
    });
  });
const capability = z.strictObject({
  ...base,
  kind: z.literal("capability"),
  resume: text,
  pause: text.optional(),
});
interface Surface {
  id: string;
  title: string;
  group: string;
  description: string;
}
export interface ConnectionType extends Surface {
  kind: "connection";
  workspace?: "models" | undefined;
  guidance: string;
  limit: number;
  fields: ConnectionField[];
  variants?:
    { id: string; title: string; fields: ConnectionField[] }[] | undefined;
  afterChange?: string | undefined;
  /** Whether a connected account can be replaced: what is fixed is asked anew. */
  replace?: { label: string; hint: string } | undefined;
  /**
   * Where the Anchor goes straight after saving, such as a provider's consent.
   * That step checks the credentials, so the form saves without testing them.
   */
  next?: { label: string; path: string } | undefined;
}
export interface CapabilityType extends Surface {
  kind: "capability";
  resume: string;
  pause?: string | undefined;
}
export type OwnerSurface =
  ConnectionType | CapabilityType | { kind: "models"; id: "models" };
export const ownerSurfaceSchema: z.ZodType<OwnerSurface> = z.discriminatedUnion(
  "kind",
  [
    connection,
    capability,
    z.strictObject({ kind: z.literal("models"), id: z.literal("models") }),
  ],
);
export function connectionPath(id: string): string {
  return `/api/connections/${identifier.parse(id)}`;
}

const instanceId = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/);
const instance = z.strictObject({
  id: instanceId,
  name: text.optional(),
  identity: text,
  state: z.enum(["paused", "saved", "started", "stopped", "blocked"]),
  status: z
    .strictObject({ text, ok: z.boolean(), pending: z.boolean().optional() })
    .optional(),
  values: z.record(
    key,
    z.union([z.string(), z.boolean(), z.array(z.string())]),
  ),
});
export interface ConnectionInstance {
  id: string;
  name?: string | undefined;
  identity: string;
  state: "paused" | "saved" | "started" | "stopped" | "blocked";
  /** How it stands in the service's own words, shown instead of its state. */
  status?: ConnectionStatus | undefined;
  values: Record<string, string | boolean | string[]>;
}
export interface ConnectionStatus {
  text: string;
  ok: boolean;
  /** It will change by itself soon, so whoever shows it asks again. */
  pending?: boolean | undefined;
}
export type ConnectionDetails = Pick<ConnectionInstance, "identity" | "values">;
const view = z.strictObject({
  management: z.enum([
    "owner",
    "missing-key",
    "operator",
    "refused",
    "unavailable",
  ]),
  revision: z.number().int().nonnegative(),
  instances: z.array(instance),
  prerequisite: text.optional(),
  inUse: z.boolean().optional(),
});
export interface ConnectionView {
  /** Refused is for the Admin who asks; the prerequisite says why. */
  management: "owner" | "missing-key" | "operator" | "refused" | "unavailable";
  revision: number;
  instances: ConnectionInstance[];
  prerequisite?: string | undefined;
  inUse?: boolean | undefined;
}
export const connectionViewSchema: z.ZodType<ConnectionView> = view;

const revision = z.number().int().nonnegative();
const change = z.union([
  z.strictObject({
    revision,
    action: z.literal("save"),
    instanceId: instanceId.optional(),
    name: z.string().trim().min(1).max(64).optional(),
    input: z.unknown(),
  }),
  z.strictObject({
    revision,
    action: z.enum(["pause", "resume", "disconnect"]),
    instanceId,
  }),
]);
/** Why a change was refused, in words this brain wrote for the Admin. */
export const connectionRefusalSchema: z.ZodType<{ reason: string }> = z.object({
  reason: text,
});
export type ConnectionChange = { revision: number } & (
  | {
      action: "save";
      instanceId?: string | undefined;
      name?: string | undefined;
      input: unknown;
    }
  | { action: "pause" | "resume" | "disconnect"; instanceId: string }
);
export const connectionChangeSchema: z.ZodType<ConnectionChange> = change;

const prefilled = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);

/** The fields a setup link may fill in, for one provider when there are several. */
export function prefillFields(
  type: ConnectionType,
  provider?: string,
): ConnectionField[] {
  return [
    ...type.fields,
    ...(type.variants ?? [])
      .filter(({ id }) => provider === undefined || id === provider)
      .flatMap(({ fields }) => fields),
  ].filter(({ prefill }) => prefill);
}

/** The query that opens one connection's form in Studio. */
export function connectionSetupQuery(
  id: string,
  values: Readonly<Record<string, string>> = {},
): string {
  return new URLSearchParams({
    ...values,
    connection: identifier.parse(id),
  }).toString();
}

/** What a setup link asks for; anything its connection does not allow is dropped. */
export function readConnectionSetup(
  search: string,
  types: readonly ConnectionType[],
): { type: ConnectionType; values: Record<string, string> } | undefined {
  const params = new URLSearchParams(search);
  const type = types.find(({ id }) => id === params.get("connection"));
  if (!type) return undefined;
  const provider = type.variants?.find(
    ({ id }) => id === params.get("provider"),
  )?.id;
  const values: Record<string, string> = provider ? { provider } : {};
  for (const { key } of prefillFields(type, provider)) {
    const value = prefilled.safeParse(params.get(key));
    if (value.success) values[key] = value.data;
  }
  return { type, values };
}
