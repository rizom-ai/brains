/** @jsxImportSource react */
import { Button, Textarea } from "@brains/app-ui-react";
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
import { useStudioApi } from "./studio-api-context";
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
  const [last, set] = useState<{
    status: "sending" | "sent" | "unknown";
    state: Shareable;
  }>();
  /** How the assignment stood when this text was taken from it. */
  const [taken, take] = useState<Shareable>(state);
  // What was posted while it worked leaves its result still to be told.
  const status = last?.state === state ? last.status : undefined;
  const sending = useRef(false);
  async function send(): Promise<void> {
    if (
      !owner ||
      owner !== studioPrincipalId() ||
      !text?.trim() ||
      sending.current
    )
      return;
    sending.current = true;
    const settle = (status: "sending" | "sent" | "unknown"): void =>
      set({ status, state });
    settle("sending");
    try {
      const message = await api.shareAssignment(room.id, owner, {
        id,
        state,
        text: text.trim(),
        sendId: crypto.randomUUID(),
        confirmed: true,
        ...(root ? { thread: root } : {}),
      });
      posted(root ?? message);
      settle("sent");
      edit(undefined);
    } catch {
      // The room may already contain this update. Do not resend it.
      settle("unknown");
    } finally {
      sending.current = false;
    }
  }
  const review = (): void => {
    take(state);
    edit(
      `Brain assignment · ${state}\n${view.instruction ?? ""}${view.result ? `\n\n${view.result}` : ""}`,
    );
  };
  if (status)
    return (
      <p role="status">
        {status === "unknown" ? (
          "Check the room before sharing again."
        ) : status === "sending" ? (
          "Posting…"
        ) : root ? (
          <a href={studioRoomPath(room.id, root)}>Open shared assignment</a>
        ) : (
          "Posted."
        )}
      </p>
    );
  if (text === undefined)
    return (
      <Button size="sm" variant="outline" onClick={review}>
        Review room update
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
        <p role="status">
          The assignment is now {state}. Your text is as you left it.{" "}
          <Button size="sm" variant="ghost" onClick={review}>
            Start again from the {state === "ready" ? "result" : "assignment"}
          </Button>
        </p>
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
  close,
}: {
  room?: Room;
  roomId: string;
  handoff?: { id: string; hash: string; instruction: string };
  close: () => void;
}): ReactElement {
  const api = useStudioApi();
  const owner = studioPrincipalId();
  const [view, set] = useState<RoomAssignmentView>();
  const [instruction, edit] = useState(
    handoff?.instruction.slice(0, 1200) ?? "",
  );
  const [thread, connect] = useState<{ assignment: string; root: string }>();
  const [saving, save] = useState(false);
  const [failed, fail] = useState(false);
  const version = useRef(0);
  const run = useCallback(
    async (action: RoomAssignmentAction): Promise<void> => {
      const ticket = ++version.current;
      const mutating = action.action !== "check";
      if (mutating) save(true);
      try {
        if (!owner || studioPrincipalId() !== owner)
          throw new Error("Account changed");
        const result = await api.roomAssignment(
          roomId,
          owner,
          action,
          action.action === "start" && handoff
            ? { id: handoff.id, hash: handoff.hash, confirmed: true }
            : undefined,
        );
        if (ticket !== version.current || studioPrincipalId() !== owner) return;
        set(result);
        fail(false);
        if (action.action === "start" && result.id === action.id) edit("");
      } catch {
        // A lost response cannot prove whether the assignment started. Offer a status read instead of resubmission.
        if (ticket === version.current) {
          fail(true);
          set(undefined);
        }
      } finally {
        if (ticket === version.current) save(false);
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
    if (saving || view?.state !== "working") return;
    const timer = setTimeout(() => void run({ action: "check" }), 8000);
    return (): void => clearTimeout(timer);
  }, [view, saving, run]);
  const id = view?.id;
  return (
    <section
      className={chatClass("", roomStyles.missed)}
      aria-label="Private room assignment"
    >
      <div className={chatClass("", roomStyles.missedText)}>
        <strong>Private assignment</strong>
        <p>
          Analyze recent messages with the brain. Nothing posts automatically.
          You can leave and return for up to an hour, or a day for a scheduled
          run. With server encryption, instructions and results survive
          restarts. Interrupted work never restarts automatically.
        </p>
        {failed ? (
          <p role="alert">
            Couldn’t confirm the assignment. Check its status before starting
            again.
          </p>
        ) : !view ? (
          <p role="status">Checking…</p>
        ) : view.state === "idle" ? (
          <>
            {handoff && handoff.instruction.length > 1200 && (
              <small>
                Only the first 1,200 characters were copied. Check the draft
                before starting.
              </small>
            )}
            <textarea
              className={chatClass("", chatLayout.input)}
              aria-label="Assignment instructions"
              placeholder="Draft a handover with decisions and open questions"
              maxLength={1200}
              value={instruction}
              disabled={saving}
              onChange={(e) => edit(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              disabled={!instruction.trim() || saving}
              onClick={() =>
                void run({
                  action: "start",
                  id: crypto.randomUUID(),
                  instruction,
                })
              }
            >
              Start assignment
            </Button>
          </>
        ) : (
          <>
            <p>{view.instruction}</p>
            {view.state === "failed" && id && view.instruction && (
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => {
                  edit(view.instruction ?? "");
                  void run({ action: "clear", id });
                }}
              >
                Return instructions to draft
              </Button>
            )}
            {view.count !== undefined && (
              <small>
                Based on {view.count}{" "}
                {view.count === 1 ? "message" : "messages"}
                {view.partial && ". Some messages were left out."}
              </small>
            )}
            <p role="status">
              {
                {
                  busy: "Another assignment is active or the brain is busy.",
                  failed: "Could not finish this assignment.",
                  cancelled: "Cancelled",
                  working: "Working in the background…",
                  unavailable:
                    "No recent messages available, or access changed.",
                  ready: "Ready",
                }[view.state]
              }
            </p>
            {view.id && view.instruction && (
              <WorkDraft
                key={`${view.id}-${view.state}`}
                type="assignment"
                label="Review as assignment record"
                initial={view.instruction}
                body={[view.instruction, view.result]
                  .filter(Boolean)
                  .join("\n\n")}
              />
            )}
            {view.result?.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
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
                disabled={saving}
                onClick={() =>
                  void run({
                    action: view.state === "working" ? "cancel" : "clear",
                    id,
                  })
                }
              >
                {view.state === "working"
                  ? "Cancel assignment"
                  : "Clear assignment"}
              </Button>
            )}
          </>
        )}
        {(failed ||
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
      <Button type="button" size="sm" variant="ghost" onClick={close}>
        Close
      </Button>
    </section>
  );
}
