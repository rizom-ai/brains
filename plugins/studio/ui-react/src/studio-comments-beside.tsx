/** @jsxImportSource react */
import { StudioBesidePanel } from "./studio-beside-panel";
import { StudioStatus } from "./studio-status";
import { Button, useAction } from "@brains/app-ui-react";
import { errorMessage } from "./ui-utils";
import {
  COMMENT_TEXT_LENGTH,
  type CommentAction,
  type CommentPassage,
  type CommentThread,
} from "@brains/contracts";
import * as stylex from "@stylexjs/stylex";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import {
  canRemoveThread,
  passageLine,
  placeComments,
  proposalSource,
  remarkTime,
} from "./comment-model";
import { askStyles as panel } from "./studio-ask-panel.styles";
import { commentStyles as s } from "./studio-comments.styles";
import { useCommentDraft, type CommentDraft } from "./comment-drafts";
import type { CommentedEntry, StudioCommentsState } from "./use-entry-comments";
import { usePanelFocus } from "./use-panel-focus";

/**
 * Comments, docked beside the editor: one thread per passage, in the order
 * the passages come in the entry. A thread whose passage is no longer in
 * the entry stays, and can be attached to other words.
 */
export function StudioCommentsBeside(props: {
  comments: StudioCommentsState;
  entry: CommentedEntry;
  /** The entry's text as it is shown now, to find the passages in. */
  text: string;
  onClose: () => void;
}): ReactElement {
  const { comments, entry } = props;
  const panelRef = useRef<HTMLElement>(null);
  usePanelFocus(
    panelRef,
    "textarea[data-comment-new]",
    "[data-studio-comments-toggle], [data-studio-editor] *",
  );
  // Finding a changed passage again is work: typing does not wait for it.
  const text = useDeferredValue(props.text);
  const placed = useMemo(
    () => placeComments(text, comments.threads),
    [text, comments.threads],
  );
  const { draft, active } = comments;
  // The thread in view is in view here too.
  useEffect(() => {
    if (!active) return;
    panelRef.current
      ?.querySelector(`[data-comment-thread="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <StudioBesidePanel
      ref={panelRef}
      onDismiss={props.onClose}
      {...stylex.props(panel.panel)}
      aria-label="Comments"
      data-studio-comments=""
    >
      <header {...stylex.props(panel.head)}>
        <h2 {...stylex.props(panel.title)}>Comments</h2>
        {placed.open.length > 0 && (
          <span
            {...stylex.props(s.count)}
            aria-label={`${placed.open.length} open`}
          >
            {placed.open.length}
          </span>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          xstyle={panel.close}
          aria-label="Close comments"
          onClick={props.onClose}
        >
          ×
        </Button>
      </header>
      <div {...stylex.props(s.list)}>
        {comments.away && (
          <StudioStatus tone="error">
            Comments cannot be reached right now. What is shown may be old.
          </StudioStatus>
        )}
        {draft && (
          <NewThread
            key={`${draft.before}\n${draft.quote}`}
            passage={draft}
            onCancel={comments.cancel}
            draft={comments.drafts.for(draft)}
            onSent={() => comments.sent(draft)}
            onSay={(said, submissionId) =>
              comments.act({
                act: "open",
                submissionId,
                ...entry,
                passage: draft,
                text: said,
              })
            }
          />
        )}
        {comments.proposals.length > 0 && (
          <section {...stylex.props(s.proposals)} aria-label="Suggested">
            <h3 {...stylex.props(s.proposalsHead)}>
              Suggested from conversations
            </h3>
            {comments.proposals.map((proposal) => (
              <Proposal
                key={proposal.id}
                proposal={proposal}
                active={active === proposal.id}
                comments={comments}
              />
            ))}
          </section>
        )}
        {!draft &&
          !comments.away &&
          comments.threads.length === 0 &&
          comments.proposals.length === 0 && (
            <StudioStatus tone="info">
              No comments yet. Select words in the entry and choose Comment to
              say something about them.
            </StudioStatus>
          )}
        {placed.open.map(({ thread, range }) => (
          <Thread
            key={thread.id}
            thread={thread}
            lost={!range}
            active={active === thread.id}
            comments={comments}
          />
        ))}
        {placed.resolved.length > 0 && (
          <details {...stylex.props(s.resolved)}>
            <summary {...stylex.props(s.resolvedHead)}>
              Resolved ({placed.resolved.length})
            </summary>
            {placed.resolved.map((thread) => (
              <Thread
                key={thread.id}
                thread={thread}
                lost={false}
                active={active === thread.id}
                comments={comments}
              />
            ))}
          </details>
        )}
      </div>
    </StudioBesidePanel>
  );
}

/** What is being done to a thread, and why the last try did not work. */
function useDoing(
  act: StudioCommentsState["act"],
): [boolean, string | null, (action: CommentAction) => Promise<boolean>] {
  const doing = useAction();
  const run = (action: CommentAction): Promise<boolean> =>
    doing.run(
      async () => {
        const failure = await act(action);
        return failure === null ? undefined : { failed: failure };
      },
      { failed: errorMessage },
    );
  return [doing.running, doing.failure ?? null, run];
}

/** ⌘↵ or Ctrl+↵ says it, as in every other place Studio is written in. */
function saysIt(event: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
}): boolean {
  return event.key === "Enter" && (event.metaKey || event.ctrlKey);
}

function NewThread(props: {
  passage: CommentPassage;
  draft: CommentDraft;
  onSay: (text: string, submissionId: string) => Promise<string | null>;
  onSent: () => void;
  onCancel: () => void;
}): ReactElement {
  const { text, busy, notice: error } = useCommentDraft(props.draft);
  const say = async (): Promise<void> => {
    if (await props.draft.submit(props.onSay)) props.onSent();
  };
  return (
    <article {...stylex.props(s.card, s.cardActive)} data-comment-draft="">
      <blockquote {...stylex.props(s.quote)}>
        {passageLine(props.passage)}
      </blockquote>
      <div {...stylex.props(s.write)}>
        <textarea
          {...stylex.props(s.input)}
          data-comment-new=""
          aria-label="Comment"
          placeholder="Comment on these words…"
          rows={3}
          maxLength={COMMENT_TEXT_LENGTH}
          value={text}
          autoFocus
          onChange={(event) => props.draft.write(event.target.value)}
          onKeyDown={(event) => {
            if (saysIt(event)) {
              event.preventDefault();
              void say();
            } else if (event.key === "Escape" && !busy && !text.trim())
              props.onCancel();
          }}
        />
        {error && <StudioStatus tone="error">{error}</StudioStatus>}
        <div {...stylex.props(s.actions)}>
          <Button
            type="button"
            size="sm"
            disabled={!text.trim() || busy}
            onClick={() => void say()}
          >
            Comment
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={props.onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * What people said about a passage somewhere else, which the brain proposes
 * as a thread: only this reader sees it until they add it.
 */
function Proposal(props: {
  proposal: CommentThread;
  active: boolean;
  comments: StudioCommentsState;
}): ReactElement {
  const { proposal, active, comments } = props;
  const threadId = proposal.id;
  const [busy, error, run] = useDoing(comments.act);
  return (
    <article
      {...stylex.props(s.card, s.cardProposed, active && s.cardActive)}
      data-comment-proposal={threadId}
      aria-current={active ? "true" : undefined}
    >
      <p {...stylex.props(s.source)}>{proposalSource(proposal)}</p>
      <button
        type="button"
        {...stylex.props(s.quote)}
        title="Show this passage in the entry"
        onClick={() => comments.setActive(threadId)}
      >
        {passageLine(proposal.passage)}
      </button>
      <Remarks thread={proposal} />
      <div {...stylex.props(s.actions)}>
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => void run({ act: "accept", threadId })}
        >
          Add to comments
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void run({ act: "dismiss", threadId })}
        >
          Dismiss
        </Button>
      </div>
      {error && <StudioStatus tone="error">{error}</StudioStatus>}
    </article>
  );
}

function Remarks(props: { thread: CommentThread }): ReactElement {
  return (
    <ol {...stylex.props(s.remarks)}>
      {props.thread.remarks.map((remark, index) => (
        <li key={`${remark.at}:${index}`} {...stylex.props(s.remark)}>
          <span {...stylex.props(s.who)}>
            {remark.name}
            <time dateTime={remark.at} {...stylex.props(s.when)}>
              {remarkTime(remark.at)}
            </time>
          </span>
          <p {...stylex.props(s.said)}>{remark.text}</p>
        </li>
      ))}
    </ol>
  );
}

function Thread(props: {
  thread: CommentThread;
  /** Its passage is no longer in the entry. */
  lost: boolean;
  active: boolean;
  comments: StudioCommentsState;
}): ReactElement {
  const { thread, lost, active, comments } = props;
  const threadId = thread.id;
  const draft = comments.drafts.for(threadId);
  const { text: reply, busy: sending, notice } = useCommentDraft(draft);
  const [removing, setRemoving] = useState(false);
  const [acting, failure, run] = useDoing(comments.act);
  const busy = acting || sending;
  const error = failure ?? notice;
  const answer = async (): Promise<void> => {
    if (!busy)
      await draft.submit((text, submissionId) =>
        comments.act({ act: "answer", threadId, text, submissionId }),
      );
  };
  const replacement =
    comments.attaching?.threadId === threadId
      ? comments.attaching.passage
      : undefined;
  const selected = replacement ?? comments.selected;
  return (
    <article
      {...stylex.props(s.card, active && s.cardActive, lost && s.cardLost)}
      data-comment-thread={threadId}
      aria-current={active ? "true" : undefined}
    >
      <button
        type="button"
        {...stylex.props(s.quote)}
        title={lost ? undefined : "Show this passage in the entry"}
        onClick={() => comments.setActive(threadId)}
      >
        {passageLine(thread.passage)}
      </button>
      {lost && (
        <>
          <p {...stylex.props(s.lost)}>
            These words are no longer in the entry.{" "}
            {replacement
              ? `Attach to “${passageLine(replacement)}”?`
              : "Select the words this is about now, then attach it to them."}
          </p>
          <div {...stylex.props(s.actions)}>
            {!selected && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => comments.selectReplacement(threadId)}
              >
                Select new words
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!selected || busy}
              // The selection in the entry stays while this is pressed.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (selected)
                  void run({ act: "attach", threadId, passage: selected });
              }}
            >
              Attach to the selected words
            </Button>
          </div>
        </>
      )}
      <Remarks thread={thread} />
      {thread.resolved ? (
        <>
          <p {...stylex.props(s.resolvedBy)}>
            Resolved by {thread.resolved.name} ·{" "}
            {remarkTime(thread.resolved.at)}
          </p>
          <div {...stylex.props(s.actions)}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void run({ act: "reopen", threadId })}
            >
              Reopen
            </Button>
          </div>
        </>
      ) : (
        <div {...stylex.props(s.write)}>
          <textarea
            {...stylex.props(s.input)}
            aria-label="Reply"
            placeholder="Reply…"
            rows={1}
            maxLength={COMMENT_TEXT_LENGTH}
            value={reply}
            onFocus={() => comments.setActive(threadId)}
            onChange={(event) => draft.write(event.target.value)}
            onKeyDown={(event) => {
              if (saysIt(event)) {
                event.preventDefault();
                void answer();
              }
            }}
          />
          <div {...stylex.props(s.actions)}>
            {reply.trim() && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void answer()}
              >
                Reply
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void run({ act: "resolve", threadId })}
            >
              Resolve
            </Button>
          </div>
        </div>
      )}
      {canRemoveThread(thread, comments.reader) && (
        <div {...stylex.props(s.actions)}>
          {removing ? (
            <>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => void run({ act: "remove", threadId })}
              >
                Remove for everyone
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRemoving(false)}
              >
                Keep
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              xstyle={s.spacer}
              aria-label="Remove this thread"
              onClick={() => setRemoving(true)}
            >
              Remove
            </Button>
          )}
        </div>
      )}
      {error && <StudioStatus tone="error">{error}</StudioStatus>}
    </article>
  );
}
