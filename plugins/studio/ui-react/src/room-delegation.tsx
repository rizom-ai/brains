/** @jsxImportSource react */
import { Button, Input, NativeSelect, Textarea } from "@brains/app-ui-react";
import type { Room } from "@brains/contracts";
import { useState, type ReactElement } from "react";
import type { PlanAction, PlanView } from "../../src/room-plan-contract";
import { RoomAssignment } from "./room-assignment";
import { collectionMemberStyles as s } from "./studio-collection-members.styles";
import { editorClassName as css } from "./studio-editor.styles";

export function RoomDelegation({
  data,
  rooms,
  save,
  pending,
  refresh,
}: {
  data: PlanView;
  rooms: Room[];
  save: (action: PlanAction) => Promise<void>;
  pending: boolean;
  refresh: () => void;
}): ReactElement {
  const [selected, select] = useState("");
  const [roomId, choose] = useState("");
  const [topic, edit] = useState("");
  const [first, setFirst] = useState("");
  const [weekly, week] = useState(false);
  const [review, setReview] = useState(false);
  const room = rooms.find((r) => r.id === roomId);
  const active = rooms.find((r) => r.id === selected);
  const date = Date.parse(first);
  const valid =
    room &&
    topic.trim() &&
    date > Date.now() &&
    date <= Date.now() + 7 * 86400000;
  const scheduled = data.rules.filter((rule) => rule.cadence);
  return (
    <div className={css("", s.stack)}>
      <strong>Private assignments</strong>
      {active ? (
        <>
          <span>{active.name}</span>
          <RoomAssignment
            key={active.id}
            roomId={active.id}
            close={() => {
              select("");
              refresh();
            }}
          />
        </>
      ) : (
        <>
          {rooms
            .filter((r) => data.assignments?.includes(r.id))
            .map((r) => (
              <Button
                key={r.id}
                type="button"
                variant="secondary"
                onClick={() => select(r.id)}
              >
                Check assignment · {r.name}
              </Button>
            ))}
          <NativeSelect
            aria-label="Assignment room"
            value={roomId}
            onChange={(e) => {
              choose(e.target.value);
              setReview(false);
            }}
          >
            <option value="">Choose a room</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </NativeSelect>
          {room && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => select(roomId)}
            >
              Open room assignment
            </Button>
          )}
          {scheduled.map((rule) => (
            <div key={rule.id}>
              <strong>
                {rooms.find((r) => r.id === rule.roomId)?.name} · {rule.cadence}
              </strong>
              <p>{rule.topic}</p>
              <small>
                {rule.status} ·{" "}
                {rule.remaining
                  ? `${rule.remaining} remaining · next ${new Date(rule.next).toLocaleString()}`
                  : "Schedule finished"}
              </small>
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  void save({
                    kind: "stop",
                    id: rule.id,
                    revision: data.revision,
                  })
                }
              >
                Stop schedule
              </Button>
            </div>
          ))}
          {room && (
            <>
              <strong>Schedule a room analysis</strong>
              <Textarea
                aria-label="Recurring assignment"
                value={topic}
                maxLength={1200}
                onChange={(e) => {
                  edit(e.target.value);
                  setReview(false);
                }}
                placeholder="Summarize launch risks and unresolved questions"
              />
              <label>
                First run · local time, within seven days
                <Input
                  type="datetime-local"
                  value={first}
                  onChange={(e) => {
                    setFirst(e.target.value);
                    setReview(false);
                  }}
                />
              </label>
              <NativeSelect
                aria-label="Repeat"
                value={weekly ? "weekly" : "daily"}
                onChange={(e) => {
                  week(e.target.value === "weekly");
                  setReview(false);
                }}
              >
                <option value="daily">Daily · 7 runs</option>
                <option value="weekly">Weekly · 4 runs</option>
              </NativeSelect>
              <small>
                Up to four schedules and watches combined. Each run sends recent
                room messages and instructions to the brain for private
                analysis, even when Chat is closed. No posts or other actions.
                Each result is kept for a day or until the next run, and reminds
                you where notifications are on. An assignment you started
                yourself makes a run skip. Fixed intervals may shift with
                daylight saving.
              </small>
              {review && valid ? (
                <>
                  <p>
                    Run in {room.name} from {new Date(date).toLocaleString()}{" "}
                    through{" "}
                    {new Date(
                      date + (weekly ? 21 : 6) * 86400000,
                    ).toLocaleString()}
                    , {weekly ? "weekly" : "daily"}.
                  </p>
                  <Button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setReview(false);
                      void save({
                        kind: "schedule",
                        revision: data.revision,
                        roomId,
                        topic,
                        first: date,
                        cadence: weekly ? "weekly" : "daily",
                      });
                    }}
                  >
                    Confirm schedule
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  disabled={!valid || pending || data.rules.length >= 4}
                  onClick={() => setReview(true)}
                >
                  Review schedule
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
