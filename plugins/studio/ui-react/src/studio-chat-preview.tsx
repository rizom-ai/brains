/** @jsxImportSource react */
import { Dialog, DialogContent, DialogTitle } from "@brains/app-ui-react";
import { Fragment, useRef, useState, type ReactElement } from "react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

/** Decorate only the two formats emitted by buildUpdateDiff. Keep all markers,
 * whitespace and empty lines in the text a reader can select and copy. */
function markedLine(line: string): ReactElement | string {
  if (line.startsWith("+ "))
    return <ins className={chatClass("", chatLayout.added)}>{line}</ins>;
  if (line.startsWith("- "))
    return <del className={chatClass("", chatLayout.removed)}>{line}</del>;
  const field = /^([\w.-]+: )(.+?) → (.+)$/.exec(line);
  if (!field || field[3]?.includes(" → ")) return line;
  return (
    <>
      {field[1]}
      <del className={chatClass("", chatLayout.removed)}>{field[2]}</del>
      {" → "}
      <ins className={chatClass("", chatLayout.added)}>{field[3]}</ins>
    </>
  );
}

export function ChatPreview({
  text,
  title,
  toolName,
}: {
  text: string;
  title: string;
  toolName: string;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const lines = toolName === "system_update" ? text.split("\n") : [];
  // Very large or mixed-format previews remain plain text rather than
  // misidentifying individual lines inside a multiline field as changes.
  const diff =
    lines.length > 0 &&
    lines.length <= 400 &&
    (lines.every((line) => /^[+-] /.test(line)) ||
      lines.every((line) => /^[\w.-]+: .* → /.test(line)));
  const content = diff
    ? lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 ? "\n" : ""}
          {markedLine(line)}
        </Fragment>
      ))
    : text;
  return (
    <div className={chatClass("", chatLayout.cards)}>
      <div className={chatClass("", chatLayout.previewHead)}>
        <strong>{diff ? "Proposed changes" : "Preview"}</strong>
        <button
          ref={trigger}
          type="button"
          aria-haspopup="dialog"
          className={chatClass("", chatLayout.expandPreview)}
          onClick={() => setOpen(true)}
        >
          Expand preview
        </button>
      </div>
      <pre
        dir="auto"
        tabIndex={0}
        aria-label="Action preview"
        className={chatClass(
          "studio-chat-card-preview",
          chatLayout.source,
          chatLayout.preview,
        )}
      >
        {content}
      </pre>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          fullScreen
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <div className={chatClass("", chatLayout.reader)}>
            <div className={chatClass("", chatLayout.readerHead)}>
              <span className={chatClass("", chatLayout.reviewFlag)}>
                Preview · Not yet approved
              </span>
              <DialogTitle>{title}</DialogTitle>
            </div>
            <pre
              dir="auto"
              tabIndex={0}
              aria-label="Expanded action preview"
              className={chatClass("", chatLayout.readerText)}
            >
              {content}
            </pre>
            <button
              type="button"
              className={chatClass("", chatLayout.button)}
              onClick={() => setOpen(false)}
            >
              Back to approval
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
