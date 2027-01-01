/** @jsxImportSource react */
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  useState,
  type ReactElement,
} from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  useAction,
} from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import {
  applicationCopyMachine,
  type ApplicationCopy,
} from "./application-copy-machine";
import { ApplicationCheck } from "./project-followup";
import { useQueryClient } from "@tanstack/react-query";
import { audienceField, type EntityDetail, type EntityTypeInfo } from "./api";
import { visibleFieldValues } from "./field-visibility";
import { linkedCall, saveApplication } from "./save-application";
import { studioPrincipalId } from "./ui-utils";
import { saveEntity } from "./mutations";
import { studioKeys } from "./queries";
import { canvasEntryMachine, type CanvasEntry } from "./canvas-entry-machine";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus, type StudioFeedback } from "./studio-status";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { errorMessage } from "./studio-chat-errors";
import type { CanvasDocument, CanvasSession } from "./chat-canvas-session";
import { ApiError } from "./api-errors";
import type { ChatHistoryMessage } from "@brains/contracts/chat";
import {
  canvasRange,
  replyLimit,
  rewritePrompt,
  rewriteReply,
  selectionLimit,
  type RewriteRequest,
} from "./chat-selection";
import { RewriteReview } from "./studio-chat-rewrite";

interface EntryTools {
  types: EntityTypeInfo[];
  canvasOpen: boolean;
  openCanvas: (entry: EntityDetail, reply: string) => void;
  reference: (type: string, id: string, title: string) => void;
}
export const ChatEntryTools: React.Context<EntryTools | null> =
  createContext<EntryTools | null>(null);
export const ChatAnswer: React.Context<string> = createContext("");

export function EntryActions({
  entry,
}: {
  entry: EntityDetail;
}): ReactElement | null {
  const tools = useContext(ChatEntryTools);
  const answer = useContext(ChatAnswer);

  if (!tools) return null;
  const type = tools.types.find((item) => item.entityType === entry.entityType);
  return (
    <div className={chatClass("", chatLayout.actions)}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          tools.reference(
            entry.entityType,
            entry.id,
            entry.displayTitle ?? entry.id,
          )
        }
      >
        Reference in draft
      </Button>
      {type?.hasBody && type.capabilities.canUpdate && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={tools.canvasOpen}
          onClick={() => tools.openCanvas(entry, answer)}
        >
          {tools.canvasOpen
            ? "Close the open canvas first"
            : "Edit beside reply"}
        </Button>
      )}
    </div>
  );
}

interface EditorProps {
  canSaveApplication?: boolean;
  messages: ChatHistoryMessage[];
  settled: boolean;
  canvas: CanvasSession;
  review: ((text: string) => void) | undefined;
}
export function DocumentEditor({
  canvas,
  types,
  messages,
  settled,
  review,
}: EditorProps & { types: EntityTypeInfo[] }): ReactElement | null {
  const { document, status, notice } = useSyncExternalStore(
    canvas.subscribe,
    canvas.snapshot,
  );
  if (!document)
    return status === "failed" ? (
      <StudioStatus
        tone="error"
        retryLabel="Retry canvas"
        onRetry={canvas.refresh}
      >
        {notice}
      </StudioStatus>
    ) : null;
  const type = types.find(
    (item) => item.entityType === document.entry.entityType,
  );
  if (
    !type?.capabilities.canRead ||
    (!document.draft.application &&
      (!type.capabilities.canUpdate || !type.hasBody))
  )
    return (
      <StudioStatus tone="info">
        This canvas is unavailable with your current access.
      </StudioStatus>
    );
  return (
    <Editor
      key={JSON.stringify([document.entry.entityType, document.entry.id])}
      canvas={canvas}
      messages={messages}
      settled={settled}
      review={review}
      canSaveApplication={
        !!type.capabilities.canUpdate &&
        types.some((t) => t.entityType === "note" && t.capabilities.canCreate)
      }
      {...document}
    />
  );
}
const NOT_CLOSED =
  "Could not close the synced canvas. Check the draft before trying again.";

function Editor({
  canSaveApplication,
  canvas,
  entry,
  answer,
  draft,
  restored,
  messages,
  settled,
  review,
}: CanvasDocument & EditorProps): ReactElement {
  const [expanded, setExpanded] = useState(!restored);
  const [compare, setCompare] = useState(!answer || restored);
  const { body, folded } = draft;
  const { status, conflict } = canvas.snapshot();
  const field = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef(draft.cursor);
  cursor.current = draft.cursor;
  useLayoutEffect(() => {
    field.current?.setSelectionRange(cursor.current, cursor.current);
  }, [expanded, folded]);
  const [stored, setStored] = useState<CanvasEntry>({ kind: "opened" });
  const moveStored = (
    step: Parameters<typeof canvasEntryMachine.next>[1],
    next: CanvasEntry,
  ): void => setStored((now) => stepped(canvasEntryMachine, now, step, next));
  const current = stored.kind === "newer" ? stored.entry : entry;
  const outdated = current.contentHash !== draft.baseContentHash;
  const committed = stored.kind === "saved" && stored.draft === draft;
  const api = useStudioApi();
  const cache = useQueryClient();
  /** One at a time: the canvas is closed, its entry saved or copied. */
  const doing = useAction();
  const busy = doing.running;
  const [discard, setDiscard] = useState(false);
  const { entityType, id } = entry;
  const changed = body !== current.body;
  const [approval, approve] = useState<typeof draft>();
  const [copied, setCopied] = useState<ApplicationCopy>({ kind: "none" });
  const move = (
    step: Parameters<typeof applicationCopyMachine.next>[1],
    next: ApplicationCopy,
  ): void =>
    setCopied((now) => stepped(applicationCopyMachine, now, step, next));
  const copy = async (): Promise<void> => {
    const sources = draft.application;
    if (!sources || copied.kind === "saved" || approval !== draft) return;
    const owner = studioPrincipalId();
    const valid = (): boolean =>
      owner === studioPrincipalId() &&
      !canvas.snapshot().conflict &&
      canvas.snapshot().document?.draft === draft;
    /** The call the note belongs to, and what the note is saved as. */
    const write = async (): Promise<{
      call: EntityDetail;
      slug: string;
      outcome: "linked" | "unlinked" | "uncertain";
      owner: string;
    }> => {
      if (!owner || !(await canvas.flush(true)) || !valid())
        throw new Error("Stale canvas");
      const records = await Promise.all(
        sources.map((s) => api.fetchEntity(s.entityType, s.id, owner)),
      );
      const call = records.find(
        (r) => r.entityType === "opportunity" && r.id === id,
      );
      if (
        call?.contentHash !== draft.baseContentHash ||
        records.some((r, i) => r.updated !== sources[i]?.updated)
      )
        throw new Error("Changed sources");
      const schema = await api.fetchSchema("opportunity", id, owner);
      const slug = `application-${crypto.randomUUID()}`;
      const outcome = await saveApplication(
        api,
        call,
        visibleFieldValues(schema.fields, call.frontmatter),
        body,
        slug,
        valid,
      );
      if (outcome === "blocked") throw new Error("Unavailable");
      return { call, slug, outcome, owner };
    };
    await doing.run(
      async () => {
        try {
          const { call, slug, outcome, owner } = await write();
          const receipt: StudioFeedback =
            outcome === "linked"
              ? {
                  tone: "good",
                  text: `Saved and linked note/${slug}. Nothing submitted.`,
                }
              : {
                  tone: "error",
                  text:
                    outcome === "unlinked"
                      ? `Saved note/${slug}. Link unconfirmed. Check the opportunity before editing.`
                      : `Save unconfirmed. Check note/${slug} in Library before saving another copy.`,
                };
          move("save", { kind: "saved", receipt });
          const linked =
            outcome === "linked"
              ? await linkedCall(api, call, slug, owner)
              : undefined;
          if (linked && valid()) {
            canvas.linked(linked);
            move("link", { kind: "linked", receipt, body });
          }
          void cache.invalidateQueries({
            queryKey: studioKeys.entities("note"),
          });
          void cache.invalidateQueries({
            queryKey: studioKeys.entity(entityType, id),
          });
        } finally {
          approve(undefined);
        }
      },
      {
        // Only preflight failures throw; the write helper reports uncertain receipts separately.
        failed: "Check your access, sources and canvas. No copy was started.",
      },
    );
  };
  const [selection, setSelection] = useState<ReturnType<typeof canvasRange>>();
  useLayoutEffect(() => {
    const input = field.current;
    setSelection(undefined);
    if (!input) return;
    const select = (): void =>
      setSelection(canvasRange(body, input.selectionStart, input.selectionEnd));
    input.addEventListener("select", select);
    return (): void => input.removeEventListener("select", select);
  }, [body, expanded, folded]);
  const [request, setRequest] = useState<RewriteRequest>();
  const [proposal, setProposal] = useState<string>();
  const selected =
    selection?.body === body ? body.slice(selection.from, selection.to) : "";
  const stale =
    request &&
    (request.body !== body ||
      request.baseContentHash !== draft.baseContentHash);
  const replacement =
    request && settled && !stale ? rewriteReply(request, messages) : undefined;
  const finishReview = (): void => {
    setRequest(undefined);
    setProposal(undefined);
    setSelection(undefined);
  };
  const rewrite =
    selection &&
    selected.trim() &&
    !request &&
    (selected.length > selectionLimit ? (
      <StudioStatus inline tone="info">
        Select up to 8,000 characters to rewrite.
      </StudioStatus>
    ) : (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!review || !settled || busy || !!conflict || committed}
        onClick={() => {
          if (!review || canvas.snapshot().document?.draft !== draft) return;
          setRequest({
            ...selection,
            text: selected,
            baseContentHash: draft.baseContentHash,
            existing: new Set(messages.map((m) => m.id)),
          });
          setSelection(undefined);
          setExpanded(false);
          canvas.edit({ folded: true });
          review(rewritePrompt(selected));
        }}
      >
        Rewrite selection
      </Button>
    ));
  const leave = async (): Promise<{ failed: string } | void> => {
    if (!(await canvas.close(draft))) return { failed: NOT_CLOSED };
  };
  const close = (): Promise<boolean> =>
    doing.run(leave, { failed: NOT_CLOSED });
  const save = async (): Promise<void> => {
    if (draft.application || !changed || conflict || outdated || committed)
      return;
    await doing.run(
      async () => {
        if (status !== "too-large" && !(await canvas.flush())) return;
        if (canvas.snapshot().document?.draft !== draft) return;
        try {
          const schema = await api.fetchSchema(entityType, id);
          if (!schema.hasBody)
            throw new Error("This entry must be edited in the Library.");
          await saveEntity(api, {
            kind: "update",
            entityType,
            id,
            baseContentHash: entry.contentHash,
            body,
            frontmatter: visibleFieldValues(schema.fields, entry.frontmatter),
            ...audienceField(undefined, entry.audience),
          });
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 409) {
            const newer = await api
              .fetchEntity(entityType, id)
              .catch(() => undefined);
            if (newer) {
              moveStored("refuse", { kind: "newer", entry: newer });
              setCompare(true);
            }
          }
          throw cause;
        }
        for (const queryKey of [
          ["chat-entry-preview", entityType, id],
          studioKeys.entity(entityType, id),
          studioKeys.entities(entityType),
          studioKeys.workspaces(),
          studioKeys.syncStatus(),
        ])
          void cache.invalidateQueries({ queryKey });
        moveStored("save", { kind: "saved", draft });
        return leave();
      },
      {
        failed: (cause) =>
          errorMessage(cause, "Could not save. Your edits are still here."),
      },
    );
  };
  const title =
    (draft.application ? "Private application · " : "") +
    (entry.displayTitle ?? id);
  const notice = (
    <div className={chatClass("", chatLayout.actions)}>
      <StudioStatus
        inline
        tone={
          committed
            ? "good"
            : conflict || status === "failed" || status === "too-large"
              ? "error"
              : status === "pending"
                ? "busy"
                : "info"
        }
      >
        {committed
          ? "Entry saved"
          : conflict
            ? (canvas.snapshot().notice ?? "Canvas changed on another device")
            : status === "failed"
              ? canvas.snapshot().notice
              : status === "too-large"
                ? "Over 250,000 characters · not synced"
                : status === "local"
                  ? "This tab only"
                  : status === "pending"
                    ? "Syncing draft…"
                    : "Draft synced"}
        {outdated ? " · Saved entry changed" : ""}
      </StudioStatus>
      {draft.application && <ApplicationCheck sources={draft.application} />}
      {status === "failed" && !conflict && !committed && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={canvas.refresh}
        >
          Retry sync
        </Button>
      )}
      {expanded && conflict && (
        <>
          <details>
            <summary>Review other draft</summary>
            <p className={chatClass("", chatLayout.source)}>
              {conflict.value
                ? `${conflict.value.entityType}/${conflict.value.id}\n${conflict.value.body}`
                : "Canvas closed on another device."}
            </p>
          </details>
          {!committed && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void canvas.resolve(false)}
            >
              Keep my draft
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              moveStored("take", { kind: "opened" });
              doing.clear();
              void canvas.resolve(true);
            }}
          >
            {conflict.value ? "Use other draft" : "Accept closure"}
          </Button>
        </>
      )}
      {expanded &&
        !draft.application &&
        outdated &&
        !conflict &&
        !committed && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              canvas.rebase(current);
              moveStored("take", { kind: "opened" });
              doing.clear();
            }}
          >
            Use latest as comparison base
          </Button>
        )}
    </div>
  );
  const input = {
    ref: field,
    onSelect: (event: React.SyntheticEvent<HTMLTextAreaElement>): void => {
      const { selectionStart: from, selectionEnd: to } = event.currentTarget;
      if (from === to) setSelection(undefined);
    },
    disabled: busy || committed,
    value: body,
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>): void => {
      canvas.edit({
        body: event.target.value,
        cursor: event.target.selectionEnd,
      });
      setDiscard(false);
    },
  };
  if (!expanded)
    return (
      <section
        aria-label="Document canvas"
        className={chatClass("", chatLayout.canvas)}
      >
        <div className={chatClass("", chatLayout.actions)}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={!folded}
            onClick={() => canvas.edit({ folded: !folded })}
          >
            {folded ? "Show canvas" : "Fold canvas"}
            {changed && !committed ? " · Not saved to library" : ""}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setCompare(true);
              setExpanded(true);
            }}
          >
            {draft.application ? "Review application" : "Compare & save"}
          </Button>
          {rewrite}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={
              !review || !body.trim() || body.length > 30000 || !!request
            }
            onClick={() => {
              if (!review) return;
              review(
                `Suggest edits to the following draft of ${title}. Reply in chat only. Do not change the saved entry.\n\n${body}`,
              );
              canvas.edit({ folded: true });
            }}
          >
            Ask for edits
          </Button>
        </div>
        {request && (
          <div className={chatClass("", chatLayout.actions)}>
            <small role="status">
              {stale
                ? "Draft changed. Select the passage again."
                : !replacement
                  ? "Review and send the request in chat. Keep the quoted passage intact."
                  : replacement === request.text
                    ? "No changes suggested."
                    : replacement.length > replyLimit
                      ? "Reply too long to compare."
                      : "Rewrite ready."}
            </small>
            {replacement &&
              replacement !== request.text &&
              replacement.length <= replyLimit && (
                <Button
                  type="button"
                  size="sm"
                  disabled={!!conflict || busy || committed}
                  onClick={() => setProposal(replacement)}
                >
                  Review rewrite
                </Button>
              )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={finishReview}
            >
              Dismiss rewrite
            </Button>
            {proposal &&
              proposal === replacement &&
              !stale &&
              !conflict &&
              !committed && (
                <RewriteReview
                  original={request.text}
                  reply={proposal}
                  cancel={() => setProposal(undefined)}
                  apply={(text) => {
                    const snapshot = canvas.snapshot();
                    if (snapshot.conflict || snapshot.document?.draft !== draft)
                      return;
                    canvas.edit({
                      body:
                        body.slice(0, request.from) +
                        text +
                        body.slice(request.to),
                      cursor: request.from + text.length,
                      folded: false,
                    });
                    finishReview();
                    requestAnimationFrame(() => field.current?.focus());
                  }}
                />
              )}
          </div>
        )}
        {notice}
        {!folded && (
          <>
            <strong>{title}</strong>
            {!draft.application && body.length > 30000 && (
              <small>
                Ask for edits supports up to 30,000 characters. You can still
                compare and save this entry.
              </small>
            )}
            <textarea
              aria-label="Canvas draft"
              className={chatClass(
                "",
                chatLayout.findField,
                chatLayout.canvasBody,
              )}
              {...input}
            />
          </>
        )}
      </section>
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          setDiscard(false);
          setExpanded(false);
        }
      }}
    >
      <DialogContent fullScreen aria-describedby={undefined}>
        <div className={chatClass("", chatLayout.reader, chatLayout.editRoom)}>
          <div className={chatClass("", chatLayout.readerHead)}>
            <span className={chatClass("", chatLayout.reviewFlag)}>
              {draft.application
                ? "Private draft · not submitted"
                : `Edit entry · ${entityType}`}
            </span>
            <DialogTitle>{title}</DialogTitle>
            {notice}
          </div>
          <div className={chatClass("", chatLayout.split)}>
            <section
              className={chatClass("", chatLayout.readPane)}
              tabIndex={0}
              aria-label="Reference text"
            >
              <strong>
                {outdated
                  ? "Latest saved text"
                  : compare
                    ? "Original text"
                    : "Reply"}
              </strong>
              {answer && !outdated && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompare(!compare)}
                >
                  {compare ? "View reply" : "Compare original"}
                </Button>
              )}
              <p className={chatClass("", chatLayout.paragraph)}>
                {compare || outdated ? current.body : answer}
              </p>
            </section>
            <textarea
              aria-label="Entry body"
              className={chatClass(
                "",
                chatLayout.findField,
                chatLayout.editBody,
              )}
              {...input}
            />
          </div>
          {doing.failure && (
            <StudioStatus tone="error">{doing.failure}</StudioStatus>
          )}
          {copied.kind !== "none" && (
            <StudioStatus tone={copied.receipt.tone}>
              {copied.receipt.text}
            </StudioStatus>
          )}
          {approval === draft && !discard && (
            <p>
              Save this text as a restricted Library note visible to
              administrators and link it to {title}? This leaves private Chat.
              Nothing will be submitted.
              {Array.isArray(entry.frontmatter["applications"]) &&
                " An application saved before stays as it is, in a note of its own."}
            </p>
          )}
          <div className={chatClass("", chatLayout.actions)}>
            {discard ? (
              <>
                <strong>Discard unsaved edits?</strong>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDiscard(false)}
                >
                  Keep editing
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !!conflict}
                  onClick={() => void close()}
                >
                  Discard edits
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={busy || !!conflict}
                  variant="outline"
                  onClick={() =>
                    changed && !committed ? setDiscard(true) : void close()
                  }
                >
                  Close canvas
                </Button>
                {rewrite}
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setExpanded(false)}
                >
                  Keep beside chat
                </Button>
                {draft.application &&
                  canSaveApplication &&
                  (copied.kind === "none" ||
                    (copied.kind === "linked" && copied.body !== body)) &&
                  entry.frontmatter["visibility"] === "restricted" && (
                    <Button
                      type="button"
                      disabled={busy || !!conflict || outdated || !body.trim()}
                      onClick={() =>
                        approval === draft ? void copy() : approve(draft)
                      }
                    >
                      {approval === draft
                        ? "Create note and link"
                        : "Save application"}
                    </Button>
                  )}
                {approval === draft && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => approve(undefined)}
                  >
                    Cancel save
                  </Button>
                )}
                {!draft.application && (
                  <Button
                    type="button"
                    disabled={
                      !changed || busy || !!conflict || outdated || committed
                    }
                    xstyle={chatLayout.confirmButton}
                    onClick={() => void save()}
                  >
                    {busy ? "Saving…" : "Save entry"}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
