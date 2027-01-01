/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { Button, NativeSelect } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { canDelegate } from "../../src/room-assignment-contract";
import { useStudioApi } from "./studio-api-context";
import { RoomAssignment } from "./room-assignment";
import type { EntitySummary } from "./api";
import { entityTitle, studioPrincipalId } from "./ui-utils";
import { readRooms } from "./room-focus";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
export function AssignmentHandoff({
  record,
}: {
  record: EntitySummary;
}): ReactElement | null {
  const owner = studioPrincipalId();
  const [opened, open] = useState(false);
  const [roomId, select] = useState("");
  const api = useStudioApi();
  const lookup = useQuery({
    queryKey: [
      "studio",
      "assignment-handoff",
      owner,
      record.id,
      record.updated,
    ],
    retry: false,
    enabled: opened && !!owner,
    gcTime: 0,
    queryFn: async () => {
      const entry = await api.fetchEntity("assignment", record.id);
      if (
        !owner ||
        owner !== studioPrincipalId() ||
        entry.updated !== record.updated ||
        entry.id !== record.id ||
        !canDelegate(entry.frontmatter, owner)
      )
        throw new Error("Assignment changed");
      const { rooms } = await readRooms(api.rooms);
      return {
        entry,
        rooms: rooms.filter(
          (r) =>
            r.access === "ready" &&
            r.kind !== "brain" &&
            r.people.some((p) => p.is === "brain"),
        ),
      };
    },
  });
  if (!owner || !canDelegate(record.frontmatter, owner)) return null;
  const data = lookup.isError ? undefined : lookup.data;
  const room = data?.rooms.find((r) => r.id === roomId);
  const close = (): void => {
    open(false);
    select("");
  };
  return (
    <div className={css("", s.stack)}>
      {!opened ? (
        <Button size="sm" variant="outline" onClick={() => open(true)}>
          Prepare private run
        </Button>
      ) : (
        <>
          {!data ? (
            <StudioStatus inline tone={lookup.isError ? "error" : "busy"}>
              {lookup.isError
                ? "Refresh the assignment and check your access."
                : "Checking the assignment…"}
            </StudioStatus>
          ) : (
            <>
              <label>
                Discussion for {entityTitle(record)}
                <NativeSelect
                  value={roomId}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Choose a room with the brain</option>
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <small>
                Review the instructions before starting. Only this text and
                recent readable messages in the selected room go to the model.
                An existing run belongs to the room and may be unrelated. No
                change to the shared record.
              </small>
              {room && (
                <RoomAssignment
                  key={`${room.id}:${data.entry.contentHash}`}
                  roomId={room.id}
                  room={room}
                  handoff={{
                    id: record.id,
                    hash: data.entry.contentHash,
                    instruction: [entityTitle(record), data.entry.body]
                      .filter(Boolean)
                      .join("\n\n"),
                  }}
                />
              )}
            </>
          )}
          <Button size="sm" variant="ghost" onClick={close}>
            {room ? "Close" : "Cancel handoff"}
          </Button>
        </>
      )}
    </div>
  );
}
