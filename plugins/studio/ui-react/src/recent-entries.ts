import {
  recentLocations,
  type RecentLocations,
} from "../../src/palette-contract";
import { tabPlace } from "./tab-places";

export function forgetUnscopedRecent(): void {
  try {
    window.localStorage.removeItem("studio.recent-entries");
  } catch {
    // Never fall back to a previous account's list.
  }
}

/** Keep room for four suggestions plus the entry still open. */
export function noteRecentEntry({
  entityType,
  id,
}: RecentLocations[number]): void {
  const place = tabPlace("recent", recentLocations);
  const others = (place.saved ?? []).filter(
    (item) => item.entityType !== entityType || item.id !== id,
  );
  place.save([{ entityType, id }, ...others.slice(0, 4)]);
}

export function readRecentEntries(): RecentLocations {
  return tabPlace("recent", recentLocations).saved ?? [];
}
