import type { ChatCanvas } from "@brains/contracts/chat";
import { selectionLimit, replyLimit } from "./chat-selection";

/** The private draft: numbered, so that a check can name a section by number. */
export function applicationBody(
  requirements: { requirement: string; draft?: string | undefined }[],
): string {
  return requirements
    .map((r, i) => `## ${i + 1}. ${r.requirement}\n\n${r.draft ?? ""}`)
    .join("\n\n");
}
const unnumbered = (heading: string): string => heading.replace(/^\d+\. /, "");

/** Use only exact, unique requirement headings. Compare against the human's
 * working copy, not against the previous wording returned by the model. */
export function applicationRevision(
  canvas: ChatCanvas,
  input: {
    project: string;
    opportunity: string;
    requirement: string;
    draft: string;
  },
):
  | { original: string; reply: string; apply: (accepted: string) => string }
  | undefined {
  const { body, application } = canvas;
  if (
    canvas.entityType !== "opportunity" ||
    canvas.id !== input.opportunity ||
    !application?.some(
      (s) => s.entityType === "project" && s.id === input.project,
    ) ||
    !application.some(
      (s) => s.entityType === "opportunity" && s.id === input.opportunity,
    ) ||
    input.draft.length > replyLimit ||
    !input.draft.trim() ||
    /[\r\n]/.test(input.requirement)
  )
    return;
  const headings = [...body.matchAll(/^## (.+)$/gm)];
  const matching = headings.filter(
    (h) => unnumbered(h[1] ?? "") === unnumbered(input.requirement),
  );
  const heading = matching[0];
  if (!heading || matching.length !== 1) return;
  const start = heading.index + heading[0].length;
  const block = body.slice(
    start,
    headings[headings.indexOf(heading) + 1]?.index,
  );
  const original = block.trim();
  if (!original || original === input.draft || original.length > selectionLimit)
    return;
  const from = start + block.indexOf(original);
  return {
    original,
    reply: input.draft,
    apply: (accepted): string =>
      body.slice(0, from) + accepted + body.slice(from + original.length),
  };
}
