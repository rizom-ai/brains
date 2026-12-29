import type { IRuntimeStateNamespace } from "@brains/runtime-state";
import { z } from "@brains/utils/zod";
import type { ISealingNamespace } from "../contracts/sealing";

const envelope = z.strictObject({
  revision: z.number().int().positive(),
  sealed: z.string(),
});
const change: z.ZodObject<
  {
    actor: z.ZodString;
    at: z.ZodISODateTime;
    action: z.ZodEnum<{
      create: "create";
      replace: "replace";
      disconnect: "disconnect";
    }>;
  },
  z.core.$strict
> = z.strictObject({
  actor: z.string().min(1),
  at: z.iso.datetime(),
  action: z.enum(["create", "replace", "disconnect"]),
});

export interface OwnerSnapshot<T> {
  readonly revision: number;
  readonly value: T | null;
  readonly history: readonly z.output<typeof change>[];
}

/** The entire value is sensitive. Never project this snapshot onto a wire API. */
export interface OwnerSetting<T> {
  read(): Promise<OwnerSnapshot<T>>;
  /** null on contention. A disconnect leaves a revision, never the old secret. */
  replace(
    revision: number,
    actor: string,
    value: T | null,
  ): Promise<OwnerSnapshot<T> | null>;
}

/** Distinguish the operator's initial non-secret policy from a setting whose key went missing. */
export async function hasOwnerSetting(
  state: Pick<IRuntimeStateNamespace, "scoped">,
  id: string,
): Promise<boolean> {
  return (
    (await state
      .scoped({ namespace: "owner.settings", schema: envelope })
      .get(id)) !== null
  );
}

/** Private to first-party runtime slots; no ambient credentials or public SDK exports. */
export type OpenOwnerSetting = <T>(
  id: string,
  schema: z.ZodType<T>,
) => OwnerSetting<T> | undefined;

export function ownerSettingsFor(
  state: Pick<IRuntimeStateNamespace, "scoped">,
  sealing: ISealingNamespace,
): OpenOwnerSetting {
  return <T>(id: string, schema: z.ZodType<T>): OwnerSetting<T> | undefined => {
    const sealer = sealing.forPurpose(`owner-setting:${id}`);
    if (!sealer) return undefined;
    const store = state.scoped({
      namespace: "owner.settings",
      schema: envelope,
    });
    const content = z.strictObject({
      value: schema.nullable(),
      history: z.array(change).max(20),
    });
    const decode = (
      row: z.output<typeof envelope> | null,
    ): OwnerSnapshot<T> => {
      if (!row) return { revision: 0, value: null, history: [] };
      const payload: unknown = JSON.parse(
        sealer.open(row.sealed, `${id}:${row.revision}`),
      );
      return { revision: row.revision, ...content.parse(payload) };
    };
    return {
      read: async (): Promise<OwnerSnapshot<T>> => decode(await store.get(id)),
      replace: async (
        expected,
        actor,
        value,
      ): Promise<OwnerSnapshot<T> | null> => {
        const before = await store.get(id);
        const previous = decode(before);
        if (previous.revision !== expected) return null;
        const revision = expected + 1;
        const payload = content.parse({
          value,
          history: [
            {
              actor,
              at: new Date().toISOString(),
              action:
                value === null
                  ? "disconnect"
                  : previous.value === null
                    ? "create"
                    : "replace",
            },
            ...previous.history.slice(0, 19),
          ],
        });
        const row = {
          revision,
          sealed: sealer.seal(JSON.stringify(payload), `${id}:${revision}`),
        };
        const saved = before
          ? await store.compareAndSet(id, before, row)
          : await store.setIfNotExists(id, row);
        return saved ? { revision, ...payload } : null;
      },
    };
  };
}
