import { useState } from "react";

interface ItemKeys {
  readonly keys: readonly number[];
  readonly next: number;
}

/** The keys for a list of this length: one for each item, none left over. */
function fitted(held: ItemKeys, length: number): ItemKeys {
  const { keys, next } = held;
  if (keys.length === length) return held;
  const missing = Math.max(0, length - keys.length);
  return {
    keys: [
      ...keys.slice(0, length),
      ...Array.from({ length: missing }, (_, at) => next + at),
    ],
    next: next + missing,
  };
}

/**
 * A key for each item of a list that has none of its own. It goes along when
 * the item moves, and with it what is open or under way in the item.
 */
export function useItemKeys(length: number): {
  keys: readonly number[];
  /** The key the next item added gets. */
  next: number;
  /** The keys follow the items: moved or removed as those are. */
  reorder: (order: (keys: readonly number[]) => readonly number[]) => void;
} {
  const [held, setHeld] = useState<ItemKeys>(() =>
    fitted({ keys: [], next: 0 }, length),
  );
  const now = fitted(held, length);
  if (now !== held) setHeld(now);
  return {
    keys: now.keys,
    next: now.next,
    reorder: (order) =>
      setHeld((last) => ({ ...last, keys: order(last.keys) })),
  };
}
