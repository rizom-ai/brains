/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { saveRoomFocus, useRoomFocus, type RoomFocus } from "./room-focus";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { WatchSetup } from "./room-watch";

export function RoomAlertSettings({ room }: { room: Room }): ReactElement {
  const focus = useRoomFocus(room);
  const [keyword, edit] = useState(focus.keyword ?? "");
  const [notice, tell] = useState("");
  const save = (next: RoomFocus): void =>
    tell(
      saveRoomFocus(room, next)
        ? "Saved on this browser."
        : "Could not save on this browser.",
    );
  return (
    <section
      aria-label="Room notifications"
      className={chatClass("", roomStyles.preference)}
    >
      <h3 className={chatClass("", roomStyles.asideHeading)}>
        Notifications in Chat
      </h3>
      <select
        className={chatClass("", roomStyles.control)}
        aria-label="Room notifications"
        value={focus.mode}
        onChange={(event) => {
          const mode = event.target.value;
          if (mode === "all" || mode === "mentions" || mode === "muted")
            save({ ...focus, mode });
        }}
      >
        <option value="all">All messages</option>
        <option value="mentions">Mentions & follows</option>
        <option value="muted">Muted</option>
      </select>
      <p className={chatClass("", roomStyles.asideText)}>
        Controls badges and alerts while Chat is open, not Matrix or system
        settings. Muting also silences follows.
      </p>
      <form
        className={chatClass("", roomStyles.preference)}
        onSubmit={(event) => {
          event.preventDefault();
          save({ ...focus, keyword: keyword.trim() });
        }}
      >
        <label className={chatClass("", roomStyles.field)}>
          Follow a phrase
          <input
            className={chatClass("", roomStyles.control)}
            maxLength={80}
            placeholder="e.g. launch date"
            value={keyword}
            onChange={(event) => {
              edit(event.target.value);
              tell("");
            }}
          />
        </label>
        <small>
          Checks recent message previews and file names, including in Mentions &
          follows. Clear to stop.
        </small>
        <Button type="submit" size="sm" variant="secondary">
          Save phrase
        </Button>
      </form>
      <small role="status">{notice}</small>
      <WatchSetup room={room} />
    </section>
  );
}
