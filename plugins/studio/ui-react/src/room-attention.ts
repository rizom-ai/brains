import type { Room } from "@brains/contracts";
import type { Rule } from "../../src/room-plan-contract";
import { roomAlerts, type RoomFocus } from "./room-focus";
export interface Attention {
  room: Room;
  item: NonNullable<Room["recent"]>[number];
  reason: string;
}
export function attention(
  rooms: Room[],
  settings: (room: Room) => RoomFocus,
  rules: Rule[],
): Attention[] {
  return rooms
    .flatMap((room) => {
      const focus = settings(room);
      if (room.access !== "ready" || focus.mode === "muted") return [];
      const alerts = new Set(roomAlerts(room, focus).map((item) => item.id));
      return (room.recent ?? []).flatMap((item) => {
        const watch = rules.find(
          (r) => r.roomId === room.id && r.match === item.id,
        );
        if (!watch && !alerts.has(item.id)) return [];
        const reason = watch
          ? "Topic match"
          : item.mentioned
            ? /\?|？/.test(item.preview)
              ? "Question"
              : /\b(decide|approve|review|confirm|choose)\b/i.test(item.preview)
                ? "Decision requested"
                : "Mention or reply"
            : item.thread && focus.follow?.includes(item.thread)
              ? "Followed thread"
              : focus.keyword &&
                  item.preview
                    .toLowerCase()
                    .includes(focus.keyword.toLowerCase())
                ? "Phrase match"
                : "New message";
        return [{ room, item, reason }];
      });
    })
    .sort((a, b) => b.item.sentAt - a.item.sentAt);
}
