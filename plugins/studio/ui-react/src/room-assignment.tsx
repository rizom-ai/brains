/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type {
  RoomAssignmentAction,
  RoomAssignmentView,
} from "../../src/room-assignment-contract";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

export function RoomAssignment({
  roomId,
  close,
}: {
  roomId: string;
  close: () => void;
}): ReactElement {
  const api = useStudioApi();
  const owner = studioPrincipalId();
  const [view, set] = useState<RoomAssignmentView>();
  const [instruction, edit] = useState("");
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
        const result = await api.roomAssignment(roomId, owner, action);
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
    [api, owner, roomId],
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
          Analyze recent messages with the brain. No posting or other actions.
          You can leave and return for up to an hour. With server encryption,
          instructions and results survive restarts. Interrupted work never
          restarts automatically.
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
            {view.result?.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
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
