/** @jsxImportSource react */
import { useMemo, useState, type ReactElement } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { passageChanges, revisedPassage } from "./chat-selection";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

function visibleChange(text: string): string {
  return text.trim()
    ? text
    : text.replaceAll(" ", "·").replaceAll("\t", "⇥").replace(/\r?\n/g, "↵\n");
}

export function RewriteReview({
  original,
  reply,
  apply,
  cancel,
}: {
  original: string;
  reply: string;
  apply: (text: string) => void;
  cancel: () => void;
}): ReactElement {
  const changes = useMemo(
    () => passageChanges(original, reply),
    [original, reply],
  );
  const [votes, setVotes] = useState(new Map<number, boolean>());
  const accepted = new Set(
    [...votes].filter(([, yes]) => yes).map(([index]) => index),
  );
  const result = revisedPassage(original, changes, accepted);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <DialogContent fullScreen aria-describedby={undefined}>
        <div className={chatClass("", chatLayout.reader)}>
          <div className={chatClass("", chatLayout.readerHead)}>
            <span className={chatClass("", chatLayout.reviewFlag)}>
              Canvas · Selected passage
            </span>
            <DialogTitle>Review rewrite</DialogTitle>
            <small role="status">
              {accepted.size} accepted · {votes.size - accepted.size} rejected ·{" "}
              {changes.length - votes.size} undecided
            </small>
          </div>
          <section
            tabIndex={0}
            aria-label="Proposed changes"
            className={chatClass("", chatLayout.readerText)}
          >
            {changes.map(({ start, before, after }, i) => (
              <div
                key={start}
                role="group"
                aria-label={`Change ${i + 1}`}
                className={chatClass("", chatLayout.rewriteRow)}
              >
                <div>
                  <small>
                    Change {i + 1} ·{" "}
                    {before ? (after ? "Replace" : "Remove") : "Insert"}
                  </small>
                </div>
                <div>
                  {start > 48 ? "…" : ""}
                  {original.slice(Math.max(0, start - 48), start)}
                  {before && (
                    <del className={chatClass("", chatLayout.removed)}>
                      {visibleChange(before)}
                    </del>
                  )}
                  {after && (
                    <ins className={chatClass("", chatLayout.added)}>
                      {visibleChange(after)}
                    </ins>
                  )}
                  {original.slice(
                    start + before.length,
                    start + before.length + 48,
                  )}
                  {original.length > start + before.length + 48 ? "…" : ""}
                </div>
                <div className={chatClass("", chatLayout.actions)}>
                  {[true, false].map((yes) => (
                    <Button
                      key={String(yes)}
                      type="button"
                      size="sm"
                      variant={votes.get(i) === yes ? "default" : "outline"}
                      aria-pressed={votes.get(i) === yes}
                      onClick={() => {
                        const next = new Map(votes);
                        if (next.get(i) === yes) next.delete(i);
                        else next.set(i, yes);
                        setVotes(next);
                      }}
                    >
                      {yes ? "Accept" : "Reject"}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            <strong>Result in draft</strong>
            <p className={chatClass("", chatLayout.paragraph)}>{result}</p>
          </section>
          <div className={chatClass("", chatLayout.actions)}>
            <Button type="button" variant="outline" onClick={cancel}>
              Back
            </Button>
            <Button
              type="button"
              disabled={result === original && votes.size !== changes.length}
              onClick={() => apply(result)}
            >
              {votes.size === changes.length && !accepted.size
                ? "Keep original"
                : "Apply accepted to draft"}
            </Button>
            <small>
              Other changes stay out. The library entry won’t change.
            </small>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
