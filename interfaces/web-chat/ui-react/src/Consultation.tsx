/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  ASK_SOURCES_EVENT,
  type ChatHistoryMessage,
} from "@brains/contracts/chat";
import { askSourcesDetail } from "./ask-sources";
import {
  consultationOutcome,
  consultationPanelMachine,
  type ConsultationPanel,
  type ConsultationStep,
} from "./consultation-panel-machine";
import { rememberReview } from "./use-guest-conversations";
import {
  consultationResponse,
  type ConsultationRequest,
  type ConsultationResponse,
} from "../../src/consultation-contract";

async function request(
  input: ConsultationRequest,
  signal: AbortSignal,
): Promise<ConsultationResponse> {
  const response = await fetch("/api/chat/consultation", {
    method: "POST",
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error("Consultation unavailable");
  return consultationResponse.parse(await response.json());
}

/** A separate account action after a completed answer. Never feed network
 * messages back to the model, the public transcript store or FAQ capture. */
export function Consultation({
  id,
  question,
  cards,
  current,
  onSending,
  hasDraft,
  revise,
}: {
  id: string;
  question: string;
  cards: ChatHistoryMessage["cards"];
  current: boolean;
  onSending: (sending: boolean) => void;
  hasDraft: boolean;
  revise: () => void;
}): ReactElement | null {
  const [stage, setStage] = useState<ConsultationPanel>({ kind: "silent" });
  // Known before the component renders again, so a second press, or a review
  // that expires as it is decided, is told apart.
  const now = useRef(stage);
  /** Whether the step could be taken. */
  const move = (step: ConsultationStep, next: ConsultationPanel): boolean => {
    now.current = stepped(consultationPanelMachine, now.current, step, next);
    setStage(now.current);
    return now.current === next;
  };
  const offer = "offer" in stage ? stage.offer : undefined;
  const review = "review" in stage ? stage.review : undefined;
  const sending = stage.kind === "sending";
  const notice = "notice" in stage ? stage.notice : "";
  const [signingIn, setSigningIn] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController | null>(null);
  const focus = useRef(false);
  /** What is in the composer by the time an answer comes. */
  const drafted = useRef(hasDraft);
  drafted.current = hasDraft;
  useEffect(() => {
    if (!current) return;
    const abort = new AbortController();
    void request({ action: "offer", id, question }, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted && result.state === "offer")
          move("offer", { kind: "offered", offer: result, notice: "" });
      })
      .catch(() => {
        /* An optional offer must never interrupt a local answer. */
      });
    return (): void => {
      abort.abort();
      active.current?.abort();
    };
  }, [id, question, current]);

  useEffect(() => {
    const node = panel.current;
    if (!current || !node || !focus.current) return;
    focus.current = false;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
  }, [stage, current]);

  useEffect(() => {
    if (!current || stage.kind !== "answered") return;
    panel.current?.dispatchEvent(
      new CustomEvent(ASK_SOURCES_EVENT, {
        bubbles: true,
        detail: {
          // The host replaces its attribution for this whole answer.
          sources: [
            ...askSourcesDetail(cards ?? []).sources,
            ...stage.answer.replies.map(({ domain, name }) => ({
              id: domain,
              title: name,
              brain: { name },
            })),
          ],
        },
      }),
    );
  }, [stage, current, cards]);

  useEffect(() => {
    const node = panel.current;
    if (!current || !node || !review) return;
    const show = (domains: string[]): void => {
      node.dispatchEvent(
        new CustomEvent("ask:consultation", {
          bubbles: true,
          detail: { domains, sending },
        }),
      );
    };
    show(review.peers.map((p) => p.domain));
    return (): void => show([]);
  }, [review, sending, current]);

  useEffect(() => {
    if (!current || stage.kind !== "reviewing") return;
    const timer = window.setTimeout(
      () =>
        move("expire", {
          kind: "ended",
          notice: "This review expired. Nothing sent.",
        }),
      Math.max(0, stage.review.expiresAt - Date.now()),
    );
    return (): void => window.clearTimeout(timer);
  }, [stage, current]);

  /** Takes the step that starts the request, and the one its answer leads to. */
  async function act(
    input: ConsultationRequest,
    step: ConsultationStep,
    doing: ConsultationPanel,
    edit = false,
  ): Promise<void> {
    if (!current || !move(step, doing)) return;
    const abort = new AbortController();
    active.current = abort;
    const confirmed = doing.kind === "sending";
    if (confirmed) onSending(true);
    try {
      const result = await request(input, abort.signal);
      abort.signal.throwIfAborted();
      const outcome = consultationOutcome(result);
      if (!consultationPanelMachine.can(doing.kind, outcome.step))
        throw new Error("Answer to another request");
      const editing = edit && result.state === "cancelled";
      // Text written meanwhile is not replaced by the question to revise.
      const revising = editing && !drafted.current;
      focus.current = !editing;
      move(
        outcome.step,
        revising
          ? {
              kind: "ended",
              notice:
                "Nothing sent. Ask the revised question here first for a new review.",
            }
          : outcome.next,
      );
      if (result.state === "offer") setSigningIn(false);
      if (revising) revise();
    } catch {
      // Transport and response parsing failures cannot establish delivery.
      // Do not expose raw errors or retry an approved message. The same holds
      // when the box stopped waiting because it went on to another question.
      focus.current = !abort.signal.aborted;
      if (confirmed) move("lose", { kind: "unverified" });
      else
        move("end", {
          kind: "ended",
          notice: "Review unavailable. Nothing sent.",
        });
    } finally {
      active.current = null;
      if (confirmed) onSending(false);
    }
  }
  if (stage.kind === "silent" || (!current && stage.kind !== "answered"))
    return null;
  const prepare = (): void => {
    if (offer)
      void act({ id, question, action: "review" }, "prepare", {
        kind: "preparing",
        offer,
      });
  };
  function decide(confirmed: boolean, edit = false): void {
    if (!review) return;
    void act(
      { id, action: "decide", approvalId: review.approvalId, confirmed },
      confirmed ? "send" : "cancel",
      { kind: confirmed ? "sending" : "cancelling", review },
      edit,
    );
  }
  const preparing = stage.kind === "preparing";
  const cancelling = stage.kind === "cancelling";
  return (
    <div
      className="brain-consult"
      ref={panel}
      tabIndex={-1}
      aria-label="Network consultation"
      role="region"
      onKeyDown={(event): void => {
        if (stage.kind === "reviewing" && event.key === "Escape") {
          event.stopPropagation();
          event.preventDefault();
          decide(false);
        }
      }}
    >
      {offer && (
        <>
          <div className="consult-label">Another perspective</div>
          <p>
            {new Intl.ListFormat("en").format(offer.peers.map((p) => p.name))}{" "}
            may have another perspective. Ask the network for a public answer?
          </p>
          <div className="consult-actions">
            {!offer.signedIn && (
              <a
                className="consult-primary"
                href="/login?return_to=%2Fask"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event): void => {
                  if (
                    !hasDraft &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    rememberReview(id)
                  ) {
                    event.preventDefault();
                    window.location.assign(
                      "/login?return_to=%2Fask%3Freview%3D1",
                    );
                  } else setSigningIn(true);
                }}
              >
                Sign in to review ↗
              </a>
            )}
            {(offer.signedIn || signingIn) && (
              <button
                type="button"
                className={offer.signedIn ? "consult-primary" : undefined}
                disabled={preparing}
                onClick={prepare}
              >
                {preparing
                  ? "Preparing review…"
                  : signingIn
                    ? "Continue after sign-in"
                    : offer.peers.length === 1
                      ? "Ask this Brain →"
                      : `Ask these ${offer.peers.length} Brains →`}
              </button>
            )}
          </div>
          <small>
            {signingIn
              ? "After signing in, return to this tab to review. Nothing is sent automatically."
              : "You’ll review the message and recipients before anything is sent."}
          </small>
        </>
      )}
      {review && !sending && (
        <>
          <div className="consult-label">
            Review as {review.account} · Nothing sent yet
          </div>
          <ul>
            {review.peers.map((p) => (
              <li key={p.domain}>
                <strong>{p.name}</strong> · <bdi>{p.domain}</bdi>
              </li>
            ))}
          </ul>
          <div className="consult-label">Full outgoing message</div>
          <p className="consult-message" dir="auto">
            {review.message}
          </p>
          <small>
            Only this message goes to the listed Brains. They may keep a copy.
            Your review and replies are recorded separately on this Brain.
            Approval expires at{" "}
            {new Date(review.expiresAt).toLocaleTimeString()}.
          </small>
          <div className="consult-actions">
            <button
              type="button"
              className="consult-primary"
              disabled={cancelling}
              onClick={() => decide(true)}
            >
              Send once →
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => decide(false)}
            >
              Cancel
            </button>
            {!hasDraft && (
              <button
                type="button"
                disabled={cancelling}
                onClick={() => decide(false, true)}
              >
                Revise and ask again
              </button>
            )}
          </div>
        </>
      )}
      {review && sending && (
        <p role="status">
          Waiting for {review.peers.length === 1 ? "a reply" : "replies"}… This
          can take half a minute.
        </p>
      )}
      {stage.kind === "answered" && (
        <>
          <div className="consult-label">
            {stage.answer.replies.length === 1
              ? "1 Brain replied"
              : `${stage.answer.replies.length} Brains replied`}
          </div>
          {stage.answer.replies.map((reply) => (
            <section
              key={reply.domain}
              data-ask-source={reply.domain}
              data-ask-brain={reply.name}
            >
              <strong>{reply.name}</strong>{" "}
              <small>
                <bdi>{reply.domain}</bdi>
              </small>
              <p dir="auto" className="consult-message">
                {reply.answer}
              </p>
              {reply.sources.map((s, i) => (
                <a
                  key={`${s.url}:${i}`}
                  href={s.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {s.title} ↗
                </a>
              ))}
            </section>
          ))}
          {stage.answer.unanswered.map((p) => (
            <small key={p.domain}>{p.name} did not reply.</small>
          ))}
        </>
      )}
      {stage.kind === "unverified" && (
        <p role="status">
          No reply could be verified. The message may have been delivered. It
          won’t be resent.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
