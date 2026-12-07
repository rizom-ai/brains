import type { PaletteRecent } from "./palette-model";

const KEY = "studio.recent-entries";
const KEPT = 8;

function isRecent(value: unknown): value is PaletteRecent {
  return (
    typeof value === "object" &&
    value !== null &&
    "key" in value &&
    typeof value.key === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "href" in value &&
    typeof value.href === "string"
  );
}

/** The entries this browser opened, most recent first; none when unreadable. */
export function readRecentEntries(): PaletteRecent[] {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(KEY) ?? "[]",
    );
    return Array.isArray(stored) ? stored.filter(isRecent) : [];
  } catch {
    // Unreadable or blocked storage: nothing is recalled.
    return [];
  }
}

/** Remember an entry as opened most recently. */
export function noteRecentEntry(entry: PaletteRecent): void {
  const next = [
    entry,
    ...readRecentEntries().filter((kept) => kept.key !== entry.key),
  ].slice(0, KEPT);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Blocked storage: the palette simply offers no Recent.
  }
}
