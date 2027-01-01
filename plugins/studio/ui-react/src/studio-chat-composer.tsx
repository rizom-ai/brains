/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { messageUploadAccept } from "@brains/sdk/internal/message-display";
import { Button } from "@brains/app-ui-react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { Dictation } from "./studio-chat-dictation";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { ChatReference, type ReferenceContext } from "./studio-chat-reference";
import { usePhoneLayout } from "./use-phone-layout";
import { type ChatUploadResponse } from "@brains/contracts/chat";
import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { CHAT_UPLOAD_GUIDANCE } from "./studio-chat-contracts";
import type { ChatUploadAttempt } from "./studio-chat-contracts";
import type { ChatAttaching } from "./use-chat-handoff";

function fitMessage(input: HTMLTextAreaElement): void {
  // Measuring at `auto` briefly shrinks a multiline field. Keep the form's
  // space until the final height is known, or WebKit and Firefox clamp the
  // thread's scroll position even when its final size doesn't change.
  const form = input.form;
  if (form) form.style.minHeight = `${form.getBoundingClientRect().height}px`;
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
  form?.style.removeProperty("min-height");
}

export function Composer(props: {
  locked: boolean;
  lockedLabel?: string | undefined;
  awaitingApproval?: boolean;
  referenceContext?: ReferenceContext | undefined;
  onRemoveUpload: (id: string) => void;
  draft: string;
  uploads: ChatUploadResponse[];
  uploadAttempts: ChatUploadAttempt[];
  /** The item the message is about, which it waits for. */
  attaching?: ChatAttaching | undefined;
  onRetryUpload: (attempts: ChatUploadAttempt[]) => void;
  onDismissUpload: (id: string) => void;
  sending: boolean;
  uploading: boolean;
  onDraft: (value: string) => void;
  voiceKey?: string;
  onFiles: (files: File[]) => Promise<void>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onStop?: (() => void) | undefined;
  onJumpToLatest?: (() => void) | undefined;
  /** What the composer invites, where it is not a plain conversation. */
  placeholder?: string | undefined;
  /** Whether files can be attached; Ask attaches only the selection. */
  allowFiles?: boolean | undefined;
  /** What sits just above the composer, such as ways to start. */
  above?: ReactNode;
}): ReactElement {
  const phone = usePhoneLayout();
  const field = useRef<HTMLTextAreaElement>(null);
  // Grow from one line up to the CSS cap, including restored drafts and
  // wrapping changes when Jump to latest appears or the phone rotates.
  useLayoutEffect(() => {
    const input = field.current;
    if (!input || !phone) return;
    let width = input.clientWidth;
    let height = input.clientHeight;
    const observer = new ResizeObserver(() => {
      if (width !== input.clientWidth) {
        width = input.clientWidth;
        fitMessage(input);
      }
      // The keyboard can lower the height limit after focus. Follow the
      // caret only if the writer was already at the end and reading it.
      const nextHeight = input.clientHeight;
      if (
        nextHeight < height &&
        document.activeElement === input &&
        input.selectionStart === input.value.length &&
        input.scrollTop + height >= input.scrollHeight - 1
      )
        input.scrollTop = input.scrollHeight;
      height = nextHeight;
    });
    observer.observe(input);
    return (): void => {
      observer.disconnect();
      input.style.removeProperty("height");
    };
  }, [phone]);
  useLayoutEffect(() => {
    if (field.current) fitMessage(field.current);
  }, [phone, props.draft]);
  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      // Holding Enter while opening Chat must never send the carried draft.
      if (!event.repeat) event.currentTarget.form?.requestSubmit();
    }
  };
  const canUpload =
    props.allowFiles !== false &&
    !props.locked &&
    !props.sending &&
    !props.uploading &&
    // The message moves to the item's conversation once that is there.
    (!props.attaching || props.attaching.failure !== undefined);
  const [dragging, setDragging] = useState(false);
  const attach = props.allowFiles !== false && (
    <label
      className={chatClass(
        "studio-chat-composer-action",
        chatLayout.attachButton,
      )}
      title={CHAT_UPLOAD_GUIDANCE}
    >
      {phone ? (
        <StudioPhoneIcon name="create" />
      ) : (
        <span aria-hidden="true">+</span>
      )}
      <input
        className={chatClass(
          "studio-chat-upload-input",
          chatLayout.uploadInput,
        )}
        aria-label="Attach files"
        type="file"
        accept={messageUploadAccept}
        multiple
        disabled={!canUpload}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void props.onFiles(files);
        }}
      />
    </label>
  );
  const failed = props.uploadAttempts.filter(
    (attempt) => attempt.status === "failed",
  );
  const uploadHint = props.uploadAttempts.length > 0 && (
    <span
      className={chatClass(
        "",
        chatLayout.kicker,
        phone && chatLayout.uploadHint,
      )}
    >
      <span
        role="status"
        className={chatClass("", failed.length > 0 && chatLayout.error)}
      >
        {props.uploads.length} of{" "}
        {props.uploads.length + props.uploadAttempts.length} ready ·{" "}
        {failed.length ? `${failed.length} failed` : "Uploading…"}
      </span>
      {failed.length > 1 && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={props.uploading || props.sending || props.locked}
          onClick={() => props.onRetryUpload(failed)}
        >
          Retry {failed.length} failed files
        </Button>
      )}
    </span>
  );
  return (
    <footer className={chatClass("studio-chat-composer", chatLayout.composer)}>
      {props.above}
      <form
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = canUpload ? "copy" : "none";
          setDragging(canUpload);
        }}
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ))
            setDragging(false);
        }}
        onDrop={(event) => {
          setDragging(false);
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          if (canUpload)
            void props.onFiles(Array.from(event.dataTransfer.files));
        }}
        className={chatClass(
          "studio-chat-composer-form",
          chatLayout.form,
          phone && chatLayout.phoneForm,
          phone && !attach && chatLayout.noFiles,
        )}
        onSubmit={props.onSubmit}
      >
        {dragging && canUpload && (
          <span role="status" className={chatClass("", chatLayout.uploadStrip)}>
            Drop to attach files
          </span>
        )}
        {(props.attaching !== undefined ||
          props.uploadAttempts.length > 0 ||
          props.uploads.length > 0) && (
          <div
            className={chatClass(
              "studio-chat-upload-strip",
              chatLayout.uploadStrip,
            )}
            role="region"
            aria-label="Draft attachments"
            tabIndex={0}
          >
            <ul
              className={chatClass(
                "studio-chat-upload-list",
                chatLayout.uploadList,
              )}
              aria-label={
                props.uploadAttempts.length > 0
                  ? "File upload progress"
                  : props.attaching
                    ? "Attachment progress"
                    : "Attached files"
              }
            >
              {props.attaching && (
                <AttachingItem
                  item={props.attaching}
                  disabled={
                    props.uploading ||
                    props.uploadAttempts.length > 0 ||
                    props.sending ||
                    props.locked
                  }
                />
              )}
              {props.uploadAttempts.map((attempt) => (
                <li
                  key={attempt.id}
                  className={chatClass("studio-chat-upload", chatLayout.upload)}
                >
                  <div className={chatClass("", chatLayout.uploadName)}>
                    <span
                      role={attempt.status === "failed" ? "alert" : "status"}
                    >
                      {attempt.file.name}:{" "}
                      {attempt.status === "uploading"
                        ? "Uploading…"
                        : (attempt.error ?? "Upload failed")}
                    </span>
                    {attempt.status === "uploading" && (
                      <progress aria-label={`Uploading ${attempt.file.name}`} />
                    )}
                  </div>
                  {attempt.status === "failed" && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        xstyle={chatLayout.toolbarButton}
                        aria-label={`Retry uploading ${attempt.file.name}`}
                        disabled={
                          props.uploading || props.sending || props.locked
                        }
                        onClick={() => props.onRetryUpload([attempt])}
                      >
                        Retry
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        xstyle={chatLayout.toolbarButton}
                        aria-label={`Dismiss failed upload ${attempt.file.name}`}
                        onClick={() => props.onDismissUpload(attempt.id)}
                      >
                        Skip
                      </Button>
                    </>
                  )}
                </li>
              ))}
              {props.uploads.map((upload) => (
                <li
                  className={chatClass("studio-chat-upload", chatLayout.upload)}
                  key={upload.id}
                >
                  <DraftUploadPreview upload={upload} />
                  <span className={chatClass("", chatLayout.uploadName)}>
                    <span
                      className={chatClass("", chatLayout.filename)}
                      title={upload.filename}
                    >
                      {upload.filename}
                    </span>
                    Ready · draft only
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    xstyle={chatLayout.toolbarButton}
                    aria-label={`Remove ${upload.filename} from message`}
                    disabled={props.locked}
                    onClick={() => props.onRemoveUpload(upload.id)}
                  >
                    ×
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {phone && uploadHint}
        {phone && attach}
        <textarea
          ref={field}
          rows={1}
          enterKeyHint="send"
          className={chatClass("studio-chat-message", chatLayout.input)}
          aria-label="Message"
          aria-describedby="studio-chat-composer-hint"
          placeholder={
            props.placeholder ??
            (props.awaitingApproval && !phone
              ? "Ask a question or suggest a change…"
              : "Message…")
          }
          value={props.draft}
          disabled={props.locked}
          onChange={(event) => props.onDraft(event.target.value)}
          onPaste={(event) => {
            if (!canUpload) return;
            const files = Array.from(event.clipboardData.files).filter((file) =>
              file.type.startsWith("image/"),
            );
            if (!files.length) return;
            event.preventDefault();
            void props.onFiles(files);
          }}
          onKeyDown={keyDown}
        />
        <div
          className={chatClass(
            "studio-chat-composer-actions",
            chatLayout.composerBar,
          )}
        >
          {props.onJumpToLatest && (
            <Button
              type="button"
              variant="ghost"
              onClick={props.onJumpToLatest}
              xstyle={chatLayout.toolbarButton}
              size={phone ? "icon" : "default"}
              aria-label="Jump to latest"
            >
              {phone ? (
                <StudioPhoneIcon name="latest" size={20} />
              ) : (
                <>
                  <span className={chatClass("", chatLayout.jumpLabel)}>
                    Jump to latest{" "}
                  </span>
                  ↓
                </>
              )}
            </Button>
          )}
          {!phone && attach}
          {props.referenceContext && (
            <ChatReference
              key={props.referenceContext.draftKey}
              context={props.referenceContext}
              phone={phone}
              disabled={props.locked || props.sending}
              onInsert={(link) => {
                const input = field.current;
                if (!input) return;
                const at = input.selectionEnd;
                const before = props.draft.slice(0, at);
                const after = props.draft.slice(at);
                const prefix = `${before}${before && !/\s$/.test(before) ? " " : ""}${link}${/^\s/.test(after) ? "" : " "}`;
                props.onDraft(prefix + after);
                input.focus();
                requestAnimationFrame(() => {
                  if (field.current === input && input.value === prefix + after)
                    input.setSelectionRange(prefix.length, prefix.length);
                });
              }}
            />
          )}
          {props.voiceKey && (
            <Dictation
              key={`voice:${props.voiceKey}`}
              disabled={props.locked || props.sending}
              insert={(text) => {
                props.onDraft(
                  `${props.draft}${props.draft && !/\s$/.test(props.draft) ? " " : ""}${text}`,
                );
                requestAnimationFrame(() => field.current?.focus());
              }}
            />
          )}
          {!phone && attach && (
            <span
              aria-hidden="true"
              className={chatClass("", chatLayout.composerSpace)}
            />
          )}
          {!phone && uploadHint}
          {props.locked ? (
            <Button type="button" disabled>
              {props.lockedLabel ?? "Archiving…"}
            </Button>
          ) : props.sending ? (
            <Button
              type="button"
              variant="outline"
              xstyle={chatLayout.toolbarButton}
              onClick={props.onStop}
              disabled={!props.onStop}
              title="Stop receiving the response. Completed actions are not undone."
            >
              Stop
            </Button>
          ) : (
            <Button
              className="studio-chat-composer-action"
              type="submit"
              size={phone ? "icon" : "default"}
              variant={phone ? "ghost" : "default"}
              xstyle={phone ? chatLayout.phoneSend : chatLayout.toolbarButton}
              aria-label="Send message"
              disabled={
                props.uploading ||
                props.uploadAttempts.length > 0 ||
                props.attaching !== undefined ||
                (!props.draft.trim() && props.uploads.length === 0)
              }
            >
              {phone ? (
                <span className={chatClass("", chatLayout.sendSurface)}>
                  <StudioPhoneIcon name="send" />
                </span>
              ) : (
                "↑"
              )}
            </Button>
          )}
        </div>
      </form>
      <small
        id="studio-chat-composer-hint"
        className={chatClass(
          "studio-chat-composer-hint",
          chatLayout.composerHint,
        )}
      >
        {props.awaitingApproval
          ? "Use the approval card to confirm. Enter sends a message."
          : "Enter to send · Shift+Enter for a new line"}
      </small>
    </footer>
  );
}

/** The item a message waits for, and what to do when it was not attached. */
function AttachingItem({
  item,
  disabled,
}: {
  item: ChatAttaching;
  disabled: boolean;
}): ReactElement {
  const { label, failure } = item;
  return (
    <li className={chatClass("studio-chat-upload", chatLayout.upload)}>
      <div className={chatClass("", chatLayout.uploadName)}>
        {failure === undefined ? (
          <>
            <StudioStatus inline tone="busy">
              Attaching “{label}”…
            </StudioStatus>
            <progress aria-label={`Attaching ${label}`} />
          </>
        ) : (
          <StudioStatus inline tone="error">
            “{label}” is not attached: {failure}
          </StudioStatus>
        )}
      </div>
      {failure !== undefined && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            xstyle={chatLayout.toolbarButton}
            disabled={disabled}
            onClick={item.retry}
          >
            Try again
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            xstyle={chatLayout.toolbarButton}
            onClick={item.drop}
          >
            Ask without it
          </Button>
        </>
      )}
    </li>
  );
}

function DraftUploadPreview({
  upload,
}: {
  upload: ChatUploadResponse;
}): ReactElement | null {
  const [failed, setFailed] = useState(false);
  if (failed || !upload.mediaType.startsWith("image/")) return null;
  return (
    <img
      className={chatClass(
        "studio-chat-draft-preview",
        chatLayout.uploadPreview,
      )}
      src={upload.url}
      alt={upload.filename}
      onError={() => setFailed(true)}
    />
  );
}
