import type { ClassRuntimeState } from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { writeStored, type StoredValues } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";

export type MountBaseState = "none" | "based" | "awaiting" | "conflict";

/**
 * What a mount holds of one file: nothing yet, a version it read or saved, a
 * new file it sent empty and has not written, or a version its own save lost
 * from, that save being kept as a conflict.
 */
export const mountBaseMachine: StateMachine<
  MountBaseState,
  "hold" | "awaitContent" | "keepConflict" | "forget"
> = defineStateMachine({
  name: "mount base",
  initial: ["none"],
  states: ["none", "based", "awaiting", "conflict"],
  steps: {
    hold: { from: ["none", "based", "awaiting", "conflict"], to: "based" },
    awaitContent: {
      from: ["none", "based", "awaiting", "conflict"],
      to: "awaiting",
    },
    keepConflict: { from: ["based", "awaiting", "conflict"], to: "conflict" },
    forget: { from: ["none", "based", "awaiting", "conflict"], to: "none" },
  },
});

/**
 * What one mount last held of one file. A mount is an app password: two
 * computers of one person are two mounts, each with its own view.
 */
export type MountBase =
  | {
      state: "based";
      /** The content hash of the version the mount read or saved. */
      hash: string;
    }
  /** A new file the mount sent empty: no version at all. */
  | { state: "awaiting"; hash?: undefined }
  | {
      state: "conflict";
      /** The version the losing save was made over; none for a new file. */
      hash?: string | undefined;
      /** The hash of the losing save kept as a conflict from this base. */
      edit: string;
      /** The conflict that keeps it, when the keeper named one. */
      conflictId?: string | undefined;
    };

/**
 * The versions mounts hold, which is what a save that names no version is
 * based on. Set when a mount reads a file and when its own save is stored,
 * never by a listing. It outlives a restart, and an entry not used for
 * thirty days is forgotten.
 */
export interface MountBases {
  get(mount: string, path: string): Promise<MountBase | undefined>;
  /** The mount read this version, or saved it. */
  held(mount: string, path: string, hash: string): Promise<void>;
  /** The mount sent a new file empty: it goes on to write it. */
  awaitsContent(mount: string, path: string): Promise<void>;
  /**
   * A save made over `base` lost, and is kept as a conflict. Noted only
   * while the mount still holds that base.
   */
  conflictKept(
    mount: string,
    path: string,
    base: MountBase | undefined,
    kept: { edit: string; conflictId?: string | undefined },
  ): Promise<void>;
  forget(mount: string, path: string): Promise<void>;
  /** Forget every entry not used for thirty days. */
  sweep(): Promise<void>;
}

export const MOUNT_BASE_TTL_MS: number = 30 * 24 * 60 * 60 * 1000;

interface Stored {
  /** Absent for a new file the mount sent empty and has not written. */
  hash?: string | undefined;
  conflictEdit?: string | undefined;
  conflictId?: string | undefined;
  usedAt: number;
}

interface MountBaseStore extends StoredValues<Stored> {
  set(key: string, value: Stored): Promise<void>;
  delete(key: string): Promise<unknown>;
  list(): Promise<Array<{ key: string; value: Stored }>>;
}

const keyOf = (mount: string, path: string): string =>
  computeContentHash(`${mount}\n${path}`);

function baseOf({ hash, conflictEdit, conflictId }: Stored): MountBase {
  if (conflictEdit !== undefined) {
    return { state: "conflict", hash, edit: conflictEdit, conflictId };
  }
  return hash === undefined ? { state: "awaiting" } : { state: "based", hash };
}

function storedOf(base: MountBase, usedAt: number): Stored {
  return {
    ...(base.hash !== undefined && { hash: base.hash }),
    ...(base.state === "conflict" && {
      conflictEdit: base.edit,
      ...(base.conflictId !== undefined && { conflictId: base.conflictId }),
    }),
    usedAt,
  };
}

/** Mount bases over any keyed store, aged by the given clock. */
function mountBases(store: MountBaseStore, now: () => number): MountBases {
  const fresh = (entry: Stored | null): entry is Stored =>
    entry !== null && now() - entry.usedAt < MOUNT_BASE_TTL_MS;
  // Reading, saving and emptying a file step from every state, so what they
  // write holds whatever was stored.
  const hold = (mount: string, path: string, base: MountBase): Promise<void> =>
    store.set(keyOf(mount, path), storedOf(base, now()));
  return {
    get: async (mount, path): Promise<MountBase | undefined> => {
      const entry = await store.get(keyOf(mount, path));
      return fresh(entry) ? baseOf(entry) : undefined;
    },
    held: (mount, path, hash) => hold(mount, path, { state: "based", hash }),
    awaitsContent: (mount, path) => hold(mount, path, { state: "awaiting" }),
    conflictKept: async (mount, path, base, kept): Promise<void> => {
      await writeStored(store, keyOf(mount, path), (entry) => {
        if (!fresh(entry) || base === undefined) return undefined;
        const held = baseOf(entry);
        const state = mountBaseMachine.next(held.state, "keepConflict");
        return state === "conflict" && held.hash === base.hash
          ? storedOf({ state, hash: held.hash, ...kept }, now())
          : undefined;
      });
    },
    forget: async (mount, path): Promise<void> => {
      await store.delete(keyOf(mount, path));
    },
    sweep: async (): Promise<void> => {
      const stale = (await store.list()).filter(({ value }) => !fresh(value));
      await Promise.all(stale.map(({ key }) => store.delete(key)));
    },
  };
}

/** Mount bases held in memory: a drive served on its own, as tests do. */
export function memoryMountBases(now: () => number = Date.now): MountBases {
  const entries = new Map<string, Stored>();
  return mountBases(
    {
      get: async (key) => entries.get(key) ?? null,
      set: async (key, value): Promise<void> => {
        entries.set(key, value);
      },
      compareAndSet: async (key, expected, value): Promise<boolean> => {
        if (!Bun.deepEquals(entries.get(key), expected)) return false;
        entries.set(key, value);
        return true;
      },
      delete: async (key) => entries.delete(key),
      list: async () => [...entries].map(([key, value]) => ({ key, value })),
    },
    now,
  );
}

const NAMESPACE = "webdav.mount-base";
const storedSchema: z.ZodObject<{
  hash: z.ZodOptional<z.ZodString>;
  conflictEdit: z.ZodOptional<z.ZodString>;
  conflictId: z.ZodOptional<z.ZodString>;
  usedAt: z.ZodNumber;
}> = z.object({
  hash: z.string().min(1).optional(),
  conflictEdit: z.string().min(1).optional(),
  conflictId: z.string().min(1).optional(),
  usedAt: z.number(),
});

/** Mount bases in runtime-state, which outlives a restart. */
export function runtimeStateMountBases(
  runtimeState: ClassRuntimeState,
  now: () => number = Date.now,
): MountBases {
  return mountBases(
    runtimeState.scoped({ namespace: NAMESPACE, schema: storedSchema }),
    now,
  );
}
