import { gt, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";

/** How each state of a machine reads in the columns of its row, at a time. */
export type StoredStates<State extends string> = Readonly<
  Record<State, (now: number) => SQL>
>;

/**
 * Whether a row is in one of these states, as a condition. A write that takes
 * a step passes the step's `from`, so another writer's step is never undone.
 */
export function inStates<State extends string>(
  stored: StoredStates<State>,
  states: readonly State[],
  now: number,
): SQL {
  return or(...states.map((state) => stored[state](now))) ?? sql`0`;
}

/** Every one of these conditions. Unlike `and`, never no condition at all. */
export function allOf(...conditions: readonly [SQL, ...SQL[]]): SQL {
  return sql`(${sql.join([...conditions], sql` and `)})`;
}

/** The states of a row that is good until it ends or its time runs out. */
export function timedStates(columns: {
  endedAt: AnySQLiteColumn;
  expiresAt: AnySQLiteColumn;
}): StoredStates<"active" | "expired" | "ended"> {
  const { endedAt, expiresAt } = columns;
  return {
    active: (now) => allOf(isNull(endedAt), gt(expiresAt, now)),
    expired: (now) => allOf(isNull(endedAt), lte(expiresAt, now)),
    ended: () => isNotNull(endedAt),
  };
}
