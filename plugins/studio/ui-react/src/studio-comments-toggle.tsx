/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { CommentPassage } from "@brains/contracts";
import { useRef, type ReactElement } from "react";
import { askStyles } from "./studio-ask-panel.styles";
import type { StudioCommentsState } from "./use-entry-comments";

/**
 * Comments on the entry. With words selected it comments on them; without,
 * it opens and closes the comments beside the entry. It sits where Ask
 * does: in the document's head, and on a phone in the bar below the writing.
 */
export function StudioCommentsToggle(props: {
  comments: StudioCommentsState;
  /** `only` for who reads the entry, and has no bar to find it in. */
  placement: "head" | "bar" | "only";
}): ReactElement {
  const { comments } = props;
  // Pressing a button can drop the page's selection before the press counts.
  const held = useRef<CommentPassage | null>(null);
  const open = comments.threads.filter((thread) => !thread.resolved).length;
  const suggested = comments.proposals.length;
  const count = [
    ...(open ? [String(open)] : []),
    ...(suggested ? [`${suggested} suggested`] : []),
  ];
  return (
    <Button
      type="button"
      variant="ghost"
      xstyle={
        {
          head: askStyles.toggleHead,
          bar: askStyles.toggleBar,
          only: askStyles.toggleAlways,
        }[props.placement]
      }
      data-studio-comments-toggle={props.placement}
      aria-pressed={comments.open}
      title={
        comments.selected
          ? comments.attaching
            ? "Use these words for the comment"
            : "Comment on the selected words"
          : "Comments on this entry"
      }
      onPointerDown={() => {
        held.current = comments.selected;
      }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        const passage = held.current ?? comments.selected;
        held.current = null;
        if (passage) comments.begin(passage);
        else comments.setOpen(!comments.open);
      }}
    >
      {comments.selected
        ? comments.attaching
          ? "Use words"
          : "Comment"
        : ["Comments", ...count].join(" · ")}
    </Button>
  );
}
