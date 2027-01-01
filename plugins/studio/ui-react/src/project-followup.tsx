import { StudioActionStatus, StudioStatus } from "./studio-status";
import { useState, type ReactElement } from "react";
import { Button, useAction } from "@brains/app-ui-react";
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
                tell(
                  ok
                    ? ""
                    : "Could not confirm. Check whether following stopped.",
                ),
              )
            }
          >
            Stop following this
          </Button>
        </>
      )}
      {replies.map((r) => (
        <a
          key={r.id}
          className={chatClass("", chatLayout.expandPreview)}
          href={studioRoomPath(r.roomId, r.id)}
        >
          Reply to your request ·{" "}
          {new Date(r.at).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </a>
      ))}
      {notice && (
        <StudioStatus inline tone="error">
          {notice}
        </StudioStatus>
      )}
    </div>
  );
}

export function ApplicationCheck({
  sources,
}: {
  sources: NonNullable<ChatCanvas["application"]>;
}): ReactElement {
  const api = useStudioApi();
  const checking = useAction();
  const check = (): Promise<boolean> =>
    checking.run(
      async () => {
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
        return {
          done: changed.length
            ? `Sources changed. Review ${affected.length ? `requirements ${affected.join(", ")}` : "the draft"} again.`
            : "Referenced versions match. This does not verify the claims.",
        };
      },
      {
        // Missing, forbidden and interrupted reads all leave the check incomplete.
        // Do not reveal which source is now inaccessible or discard the draft.
        failed:
          "Cannot check every source. Review the project again before using the draft.",
      },
    );
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={checking.running}
        onClick={() => void check()}
      >
        Check {sources.length} sources
      </Button>
      <StudioActionStatus inline state={checking.state} />
    </>
  );
}
