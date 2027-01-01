/** @jsxImportSource react */
import { StudioActionStatus, StudioStatus } from "./studio-status";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  useAction,
} from "@brains/app-ui-react";
import type { ChatHistoryMessage } from "@brains/contracts/chat";
import { useRef, useState, type ReactElement } from "react";
import { ReviewPreferences } from "./review-style";
import { WritingDialog } from "./note-post-draft";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

export function MessageActions(props: {
  preferenceSession?: string | null;
  message: ChatHistoryMessage;
  previous: ChatHistoryMessage | undefined;
  disabled: boolean;
  writing?: {
    note: string[] | undefined;
    post: string[] | undefined;
    open: (type: "note" | "post", id: string) => void;
  };
  onDraft: (text: string) => void;
  bookmarked: boolean;
  toggleBookmark: () => void;
  onBranch: () => Promise<void>;
  onRegenerate?: ((text: string) => void) | undefined;
}): ReactElement {
  const { message, previous } = props;
  const user = message.role === "user";
  const prompt = user
    ? message
    : previous?.role === "user"
      ? previous
      : undefined;
  const trigger = useRef<HTMLButtonElement>(null);
  const draft = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [copyTo, setCopyTo] = useState<"note" | "post">();
  const writing =
    message.role === "assistant" && message.content.trim()
      ? props.writing
      : undefined;
  const audiences = copyTo && writing?.[copyTo];
  const copying = useAction();
  const branch = useAction();
  const branching = branch.running;
  const [repeat, setRepeat] = useState(false);
  const canRepeat =
    !user &&
    props.onRegenerate &&
    !prompt?.attachments?.length &&
    !prompt?.cards?.some((card) => card.kind === "attachment");
  function copy(): Promise<boolean> {
    branch.clear();
    return copying.run(
      async () => {
        await navigator.clipboard.writeText(message.content);
        return { done: "Copied to clipboard." };
      },
      {
        failed: "Couldn’t copy. Select the message text to copy it manually.",
      },
    );
  }
  function startBranch(): Promise<boolean> {
    copying.clear();
    return branch.run(
      async () => {
        await props.onBranch();
        setOpen(false);
      },
      {
        failed:
          "Couldn’t create a branch. Check the conversation and try again.",
      },
    );
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={user ? "Message options" : "Reply options"}
        ref={trigger}
        className={chatClass("", chatLayout.turnMenu)}
        onClick={() => {
          copying.clear();
          branch.clear();
          setRepeat(false);
          setOpen(true);
        }}
      >
        {props.bookmarked ? "★" : "•••"}
      </button>
      {copyTo && writing && audiences && (
        <WritingDialog
          title=""
          reply={{ entityType: copyTo, body: message.content }}
          audiences={audiences}
          cancel={() => setCopyTo(undefined)}
          open={(id) => {
            setCopyTo(undefined);
            writing.open(copyTo, id);
          }}
        />
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!branching) setOpen(value);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const text = draft.current;
            draft.current = null;
            if (text) props.onDraft(text);
            else trigger.current?.focus();
          }}
        >
          <DialogTitle>
            {user ? "Message options" : "Reply options"}
          </DialogTitle>
          <div className={chatClass("", chatLayout.cards)}>
            <Button type="button" variant="outline" onClick={() => void copy()}>
              Copy text
            </Button>
            {(["note", "post"] as const).map((type) =>
              writing?.[type]?.length ? (
                <Button
                  key={type}
                  type="button"
                  variant="outline"
                  disabled={branching}
                  onClick={() => {
                    setOpen(false);
                    setCopyTo(type);
                  }}
                >
                  {type === "note" ? "Save as note" : "Create draft"}
                </Button>
              ) : null,
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                props.toggleBookmark();
                setOpen(false);
              }}
            >
              {props.bookmarked ? "Remove bookmark" : "Bookmark message"}
            </Button>
            {open &&
              user &&
              props.preferenceSession &&
              message.content.trim() &&
              !props.disabled && (
                <ReviewPreferences
                  key={JSON.stringify([
                    props.preferenceSession,
                    message.id,
                    message.content,
                  ])}
                  session={props.preferenceSession}
                  correction={message.content}
                />
              )}
            {prompt?.content.trim() && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={props.disabled || branching}
                  onClick={() => {
                    if (canRepeat) {
                      setRepeat(true);
                      return;
                    }
                    draft.current = prompt.content;
                    setOpen(false);
                  }}
                >
                  {user
                    ? "Edit and resend"
                    : canRepeat
                      ? "Regenerate reply"
                      : "Edit original request"}
                </Button>
                {repeat && canRepeat && (
                  <pre className={chatClass("", chatLayout.source)}>
                    {prompt.content}
                  </pre>
                )}
                <p className={chatClass("", chatLayout.cardText)}>
                  {canRepeat
                    ? "Get another answer in this conversation. Sending the request again can repeat its actions."
                    : "Review the text in the composer before sending. Files aren’t reattached."}
                </p>
                {repeat && canRepeat && (
                  <Button
                    type="button"
                    disabled={props.disabled || branching}
                    onClick={() => {
                      setOpen(false);
                      props.onRegenerate?.(prompt.content);
                    }}
                  >
                    Send again
                  </Button>
                )}
              </>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={props.disabled || branching}
              onClick={() => void startBranch()}
            >
              {branching ? "Creating branch…" : "Branch from here"}
            </Button>
            <p className={chatClass("", chatLayout.cardText)}>
              Start a separate conversation with the visible text through this
              message. Files, tools and pending approvals stay in the original.
            </p>
            <StudioActionStatus inline state={copying.state} />
            {branch.failure && (
              <StudioStatus inline tone="error">
                {branch.failure}
              </StudioStatus>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
