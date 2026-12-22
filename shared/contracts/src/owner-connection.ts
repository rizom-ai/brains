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
const field = z.strictObject({
  key,
  label: text,
  hint: text.optional(),
  kind: z.enum(["secret", "password", "text", "email", "list", "toggle"]),
  checked: z.boolean().optional(),
  enabledBy: key.optional(),
  fixed: z.boolean().optional(),
  optional: z.boolean().optional(),
});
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
  values: Record<string, string | boolean | string[]>;
}
export type ConnectionDetails = Pick<ConnectionInstance, "identity" | "values">;
const view = z.strictObject({
  management: z.enum(["owner", "missing-key", "operator", "unavailable"]),
  revision: z.number().int().nonnegative(),
  instances: z.array(instance),
  prerequisite: text.optional(),
  inUse: z.boolean().optional(),
  verified: text.optional(),
});
export interface ConnectionView {
  management: "owner" | "missing-key" | "operator" | "unavailable";
  revision: number;
  instances: ConnectionInstance[];
  prerequisite?: string | undefined;
  inUse?: boolean | undefined;
  verified?: string | undefined;
}
export const connectionViewSchema: z.ZodType<ConnectionView> = view;

const revision = z.number().int().nonnegative();
const change = z.union([
  z.strictObject({
    revision,
    action: z.enum(["test", "save"]),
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
export type ConnectionChange = { revision: number } & (
  | {
      action: "test" | "save";
      instanceId?: string | undefined;
      name?: string | undefined;
      input: unknown;
    }
  | { action: "pause" | "resume" | "disconnect"; instanceId: string }
);
export const connectionChangeSchema: z.ZodType<ConnectionChange> = change;
