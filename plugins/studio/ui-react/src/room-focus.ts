import type { Room, RoomMessageView } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { useSyncExternalStore } from "react";
import { studioPrincipalId } from "./ui-utils";

const change = "studio-room-alerts";
function subscribe(notify: () => void): () => void {
  window.addEventListener(change, notify);
  window.addEventListener("storage", notify);
  return (): void => {
    window.removeEventListener(change, notify);
    window.removeEventListener("storage", notify);
  };
}
function keyOf(room: Room): string | undefined {
  const person = room.people.find((p) => p.is === "you")?.id;
  return person
    ? `studio.room.focus:${JSON.stringify([studioPrincipalId(), person, room.id])}`
    : undefined;
}
function stored(room: Room): string | null {
  const key = keyOf(room);
  try {
    return key ? window.localStorage.getItem(key) : null;
  } catch {
    return null; /* Storage may be blocked. */
  }
}
export function useRoomFocus(room: Room): RoomFocus {
  return readFocus(useSyncExternalStore(subscribe, () => stored(room)));
}
export function saveRoomFocus(room: Room, next: RoomFocus): boolean {
  const key = keyOf(room);
  if (!key) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(schema.parse(next)));
    window.dispatchEvent(new Event(change));
    return true;
  } catch {
    return false; /* Keep the old setting and let the caller report it. */
  }
}
import { bodyText } from "./room-words";

const schema = z.object({
  mode: z.enum(["all", "mentions", "muted"]),
  keyword: z.string().max(80).optional(),
  follow: z.array(z.string().max(500)).max(50).optional(),
});
export interface RoomFocus {
  mode: "all" | "mentions" | "muted";
  keyword?: string | undefined;
  follow?: string[] | undefined;
}
export function readFocus(raw: string | null): RoomFocus {
  if (raw) {
    try {
      return schema.parse(JSON.parse(raw));
    } catch {
      /* A damaged local preference never hides new messages. */
    }
  }
  return { mode: "all" };
}
export function roomAlerts(
  room: Room,
  prefs: RoomFocus,
): NonNullable<Room["recent"]> {
  if (room.access !== "ready" || prefs.mode === "muted") return [];
  const keyword = prefs.keyword?.trim().toLocaleLowerCase();
  return (room.recent ?? []).filter(
    (item) =>
      item.fresh &&
      (prefs.mode === "all" ||
        item.mentioned ||
        (item.thread !== undefined &&
          prefs.follow?.includes(item.thread) === true) ||
        (keyword && item.preview.toLocaleLowerCase().includes(keyword))),
  );
}
/** Alert only on an observed transition. Loading history is not a notification. */
export function newAlert(
  previous: Room[],
  rooms: Room[],
  active: string | null,
  preferences: (room: Room) => RoomFocus = (room) => readFocus(stored(room)),
): { roomId: string; id: string } | undefined {
  const known = new Map(previous.map((room) => [room.id, room]));
  const [latest] = rooms
    .flatMap((room) => {
      const old = known.get(room.id);
      if (
        room.id === active ||
        old?.access !== "ready" ||
        keyOf(old) !== keyOf(room)
      )
        return [];
      const earlier = new Set(old.recent?.map((item) => item.id));
      const item = roomAlerts(room, preferences(room)).find(
        (m) => !earlier.has(m.id),
      );
      return item ? [{ item, roomId: room.id }] : [];
    })
    .sort((a, b) => b.item.sentAt - a.item.sentAt);
  return latest ? { roomId: latest.roomId, id: latest.item.id } : undefined;
}
export function matching(
  messages: RoomMessageView[],
  room: Room,
  query: string,
): RoomMessageView[] {
  const term = query.trim().toLocaleLowerCase();
  return messages.filter((m) => {
    if (m.body.kind === "removed" || m.body.kind === "unreadable") return false;
    const name =
      m.name ?? room.people.find((p) => p.id === m.from)?.name ?? m.from;
    return [name, bodyText(m.body)].some((value) =>
      value.toLocaleLowerCase().includes(term),
    );
  });
}
export function threadOf(
  messages: RoomMessageView[],
  root: string,
): RoomMessageView[] {
  return messages.filter((m) => m.id === root || m.thread === root);
}
