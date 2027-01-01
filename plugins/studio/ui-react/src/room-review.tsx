/** @jsxImportSource react */
import { StudioStatus, type StudioFeedback } from "./studio-status";
import type { Room } from "@brains/contracts";
import { Button, Textarea } from "@brains/app-ui-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type { ReviewView, ReviewInput } from "../../src/room-review-contract";
import {
  listening,
  read,
  reading,
  resting,
  type ReviewWork,
} from "./room-review-machine";
import { studioRoomPath } from "../../src/chat-workspace";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { roomStyles } from "./studio-rooms.styles";
import { chatClass } from "./studio-chat-layout.styles";

import { TaskProposal } from "./task-proposal";
import { WorkDraft } from "./work-draft";
const labels = {
  proposal: "Proposal",
  decision: "Decision",
  action: "Action",
  question: "Open question",
};
export function DiscussionReview({
  room,
  latest,
  kind,
  close,
}: {
  room: Room;
  latest: string | undefined;
  kind: ReviewInput["kind"];
  close: () => void;
}): ReactElement {
  const api = useStudioApi();
  const owner = studioPrincipalId();
  const meeting = kind === "meeting";
  const mode = {
    planning: ["Plan together", "Project goal", "Draft plan"],
    expertise: [
      "Who could help?",
      "What do you need help with?",
      "Find contributions",
    ],
    retro: [
      "Retrospective",
      "Focus for the retrospective",
      "Draft retrospective",
    ],
    decision: ["Propose a decision", "Decision to consider", "Draft proposal"],
    meeting: ["Meeting mode", "Meeting agenda", "Update minutes"],
    commitments: ["Commitments", "Focus for commitments", "Find commitments"],
  } as const;
  const [heading, focus, runLabel] = mode[kind];
  const commitments = kind === "commitments";
  const [agenda, edit] = useState("");
  const [personal, setPersonal] = useState(false);
  const [draft, revise] = useState("");
  /** When the meeting began; its minutes cover nothing said before. */
  const [since, begin] = useState<number>();
  /** What the last check that worked found; a later failure keeps it. */
  const [view, setView] = useState<ReviewView>();
  const [work, setWork] = useState<ReviewWork>({ kind: "resting" });
  const busy = work.kind === "checking" || work.kind === "updating";
  const live = work.kind === "listening" || work.kind === "updating";
  const tell = (tone: StudioFeedback["tone"], text: string): void =>
    setWork((now) => ({ ...now, said: { tone, text } }));
  const request = useRef<AbortController | undefined>(undefined);
  const last = useRef(latest);
  const remaining = useRef(10);
  const run = useCallback(async (): Promise<void> => {
    if (!owner || owner !== studioPrincipalId() || request.current) return;
    const control = new AbortController();
    request.current = control;
    last.current = latest;
    setWork(reading);
    try {
      const result = await api.rooms.reviewRoom(
        owner,
        room.id,
        { kind, agenda, personal, since },
        control.signal,
      );
      if (control.signal.aborted) return;
      setWork(read);
      if (owner !== studioPrincipalId()) return;
      setView(result);
      if (!meeting)
        revise(
          result.points
            .map(
              (p) =>
                `${kind === "expertise" ? p.from : labels[p.kind]}: ${p.text}`,
            )
            .join("\n"),
        );
    } catch {
      // Stop autonomous updates on errors, but keep what earlier ones found.
      if (!control.signal.aborted)
        setWork((now) =>
          resting(now, {
            tone: "error",
            text: "Could not check the discussion. Check your room access and try again.",
          }),
        );
    } finally {
      if (request.current === control) request.current = undefined;
    }
  }, [api, owner, latest, room.id, kind, agenda, personal, meeting, since]);
  useEffect(
    () => (): void => {
      request.current?.abort();
      request.current = undefined;
    },
    [],
  );
  const current = useRef({ latest, run });
  useEffect(() => {
    current.current = { latest, run };
  }, [latest, run]);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      if (
        document.hidden ||
        request.current ||
        last.current === current.current.latest
      )
        return;
      if (remaining.current <= 0) {
        setWork((now) =>
          resting(now, { tone: "info", text: "Automatic updates finished." }),
        );
        return;
      }
      remaining.current--;
      void current.current.run();
    }, 60000);
    return (): void => clearInterval(timer);
  }, [live]);
  const stop = (): void => {
    request.current?.abort();
    request.current = undefined;
    setWork((now) => resting(now));
  };
  return (
    <section
      aria-label="Private discussion review"
      className={chatClass("", roomStyles.review)}
    >
      <strong>{heading} · Private</strong>
      <small>
        Uses recent readable room messages. Check evidence before sharing.{" "}
        {commitments
          ? "Possible promises and questions only. Someone may have followed up elsewhere. Nothing is posted or assigned automatically."
          : kind === "expertise"
            ? "Suggestions reflect recent contributions, not qualifications or availability."
            : kind === "planning" || kind === "retro"
              ? "Review proposed steps individually before adding shared tasks."
              : "No posting or record creation."}
      </small>
      <Textarea
        aria-label={focus}
        maxLength={800}
        value={agenda}
        placeholder={focus}
        onChange={(e) => edit(e.target.value)}
      />
      <label>
        <input
          type="checkbox"
          disabled={busy || live}
          checked={personal}
          onChange={(e) => setPersonal(e.target.checked)}
        />{" "}
        Use what my account says about me
      </label>
      <div className={chatClass("", roomStyles.reviewRow)}>
        <Button
          type="button"
          size="sm"
          disabled={
            busy ||
            ((kind === "planning" || kind === "expertise") && !agenda.trim())
          }
          onClick={() => void run()}
        >
          {runLabel}
        </Button>
        {meeting &&
          (live ? (
            <Button type="button" variant="secondary" size="sm" onClick={stop}>
              End live updates
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                last.current = latest;
                remaining.current = 10;
                setView(undefined);
                begin(Date.now());
                setWork(listening);
              }}
            >
              Start live minutes
            </Button>
          ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            stop();
            close();
          }}
        >
          Back
        </Button>
      </div>
      {meeting && (
        <small>
          {live
            ? "Listening for new room messages."
            : since
              ? `Minutes cover messages since ${new Date(since).toLocaleTimeString()}.`
              : "Live minutes start with the next room message."}{" "}
          Up to ten automatic AI updates, at most once a minute while this view
          is open. No microphone.
        </small>
      )}
      <StudioStatus inline tone={busy ? "busy" : (work.said?.tone ?? "info")}>
        {busy
          ? "Checking discussion…"
          : (work.said?.text ??
            (view
              ? `${view.count} messages${view.partial ? " · incomplete history" : ""} · ${view.points.length} supported points`
              : ""))}
      </StudioStatus>
      {view && !meeting && !commitments && (
        <Textarea
          aria-label="Editable proposal"
          value={draft}
          onChange={(e) => revise(e.target.value)}
        />
      )}
      {view?.points.map((point, i) => (
        <details key={JSON.stringify([point.id, i, point.text])}>
          <summary>
            {kind === "expertise"
              ? point.from
              : commitments && point.kind === "action"
                ? "Possible commitment"
                : labels[point.kind]}{" "}
            · {point.text}
          </summary>
          <p>
            {point.from}: {point.excerpt}
          </p>
          <a
            href={studioRoomPath(room.id, point.id)}
            target="_blank"
            rel="noreferrer"
          >
            Open evidence
          </a>
          {(kind === "planning" || kind === "retro") &&
            point.kind === "action" && <TaskProposal title={point.text} />}
          {commitments && (
            <>
              <p>
                Suggested follow-up · Could you share an update on this?{" "}
                {point.text}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `Could you share an update on this? ${point.text}`,
                    );
                    tell("good", "Copied a private reminder draft.");
                  } catch {
                    // The visible draft can still be selected manually.
                    tell("error", "Select the reminder to copy it manually.");
                  }
                }}
              >
                Copy reminder
              </Button>
              {point.kind === "action" && <TaskProposal title={point.text} />}
            </>
          )}
        </details>
      ))}
      {view &&
        view.points.length > 0 &&
        !live &&
        kind !== "expertise" &&
        !commitments && (
          <WorkDraft
            type="review"
            label="Save as review"
            initial={agenda.trim() || heading}
            kind={
              kind === "retro"
                ? "retrospective"
                : kind === "meeting"
                  ? "meeting"
                  : kind === "planning"
                    ? "planning"
                    : "decision"
            }
            body={
              meeting
                ? view.points
                    .map((p) => `${labels[p.kind]}: ${p.text}`)
                    .join("\n")
                : draft
            }
          />
        )}
      {view && view.points.length > 0 && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={async () => {
            const text = meeting
              ? `${agenda}\n${view.points.map((p) => `${labels[p.kind]}: ${p.text}`).join("\n")}`
              : draft;
            try {
              await navigator.clipboard.writeText(
                [
                  text,
                  ...view.points.map(
                    (p) =>
                      new URL(studioRoomPath(room.id, p.id), location.origin)
                        .href,
                  ),
                ].join("\n"),
              );
              tell("good", "Copied with source links.");
            } catch {
              // Clipboard permission can be denied. Leave the draft intact for manual selection.
              tell(
                "error",
                "Could not copy. Select the text to copy it manually.",
              );
            }
          }}
        >
          Copy with sources
        </Button>
      )}
    </section>
  );
}
