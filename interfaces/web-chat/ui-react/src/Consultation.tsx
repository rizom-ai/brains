/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  ASK_SOURCES_EVENT,
  type ChatHistoryMessage,
} from "@brains/contracts/chat";
import { askSourcesDetail } from "./ask-sources";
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

type Review = Extract<ConsultationResponse, { state: "review" }>;
type State =
  ConsultationResponse | { state: "sending"; peers: Review["peers"] };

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
  const [view, setView] = useState<State>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController | null>(null);
  const focus = useRef(false);
  useEffect(() => {
    if (!current) return;
    const abort = new AbortController();
    void request({ action: "offer", id, question }, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted && result.state === "offer") setView(result);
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
    if (!current || !node || !view) return;
    if (focus.current) {
      focus.current = false;
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: "start" });
    }
    if (view.state === "answered") {
      node.dispatchEvent(
        new CustomEvent(ASK_SOURCES_EVENT, {
          bubbles: true,
          detail: {
            // The host replaces its attribution for this whole answer.
            sources: [
              ...askSourcesDetail(cards ?? []).sources,
              ...view.replies.map(({ domain, name }) => ({
                id: domain,
                title: name,
                brain: { name },
              })),
            ],
          },
        }),
      );
    }
    if (view.state !== "sending" && view.state !== "review") return;
    const show = (domains: string[]): void => {
      node.dispatchEvent(
        new CustomEvent("ask:consultation", {
          bubbles: true,
          detail: { domains, sending: view.state === "sending" },
        }),
      );
    };
    show(view.peers.map((p) => p.domain));
    const timer =
      view.state === "review"
        ? window.setTimeout(
            () => {
              if (!active.current) {
                setNotice("This review expired. Nothing sent.");
                setView({ state: "unavailable" });
              }
            },
            Math.max(0, view.expiresAt - Date.now()),
          )
        : undefined;
    return (): void => {
      window.clearTimeout(timer);
      show([]);
    };
  }, [view, current, cards]);

  async function act(input: ConsultationRequest, edit = false): Promise<void> {
    if (!current || active.current) return;
    const abort = new AbortController();
    active.current = abort;
    const sending = input.action === "decide" && input.confirmed;
    setBusy(true);
    setNotice("");
    if (sending && view?.state === "review") {
      onSending(true);
      setView({ state: "sending", peers: view.peers });
    }
    try {
      const result = await request(input, abort.signal);
      if (abort.signal.aborted) return;
      focus.current = true;
      setView(result);
      if (result.state === "cancelled") {
        if (edit) {
          focus.current = false;
          setNotice(
            "Nothing sent. Ask the revised question here first for a new review.",
          );
          revise();
        } else setNotice("Cancelled. Nothing sent.");
      } else if (result.state === "offer") {
        setSigningIn(false);
        setNotice("Sign in with an active account on this site to continue.");
      } else if (result.state === "unavailable")
        setNotice("This consultation is no longer available.");
    } catch {
      // Transport and response parsing failures cannot establish delivery.
      // Do not expose raw errors or retry an approved message.
      if (!abort.signal.aborted) {
        focus.current = true;
        setView({ state: sending ? "unverified" : "unavailable" });
        if (!sending) setNotice("Review unavailable. Nothing sent.");
      }
    } finally {
      active.current = null;
      if (sending) onSending(false);
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  if (!view || (!current && view.state !== "answered")) return null;
  const review = (): void => {
    void act({ id, question, action: "review" });
  };
  function decide(confirmed: boolean, edit = false): void {
    if (view?.state !== "review") return;
    void act(
      { id, action: "decide", approvalId: view.approvalId, confirmed },
      edit,
    );
  }
  return (
    <div
      className="brain-consult"
      ref={panel}
      tabIndex={-1}
      aria-label="Network consultation"
      role="region"
      onKeyDown={(event): void => {
        if (view.state === "review" && event.key === "Escape" && !busy) {
          event.stopPropagation();
          event.preventDefault();
          decide(false);
        }
      }}
    >
      {view.state === "offer" && (
        <>
          <div className="consult-label">Another perspective</div>
          <p>
            {new Intl.ListFormat("en").format(view.peers.map((p) => p.name))}{" "}
            may have another perspective. Ask the network for a public answer?
          </p>
          <div className="consult-actions">
            {!view.signedIn && (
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
            {(view.signedIn || signingIn) && (
              <button
                type="button"
                className={view.signedIn ? "consult-primary" : undefined}
                disabled={busy}
                onClick={review}
              >
                {busy
                  ? "Preparing review…"
                  : signingIn
                    ? "Continue after sign-in"
                    : view.peers.length === 1
                      ? "Ask this Brain →"
                      : `Ask these ${view.peers.length} Brains →`}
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
      {view.state === "review" && (
        <>
          <div className="consult-label">
            Review as {view.account} · Nothing sent yet
          </div>
          <ul>
            {view.peers.map((p) => (
              <li key={p.domain}>
                <strong>{p.name}</strong> · <bdi>{p.domain}</bdi>
              </li>
            ))}
          </ul>
          <div className="consult-label">Full outgoing message</div>
          <p className="consult-message" dir="auto">
            {view.message}
          </p>
          <small>
            Only this message goes to the listed Brains. They may keep a copy.
            Your review and replies are recorded separately on this Brain.
            Approval expires at {new Date(view.expiresAt).toLocaleTimeString()}.
          </small>
          <div className="consult-actions">
            <button
              type="button"
              className="consult-primary"
              disabled={busy}
              onClick={() => decide(true)}
            >
              Send once →
            </button>
            <button type="button" disabled={busy} onClick={() => decide(false)}>
              Cancel
            </button>
            {!hasDraft && (
              <button
                type="button"
                disabled={busy}
                onClick={() => decide(false, true)}
              >
                Revise and ask again
              </button>
            )}
          </div>
        </>
      )}
      {view.state === "sending" && (
        <p role="status">
          Waiting for {view.peers.length === 1 ? "a reply" : "replies"}… This
          can take half a minute.
        </p>
      )}
      {view.state === "answered" && (
        <>
          <div className="consult-label">
            {view.replies.length === 1
              ? "1 Brain replied"
              : `${view.replies.length} Brains replied`}
          </div>
          {view.replies.map((reply) => (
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
          {view.unanswered.map((p) => (
            <small key={p.domain}>{p.name} did not reply.</small>
          ))}
        </>
      )}
      {view.state === "unverified" && (
        <p role="status">
          No reply could be verified. The message may have been delivered. It
          won’t be resent.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
