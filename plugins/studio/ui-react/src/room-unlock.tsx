/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import type { ReactElement } from "react";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** The way to a room whose keys another app made; nothing for other rooms. */
export function UnlockLink({
  room,
}: {
  room: Pick<Room, "unlockPath">;
}): ReactElement | null {
  return room.unlockPath ? (
    <a href={room.unlockPath} className={chatClass("", roomStyles.unlock)}>
      Open your rooms here too
    </a>
  ) : null;
}
