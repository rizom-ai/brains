import type { Room, RoomMessageView } from "@brains/contracts";
import {
  focusSchema as schema,
  type RoomFocus,
  type RoomPreference,
} from "../../src/room-preference-contract";
import type { StudioRoomsApi } from "./api-rooms";
export type { RoomFocus } from "../../src/room-preference-contract";
import { useEffect, useReducer, useSyncExternalStore } from "react";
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
const synced = new Map<string, RoomPreference | null>();
export async function readRooms(
  api: Pick<StudioRoomsApi, "listRooms">,
): ReturnType<StudioRoomsApi["listRooms"]> {
  const owner = studioPrincipalId();
  const result = await api.listRooms();
  if (studioPrincipalId() !== owner || (result.owner && result.owner !== owner))
    throw new Error("Room account changed");
  if (owner && result.owner === owner) {
    for (const room of result.rooms) {
      const key = keyOf(room);
      const expectedPerson = room.people.find((p) => p.is === "you")?.id;
      if (!key || !expectedPerson || room.access !== "ready") continue;
      if (!result.preferences) {
        if (!synced.has(key)) synced.set(key, null);
        continue;
      }
      const row = result.preferences.find(
        (entry) =>
          entry.roomId === room.id && entry.expectedPerson === expectedPerson,
      );
      if ((synced.get(key)?.revision ?? 0) <= (row?.revision ?? 0))
        synced.set(
          key,
          row ?? {
            roomId: room.id,
            expectedPerson,
            revision: 0,
            focus: { mode: "all" },
          },
        );
    }
    window.dispatchEvent(new Event(change));
  }
  return result;
}
function stored(room: Room): string | null {
  const key = keyOf(room);
  const row = key ? synced.get(key) : undefined;
  if (row?.revision) return JSON.stringify(row.focus);
  try {
    return key ? window.localStorage.getItem(key) : null;
  } catch {
    return null; /* Storage may be blocked. */
  }
}
export function focusOf(room: Room): RoomFocus {
  return readFocus(stored(room));
}
export function useRoomFocus(room: Room): RoomFocus {
  return readFocus(useSyncExternalStore(subscribe, () => stored(room)));
}
/** Renders again when a room is muted or heard again, here or in another tab. */
export function useRoomFocusChanges(): void {
  const [, notice] = useReducer((times: number) => times + 1, 0);
  useEffect(() => subscribe(notice), []);
}
export async function saveRoomFocus(
  api: Pick<StudioRoomsApi, "savePreference">,
  room: Room,
  next: RoomFocus,
): Promise<"local" | "synced" | false> {
  const key = keyOf(room);
  if (!key) return false;
  const current = synced.get(key);
  const owner = studioPrincipalId();
  if (current === null) return false;
  if (current && owner) {
    const result = await api
      .savePreference(owner, { ...current, focus: schema.parse(next) })
      .catch(() => null);
    if (
      !result ||
      keyOf(room) !== key ||
      result.revision < (synced.get(key)?.revision ?? 0)
    )
      return false;
    synced.set(key, result);
    window.dispatchEvent(new Event(change));
    return "synced";
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(schema.parse(next)));
    window.dispatchEvent(new Event(change));
    return "local";
  } catch {
    return false; /* Keep the old setting and let the caller report it. */
  }
}
import { bodyText } from "./room-words";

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
