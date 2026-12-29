import type { ReplyReview } from "../../src/selected-reply";
import { useRef, useState, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { ChatCanvas } from "@brains/contracts/chat";
import { studioRoomPath } from "../../src/chat-workspace";
import { evidenceKey, replyKey } from "../../src/room-plan-contract";
import { useRoomPlan } from "./use-room-plan";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

export function ProjectFollowup({
  session,
}: {
  session: string;
}): ReactElement | null {
  const { plan, save } = useRoomPlan();
  const monitor = plan?.monitoring;
  const isDone = (key: string): boolean => plan?.done.includes(key) === true;
  const replies =
    plan?.replies?.filter(
      (r) => r.session === session && !isDone(replyKey(r)),
    ) ?? [];
  const [notice, tell] = useState("");
  const watching = monitor?.session === session && monitor.expires > Date.now();
  const changed =
    monitor?.changed !== undefined &&
    !isDone(evidenceKey(monitor.id, monitor.changed))
      ? evidenceKey(monitor.id, monitor.changed)
      : undefined;
  if (!plan || (!watching && !replies.length && !notice)) return null;
  return (
    <div className={chatClass("", chatLayout.followLine)}>
      {watching && (
        <>
          <span>
            {monitor.failed
              ? "Last source check failed."
              : changed
                ? `Project evidence changed. Check again: ${monitor.requirements?.length ? monitor.requirements.join(", ") : "the project"}.`
                : `Following privately until ${new Date(monitor.expires).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.`}
          </span>
          {changed && (
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() =>
                void save({ kind: "done", key: changed, on: true }).then((ok) =>
                  tell(ok ? "" : "Could not mark this as checked."),
                )
              }
            >
              Checked
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() =>
              void save({
                kind: "unmonitor",
                id: monitor.id,
                revision: plan.revision,
              }).then((ok) =>
                tell(ok ? "" : "Check whether following stopped."),
              )
            }
          >
            Stop following this
          </Button>
        </>
      )}
      {replies.map((r) => (
        <span
          key={JSON.stringify([studioPrincipalId(), session, r.roomId, r.id])}
        >
          <a
            className={chatClass("", chatLayout.expandPreview)}
            href={studioRoomPath(r.roomId, r.id)}
          >
            Reply to your request ·{" "}
            {new Date(r.at).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </a>
          <UseReply session={session} roomId={r.roomId} messageId={r.id} />
        </span>
      ))}
      {notice && <span role="status">{notice}</span>}
    </div>
  );
}

function UseReply({
  session,
  roomId,
  messageId,
}: {
  session: string;
  roomId: string;
  messageId: string;
}): ReactElement {
  const api = useStudioApi();
  const [confirm, show] = useState(false);
  const [result, set] = useState<ReplyReview>();
  const [state, tell] = useState("");
  const lock = useRef(false);
  const owner = studioPrincipalId();
  async function useOne(): Promise<void> {
    if (!confirm || lock.current || !owner || owner !== studioPrincipalId())
      return;
    lock.current = true;
    tell("Checking this reply…");
    try {
      const read = await api.rooms.useReply(owner, {
        kind: "use-reply",
        roomId,
        session,
        messageId,
      });
      if (owner !== studioPrincipalId()) return;
      set(read);
      tell(
        read.statements.length
          ? "Reported, not verified. No project or draft changed."
          : "No relevant statement found.",
      );
    } catch {
      // Transport errors can contain private reply text; show only the operation outcome.
      tell("Could not check this reply. Nothing was saved.");
    } finally {
      lock.current = false;
      show(false);
    }
  }
  return (
    <span>
      {!result && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={lock.current}
          onClick={() => (confirm ? void useOne() : show(true))}
        >
          {confirm ? "Confirm this message" : "Use this reply"}
        </Button>
      )}
      {confirm && (
        <>
          Let the brain read only this message in this private Chat and check
          the answer against any linked requirements? No other messages will be
          included.{" "}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={lock.current}
            onClick={() => show(false)}
          >
            Cancel
          </Button>
        </>
      )}
      <span role="status">{state}</span>
      {result?.requirements?.map((r) => (
        <span key={r}>Check evidence for: {r}</span>
      ))}
      {result?.statements.map((s) => (
        <span key={s.quote}>
          {" "}
          {s.kind}: “{s.quote}”
        </span>
      ))}
      {result && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            set(undefined);
            tell("");
          }}
        >
          Dismiss
        </Button>
      )}
    </span>
  );
}
export function ApplicationCheck({
  sources,
}: {
  sources: NonNullable<ChatCanvas["application"]>;
}): ReactElement {
  const api = useStudioApi();
  const [checking, busy] = useState(false);
  const [notice, tell] = useState("");
  const check = async (): Promise<void> => {
    busy(true);
    tell("");
    try {
      const entries = await Promise.all(
        sources.map((s) =>
          api.fetchEntity(s.entityType, s.id, studioPrincipalId()),
        ),
      );
      const changed = sources.filter(
        (s, i) => entries[i]?.updated !== s.updated,
      );
      const affected = [
        ...new Set(changed.flatMap((s) => s.requirements ?? [])),
      ].sort((a, b) => a - b);
      tell(
        changed.length
          ? `Sources changed. Review ${affected.length ? `requirements ${affected.join(", ")}` : "the draft"} again.`
          : "Referenced versions match. This does not verify the claims.",
      );
    } catch {
      // Missing, forbidden and interrupted reads all leave the check incomplete.
      // Do not reveal which source is now inaccessible or discard the draft.
      tell(
        "Cannot check every source. Review the project again before using the draft.",
      );
    } finally {
      busy(false);
    }
  };
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={checking}
        onClick={() => void check()}
      >
        Check {sources.length} sources
      </Button>
      <span role="status">{notice}</span>
    </>
  );
}
