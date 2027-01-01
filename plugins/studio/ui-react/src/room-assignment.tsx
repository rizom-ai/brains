/** @jsxImportSource react */
import { Button, Textarea, useAction } from "@brains/app-ui-react";
import type { Room } from "@brains/contracts";
import { studioRoomPath } from "../../src/chat-workspace";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import {
  ASSIGNMENT_UPDATE_MAX_LENGTH,
  type AssignmentUpdate,
} from "../../src/room-assignment-contract";
import type {
  RoomAssignmentAction,
  RoomAssignmentView,
} from "../../src/room-assignment-contract";
import {
  saving,
  shown,
  unchanged,
  unconfirmed,
  type AssignmentPanel,
} from "./room-assignment-machine";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { WorkDraft } from "./work-draft";
import { studioPrincipalId } from "./ui-utils";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

type Shareable = AssignmentUpdate["state"];
const isShareable = (state: RoomAssignmentView["state"]): state is Shareable =>
  ["working", "ready", "failed", "cancelled"].includes(state);

function ShareUpdate({
  room,
  id,
  state,
  view,
  root,
  posted,
}: {
  room: Room;
  id: string;
  state: Shareable;
  view: RoomAssignmentView;
  root: string | undefined;
  posted: (root: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const owner = studioPrincipalId();
  const [text, edit] = useState<string>();
  /** Says how the assignment stood when it was shared. */
  const sharing = useAction<Shareable>();
  /** How the assignment stood when this text was taken from it. */
  const [taken, take] = useState<Shareable>(state);
  // What was posted while it worked leaves its result still to be told.
  const status = sharing.said === state ? sharing.state.kind : "resting";
  async function send(): Promise<void> {
    if (!owner || owner !== studioPrincipalId() || !text?.trim()) return;
    await sharing.run(
      async () => {
        const message = await api.rooms.shareAssignment(room.id, owner, {
          id,
          state,
          text: text.trim(),
          sendId: crypto.randomUUID(),
          confirmed: true,
          ...(root ? { thread: root } : {}),
        });
        posted(root ?? message);
        // What was written since, once the assignment moved on, stays.
        edit((written) => (written === text ? undefined : written));
        return { done: state };
      },
      // The room may already contain this update. Do not resend it.
      { saying: state, failed: state },
    );
  }
  const review = (): void => {
    take(state);
    edit(
      `Brain assignment · ${state}\n${view.instruction ?? ""}${view.result ? `\n\n${view.result}` : ""}`,
    );
  };
  if (status !== "resting")
    return (
      <StudioStatus
        tone={
          status === "failed" ? "error" : status === "running" ? "busy" : "good"
        }
      >
        {status === "failed" ? (
          "Check the room before sharing again."
        ) : status === "running" ? (
          "Posting…"
        ) : root ? (
          <a href={studioRoomPath(room.id, root)}>Open what you shared</a>
        ) : (
          "Posted."
        )}
      </StudioStatus>
    );
  if (text === undefined)
    return (
      <Button size="sm" variant="outline" onClick={review}>
        Share with the room
      </Button>
    );
  return (
    <div>
      <p>
        Everyone in {room.name} can read and discuss this{" "}
        {root ? "thread reply" : "message"}. Remove private details. Further
        progress stays private until you share again.
      </p>
      {taken !== state && (
        <StudioStatus tone="info">
          The answer is now {state}. Your text is as you left it.{" "}
          <Button size="sm" variant="ghost" onClick={review}>
            Start again from the {state === "ready" ? "answer" : "question"}
          </Button>
        </StudioStatus>
      )}
      <Textarea
        aria-label="Room update"
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <Button
        size="sm"
        disabled={
          !text.trim() || text.trim().length > ASSIGNMENT_UPDATE_MAX_LENGTH
        }
        onClick={() => void send()}
      >
        Post update to {room.name}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => edit(undefined)}>
        Keep private
      </Button>
    </div>
  );
}
export function RoomAssignment({
  roomId,
  handoff,
  room,
}: {
  room?: Room;
  roomId: string;
  handoff?: { id: string; hash: string; instruction: string };
}): ReactElement {
  const api = useStudioApi();
  const owner = studioPrincipalId();
  const [panel, set] = useState<AssignmentPanel>({ kind: "checking" });
  const view = "view" in panel ? panel.view : undefined;
  const isSaving = panel.kind === "saving";
  const [instruction, edit] = useState(
    handoff?.instruction.slice(0, 1200) ?? "",
  );
  const [thread, connect] = useState<{ assignment: string; root: string }>();
  const version = useRef(0);
  const run = useCallback(
    async (action: RoomAssignmentAction): Promise<void> => {
      const ticket = ++version.current;
      const mutating = action.action !== "check";
      if (mutating) set(saving);
      try {
        if (!owner || studioPrincipalId() !== owner)
          throw new Error("Account changed");
        const result = await api.rooms.roomAssignment(
          roomId,
          owner,
          action,
          action.action === "start" && handoff
            ? { id: handoff.id, hash: handoff.hash, confirmed: true }
            : undefined,
        );
        if (ticket !== version.current) return;
        if (studioPrincipalId() !== owner) return set(unchanged);
        set(shown(result));
        if (action.action === "start" && result.id === action.id) edit("");
      } catch {
        // A lost response cannot prove whether the assignment started. Offer a status read instead of resubmission.
        if (ticket === version.current) set(unconfirmed);
      }
    },
    [api, owner, roomId, handoff?.id, handoff?.hash],
  );
  useEffect(() => {
    void run({ action: "check" });
    return (): void => {
      version.current++;
    };
  }, [run]);
  useEffect(() => {
    if (panel.kind !== "shown" || panel.view.state !== "working") return;
    const timer = setTimeout(() => void run({ action: "check" }), 8000);
    return (): void => clearTimeout(timer);
  }, [panel, run]);
  const id = view?.id;
  return (
    <section
      className={chatClass("", roomStyles.preference)}
      aria-label="Your question about this room"
    >
      <div className={chatClass("", roomStyles.missedText)}>
        {panel.kind === "unconfirmed" ? (
          <StudioStatus tone="error">
            Couldn’t confirm your question arrived. Check before asking again.
          </StudioStatus>
        ) : !view ? (
          <StudioStatus tone="busy">Checking assignment…</StudioStatus>
        ) : view.state === "idle" ? (
          <>
            {handoff && handoff.instruction.length > 1200 && (
              <small>
                Only the first 1,200 characters were copied. Check the draft
                before starting.
              </small>
            )}
            <textarea
              className={chatClass("", chatLayout.input, roomStyles.askField)}
              aria-label="Ask anything about this room"
              placeholder="Or ask anything, e.g. draft a handover with decisions and open questions"
              maxLength={1200}
              value={instruction}
              disabled={isSaving}
              onChange={(e) => edit(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              disabled={!instruction.trim() || isSaving}
              onClick={() =>
                void run({
                  action: "start",
                  id: crypto.randomUUID(),
                  instruction,
                })
              }
            >
              Ask
            </Button>{" "}
            <small>
              You can leave while it works. The answer waits here for an hour.
            </small>
          </>
        ) : (
          <>
            <p>{view.instruction}</p>
            {view.state === "failed" && id && view.instruction && (
              <Button
                type="button"
                size="sm"
                disabled={isSaving}
                onClick={() => {
                  edit(view.instruction ?? "");
                  void run({ action: "clear", id });
                }}
              >
                Ask it again
              </Button>
            )}
            {view.count !== undefined && (
              <small>
                Based on {view.count}{" "}
                {view.count === 1 ? "message" : "messages"}
                {view.partial && ". Some messages were left out."}
              </small>
            )}
            <StudioStatus
              tone={
                view.state === "working"
                  ? "busy"
                  : view.state === "failed"
                    ? "error"
                    : "info"
              }
            >
              {
                {
                  busy: "The brain is busy with another question of yours.",
                  failed: "The brain could not finish this.",
                  cancelled: "Cancelled",
                  working: "Working in the background…",
                  unavailable:
                    "No recent messages available, or access changed.",
                  ready: "Ready",
                }[view.state]
              }
            </StudioStatus>
            {view.result?.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {view.id && view.instruction && (
              <WorkDraft
                key={`${view.id}-${view.state}`}
                type="assignment"
                label="Keep as an assignment"
                initial={view.instruction}
                body={[view.instruction, view.result]
                  .filter(Boolean)
                  .join("\n\n")}
              />
            )}
            {room &&
              id &&
              isShareable(view.state) &&
              !room.door &&
              !room.teams?.length &&
              room.kind !== "person" &&
              room.kind !== "brain" && (
                <ShareUpdate
                  key={id}
                  room={room}
                  id={id}
                  state={view.state}
                  view={view}
                  root={thread?.assignment === id ? thread.root : undefined}
                  posted={(root) => connect({ assignment: id, root })}
                />
              )}
            {id && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSaving}
                onClick={() =>
                  void run({
                    action: view.state === "working" ? "cancel" : "clear",
                    id,
                  })
                }
              >
                {view.state === "working"
                  ? "Stop"
                  : "Clear and ask something else"}
              </Button>
            )}
          </>
        )}
        {(panel.kind === "unconfirmed" ||
          view?.state === "busy" ||
          view?.state === "unavailable") && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void run({ action: "check" })}
          >
            Check status
          </Button>
        )}
      </div>
    </section>
  );
}
