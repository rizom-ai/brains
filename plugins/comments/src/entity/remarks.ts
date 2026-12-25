import {
  commentMarkSchema,
  commentRemarkSchema,
  type CommentRemark,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";

/**
 * A thread's body: its remarks, oldest first. Each begins with a heading
 * that names its writer for whoever reads the file, and carries who and when
 * for the brain:
 *
 *     ### Noor Reed <!-- {"by":"…","name":"Noor Reed","at":"…"} -->
 *
 *     Is eleven right?
 *
 * Only the brain writes a thread, so the form is strict: a body that is not
 * one is refused, not guessed at.
 */
const HEADING = /^### .* <!-- (\{.*\}) -->$/;
/** A line of a remark that would read as a heading is kept behind a backslash. */
const GUARDED = /^\\*### /;

export function encodeRemarks(remarks: readonly CommentRemark[]): string {
  return remarks
    .map(({ text, ...head }) => {
      const shown = head.name.replace(/[\r\n<>]+/g, " ").trim();
      const guarded = text
        .split("\n")
        .map((line) => (GUARDED.test(line) ? `\\${line}` : line))
        .join("\n");
      // No `<` in what the brain reads back: a name cannot end the comment early.
      const kept = JSON.stringify(head).replace(/</g, "\\u003c");
      return `### ${shown} <!-- ${kept} -->\n\n${guarded}\n`;
    })
    .join("\n");
}

export function decodeRemarks(body: string): CommentRemark[] {
  const lines = body.replace(/\r\n/g, "\n").trim().split("\n");
  const starts = lines.flatMap((line, index) =>
    HEADING.test(line) ? [index] : [],
  );
  if (starts[0] !== 0) throw new Error("A thread begins with a remark");
  return starts.map((start, index) => {
    const head = commentMarkSchema.parse(
      z.json().parse(JSON.parse(HEADING.exec(lines[start] ?? "")?.[1] ?? "")),
    );
    const text = lines
      .slice(start + 1, starts[index + 1])
      .map((line) => (GUARDED.test(line) ? line.slice(1) : line))
      .join("\n")
      .trim();
    return commentRemarkSchema.parse({ ...head, text });
  });
}
