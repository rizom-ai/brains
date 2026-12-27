import type { StudioPageContext } from "@brains/contracts";
import type { ChatAttachment } from "@brains/sdk/internal/interface-runtime";

/**
 * The page a conversation is about, told to the model as what to read: the
 * page's own read at the filters it stands on, never a copy of what it shows.
 */
export function pageContextAttachment(
  page: NonNullable<StudioPageContext>,
): ChatAttachment {
  const content = [
    `The operator has the page "${page.label}" open in Studio and is asking about what it shows. "Here", "this", "these" and a question without a subject are about that page.`,
    `Read it first with ${page.tool}, input ${JSON.stringify(page.input)}: that is what the page shows, at the filters they chose. Read it again for every question, also when an earlier answer lists it: others change it too.`,
    "Answer from what it returns. When they ask to change things on it, do so with the actions made for them, for every one they mean and with everything they ask of it, and never with a generic update. If it is not clear which ones they mean, say which you take it to be and ask.",
  ].join("\n\n");
  return {
    kind: "text",
    filename: "open-page.md",
    mediaType: "text/markdown",
    content,
    sizeBytes: new TextEncoder().encode(content).byteLength,
  };
}
