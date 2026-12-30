import type { LinkMetadata } from "../schemas/link";

// Legacy: links stored before `processingError` said why a capture failed hold these lines as their text and description; removed with link-capture-lines (docs/legacy-code-inventory.json).

const FAILED = "Could not capture link: ";
const IN_PROGRESS = "Link capture is in progress.";

/** Whether a link's text is nobody's: empty, or still the brain's own line. */
export function holdsNoText(link: {
  readonly content: string;
  readonly metadata: LinkMetadata;
}): boolean {
  const { url, description } = link.metadata;
  const text = link.content.trim();
  return (
    text === "" ||
    text === `Pending link capture for ${url}.` ||
    (text.startsWith(FAILED) && text === description?.trim())
  );
}

/** What a link is about, without a line of the brain's in its place. */
export function ownDescription(description: string | undefined): string {
  return description === undefined ||
    description === IN_PROGRESS ||
    description.startsWith(FAILED)
    ? ""
    : description;
}
