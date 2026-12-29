import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { studioPrincipalId } from "./ui-utils";

// Navigation hints, not drafts. Keep a bounded set in this signed-in tab only.
const places = z.array(z.tuple([z.string(), z.unknown()])).max(32);
const storageKey = (owner: string): string => `studio.places:${owner}`;
let leaving: string | undefined;

export function signingOut(owner: string): boolean {
  return owner === leaving;
}

export function clearTabPlaces(owner: string): void {
  // Logout submits a form. Do not put the current screen back on pagehide.
  leaving = owner;
  try {
    window.sessionStorage.removeItem(storageKey(owner));
  } catch {
    // Storage is optional.
  }
}

/** A fresh visit or shared link must not inherit another history entry's filters. */
export function historyEntry(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const state: unknown = window.history.state;
  return isRecord(state) && typeof state["__TSR_key"] === "string"
    ? state["__TSR_key"]
    : undefined;
}

interface MonthSelection {
  day: string;
  event?: string | undefined;
}
const monthSelection: z.ZodType<MonthSelection> = z.strictObject({
  day: z.iso.date(),
  event: z.string().min(1).max(512).optional(),
});
export function calendarPlace(
  month: string,
): ReturnType<typeof tabPlace<MonthSelection>> {
  const entry = historyEntry();
  return tabPlace(
    entry ? `calendar:${entry}:${month}` : undefined,
    monthSelection,
  );
}

export function boardColumn(
  provider: string,
): ReturnType<typeof tabPlace<string | null>> {
  const entry = historyEntry();
  return tabPlace(
    entry ? `column:${entry}:${provider}` : undefined,
    z.string().max(80).nullable(),
  );
}

function read(owner: string): [string, unknown][] {
  try {
    return places.parse(
      JSON.parse(window.sessionStorage.getItem(storageKey(owner)) ?? "[]"),
    );
  } catch {
    return [];
  }
}

export function tabPlace<T>(
  key: string | undefined,
  schema: z.ZodType<T>,
): {
  saved: T | undefined;
  save: (value: T) => void;
} {
  const owner = studioPrincipalId();
  const available = (): boolean =>
    !!owner && owner !== leaving && owner === studioPrincipalId();
  const stored =
    owner && key && available()
      ? read(owner).find(([id]) => id === key)?.[1]
      : undefined;
  return {
    saved: schema.safeParse(stored).data,
    save(value): void {
      if (!key || !owner || !available()) return;
      try {
        const other = read(owner).filter(([id]) => id !== key);
        window.sessionStorage.setItem(
          storageKey(owner),
          JSON.stringify([[key, schema.parse(value)], ...other.slice(0, 31)]),
        );
      } catch {
        // Never block editing or navigation if browser storage is unavailable.
      }
    },
  };
}
