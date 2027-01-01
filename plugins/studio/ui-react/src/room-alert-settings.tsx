/** @jsxImportSource react */
import { StudioActionStatus } from "./studio-status";
import type { Room } from "@brains/contracts";
import { Button, useAction } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { saveRoomFocus, useRoomFocus, type RoomFocus } from "./room-focus";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { useStudioApi } from "./studio-api-context";

export function RoomAlertSettings({ room }: { room: Room }): ReactElement {
  const focus = useRoomFocus(room);
  const api = useStudioApi();
  const [draft, edit] = useState<string>();
  const keyword = draft ?? focus.keyword ?? "";
  const saving = useAction();
  const save = async (next: RoomFocus): Promise<void> => {
    const failed = "Could not confirm. Refresh to check preferences.";
    await saving.run(
      async () => {
        const result = await saveRoomFocus(api.rooms, room, next);
        if (!result) return { failed };
        if (next.keyword === keyword.trim()) edit(undefined);
        return {
          done:
            result === "synced"
              ? "Saved across devices."
              : "Saved on this browser.",
        };
      },
      { failed, saying: "Saving…" },
    );
  };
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
        disabled={saving.running}
        value={focus.mode}
        onChange={(event) => {
          const mode = event.target.value;
          if (mode === "all" || mode === "mentions" || mode === "muted")
            void save({ ...focus, mode });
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
          void save({ ...focus, keyword: keyword.trim() });
        }}
      >
        <label className={chatClass("", roomStyles.field)}>
          Follow a phrase
          <input
            className={chatClass("", roomStyles.control)}
            disabled={saving.running}
            maxLength={80}
            placeholder="e.g. launch date"
            value={keyword}
            onChange={(event) => {
              edit(event.target.value);
              saving.clear();
            }}
          />
        </label>
        <small>
          Checks recent message previews and file names, including in Mentions &
          follows. Clear to stop.
        </small>
        <Button
          disabled={saving.running}
          type="submit"
          size="sm"
          variant="secondary"
        >
          Save phrase
        </Button>
      </form>
      <StudioActionStatus inline state={saving.state} />
    </section>
  );
}
