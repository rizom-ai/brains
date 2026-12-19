/** @jsxImportSource react */
import { NativeSelect, Textarea } from "@brains/app-ui-react";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type {
  SharedChatRequest,
  SharedChatView,
} from "../../../src/shared-chat";
import { ApiError } from "../api";
import { useStudioApi } from "../studio-api-context";
import {
  accountClass as cx,
  accountStyles as s,
} from "../studio-account.styles";
import {
  AccountButton,
  AccountDetailSection,
  AccountNote,
} from "../account/account-primitives";

function saveSummary(text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "private-summary.txt";
  link.click();
  URL.revokeObjectURL(url);
}

/** No general chat client, conversation ID, Markdown renderer or query cache. */
export function PrivateChat({ close }: { close: () => void }): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState<SharedChatView>();
  const [sources, setSources] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [format, setFormat] = useState<"answer" | "summary">("answer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = useRef<(input: SharedChatRequest) => void>(() => {});

  useEffect(() => {
    const owner = document
      .querySelector("[data-studio-root]")
      ?.getAttribute("data-studio-principal-id");
    let active: AbortController | undefined;
    let poll: AbortController | undefined;
    let revision: string | undefined;
    const reset = (): void => {
      active?.abort();
      poll?.abort();
      revision = undefined;
      setBusy(false);
      setDraft("");
      setSources([]);
      setView(undefined);
    };
    const run = (input: SharedChatRequest): void => {
      if (document.hidden) return reset();
      // A slow model call must not freeze access checks on an open transcript.
      const controller = new AbortController();
      const { signal } = controller;
      if (input.action === "history") {
        if (poll && !poll.signal.aborted) return;
        poll = controller;
      } else {
        active?.abort();
        poll?.abort();
        active = controller;
        setBusy(true);
        setError("");
      }
      void api
        .sharedChat(input, signal)
        .then((result) => {
          if (signal.aborted) return;
          if (!owner || owner !== result.userId) {
            reset();
            setError("Your session has changed. Reload Studio to continue.");
            return;
          }
          if ("text" in result) {
            if (input.action === "download") saveSummary(result.text);
            return;
          }
          // Don't let an earlier history snapshot replace a completed turn.
          if (input.action !== "history") poll?.abort();
          if (revision !== result.revision || input.action !== "history") {
            setDraft("");
            setSources([]);
            setFormat("answer");
          } else
            setSources((ids) =>
              ids.filter((id) =>
                result.records.some((record) => record.grantId === id),
              ),
            );
          revision = result.revision;
          setError("");
          setView(result);
        })
        .catch((failure: unknown) => {
          if (signal.aborted) return;
          const status = failure instanceof ApiError ? failure.status : 0;
          // Only the server can say that access or the conversation changed.
          if ([401, 403, 404, 409].includes(status)) {
            reset();
            setError(
              "Private chat or your access changed. Reopen the chat to continue.",
            );
            return;
          }
          // A failed poll is checked again by the next one, and a pending
          // answer brings its own verdict. Keep the transcript and the draft.
          if (input.action === "history") return;
          setError(
            status === 422
              ? "No readable text yet. Try another item."
              : failure instanceof ApiError && status >= 500
                ? failure.message
                : "Private chat is unavailable. Your question is kept. Try again.",
          );
        })
        .finally(() => {
          if (signal.aborted) return;
          if (input.action === "history") poll = undefined;
          else {
            active = undefined;
            setBusy(false);
          }
        });
    };
    submit.current = run;
    const refresh = (): void => run({ action: "history" });
    refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", reset);
    window.addEventListener("pageshow", refresh);
    return (): void => {
      active?.abort();
      poll?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", reset);
      window.removeEventListener("pageshow", refresh);
    };
  }, [api]);
  return (
    <>
      <div className={cx("", s.inline)}>
        <AccountButton onClick={close}>← All shared items</AccountButton>
        {view && view.turns.length > 0 && (
          <AccountButton
            disabled={busy}
            onClick={() =>
              submit.current({ action: "clear", revision: view.revision })
            }
          >
            Clear conversation
          </AccountButton>
        )}
      </div>
      <AccountDetailSection
        title="Private chat"
        description="Only you can open this chat. The brain’s AI provider receives your question, the last eight exchanges and text from the items you choose. Nothing goes into regular Chat or shared memory."
      >
        {error && <p role="alert">{error}</p>}
        {!view && !error && <p role="status">Loading…</p>}
        {view && (
          <>
            {view.turns.map((turn) => (
              <article key={turn.id} className={cx("", s.chatTurn)}>
                <strong>{turn.question}</strong>
                <p className={cx("", s.chatAnswer)}>{turn.text}</p>
                <AccountNote>Based on {turn.titles.join(" · ")}</AccountNote>
                {turn.format === "summary" && (
                  <AccountButton
                    disabled={busy}
                    onClick={() =>
                      submit.current({
                        action: "download",
                        id: turn.id,
                        revision: view.revision,
                      })
                    }
                  >
                    Download summary
                  </AccountButton>
                )}
              </article>
            ))}
            {view.records.length === 0 ? (
              <AccountNote>No shared items are available.</AccountNote>
            ) : (
              <form
                className={cx("", s.form)}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    busy ||
                    !draft.trim() ||
                    (!sources.length && !view.turns.length)
                  )
                    return;
                  submit.current({
                    action: "ask",
                    revision: view.revision,
                    question: draft.trim(),
                    sources,
                    format,
                  });
                }}
              >
                <fieldset className={cx("", s.chatSources)} disabled={busy}>
                  <legend className={cx("", s.formLabel)}>
                    {view.turns.length
                      ? "Read again or add items (optional)"
                      : "Choose up to four items"}
                  </legend>
                  {view.records.map(({ grantId, title }) => (
                    <label key={grantId} className={cx("", s.chatSource)}>
                      <input
                        type="checkbox"
                        checked={sources.includes(grantId)}
                        disabled={
                          sources.length >= 4 && !sources.includes(grantId)
                        }
                        onChange={(event) =>
                          setSources(
                            event.currentTarget.checked
                              ? [...sources, grantId]
                              : sources.filter((id) => id !== grantId),
                          )
                        }
                      />
                      {title}
                    </label>
                  ))}
                </fieldset>
                <Textarea
                  rows={3}
                  aria-label="Private question"
                  placeholder={
                    view.turns.length
                      ? "Ask a follow-up…"
                      : "What would you like to know?"
                  }
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={1500}
                  disabled={busy}
                  value={draft}
                  onChange={(event) => setDraft(event.currentTarget.value)}
                />
                <div className={cx("", s.inline)}>
                  <NativeSelect
                    aria-label="Reply as"
                    xstyle={s.textInput}
                    value={format}
                    disabled={busy}
                    onChange={(event) =>
                      setFormat(
                        event.currentTarget.value === "summary"
                          ? "summary"
                          : "answer",
                      )
                    }
                  >
                    <option value="answer">Answer</option>
                    <option value="summary">Text summary</option>
                  </NativeSelect>
                  <AccountButton
                    tone="primary"
                    type="submit"
                    disabled={
                      busy ||
                      !draft.trim() ||
                      !(sources.length || view.turns.length)
                    }
                  >
                    Ask privately
                  </AccountButton>
                  {busy && <span role="status">Working…</span>}
                </div>
                <AccountNote>
                  Long texts may be shortened. Losing access to a source hides
                  dependent replies and summaries. Downloaded copies cannot be
                  recalled.
                </AccountNote>
              </form>
            )}
          </>
        )}
      </AccountDetailSection>
    </>
  );
}
