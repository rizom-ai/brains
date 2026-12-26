import type { A2APeerAnswer } from "@brains/contracts";
import type { ChatHistoryMessage } from "@brains/contracts/chat";
import {
  STUDIO_ENTRY_CONTEXT_SOURCE,
  studioEntryContextItemId,
} from "@brains/contracts/studio-entry-context";
import { STUDIO_PAGE_CONTEXT_SOURCE } from "@brains/contracts/studio-page-context";
import type { Proposal, ProposalField } from "./chat-proposals";

/** A passage selected in the body when the question was asked. */
export interface AskSelection {
  from: number;
  to: number;
  text: string;
}

/** The longest filter a question carries, as Chat accepts. */
const MAX_FILTER_LENGTH = 500;

/** The most a connected brain is sent, as the ask-agent route accepts. */
const MAX_PEER_PASSAGE = 8_000;

/** Widgets whose value is prose an answer could propose. */
const PROSE_WIDGETS: ReadonlySet<string> = new Set(["string", "text"]);

/**
 * Starters, as the rewrite bar's presets were. Rewrite asks for the
 * replacement alone, so a connected brain's answer can replace the selection.
 */
export const ASK_STARTERS: ReadonlyArray<{
  label: string;
  instruction: string;
  rewrite: boolean;
}> = [
  { label: "Review", instruction: "Review this selection.", rewrite: false },
  {
    label: "Fact-check",
    instruction: "Fact-check this selection.",
    rewrite: false,
  },
  {
    label: "Related",
    instruction: "What related context do you know?",
    rewrite: false,
  },
  {
    label: "Rewrite",
    instruction:
      "Rewrite this selection. Return only replacement markdown without commentary.",
    rewrite: true,
  },
];

/** Whether a question asks for a rewrite, as the Rewrite starter does. */
export function asksRewrite(question: string): boolean {
  return /^rewrite\b/i.test(question.trim());
}

/**
 * The body with the selected passage replaced: where it still stands, or
 * where it now appears once. Null when it is gone or ambiguous, so a
 * replacement never lands on text the reader did not select.
 */
export function replaceSelection(
  body: string,
  selection: AskSelection,
  replacement: string,
): string | null {
  if (body.slice(selection.from, selection.to) === selection.text)
    return (
      body.slice(0, selection.from) + replacement + body.slice(selection.to)
    );
  const at = body.indexOf(selection.text);
  if (at < 0 || body.indexOf(selection.text, at + 1) >= 0) return null;
  return (
    body.slice(0, at) + replacement + body.slice(at + selection.text.length)
  );
}

/**
 * The fields an answer may propose text for: text fields, the body, and the
 * passage selected when it was asked, which stays a proposal after the
 * selection is gone.
 */
export function askFields(
  descriptors: ReadonlyArray<{
    name: string;
    label: string;
    widget: string;
    secret?: true | undefined;
  }>,
): ProposalField[] {
  return [
    ...descriptors
      .filter((field) => PROSE_WIDGETS.has(field.widget) && !field.secret)
      .map((field) => ({ name: field.name, label: field.label })),
    { name: "body", label: "Body" },
    { name: "selection", label: "Selection" },
  ];
}

/** Never offer a rewrite of a prefix as a replacement for the whole passage. */
export function peerPassage(
  body: string,
  selection: AskSelection | null,
): string | null {
  const passage = selection?.text ?? body;
  return passage.length <= MAX_PEER_PASSAGE ? passage : null;
}

/** Task status is authoritative. A failure may have text, even Markdown. */
export function peerAnswerError(answer: A2APeerAnswer): string | null {
  const text = answer.response.trim();
  if (answer.state === "completed" && text) return null;
  return text || "No completed answer was received.";
}

/** A peer's sources belong to this answer, never to the proposed replacement.
 * Even an unaddressed citation must not open a same-named local entry. */
export function peerAnswerCards(
  answer: A2APeerAnswer,
  agent: string,
): NonNullable<ChatHistoryMessage["cards"]> {
  if (!answer.sources.length) return [];
  const sources = answer.sources.map((source) => {
    const url =
      source.url && URL.canParse(source.url) ? new URL(source.url) : null;
    return {
      ...source,
      ...(!source.address && !source.brain && { brain: { name: agent } }),
      url:
        url?.protocol === "https:" && !url.username && !url.password
          ? url.href
          : undefined,
    };
  });
  return [{ kind: "sources", id: "sources:peer", sources }];
}

/** The composer's prompt: who is asked, and about what. */
export function askPlaceholder(input: {
  who: string | null;
  selected: boolean;
  typeLabel: string;
}): string {
  const about = input.selected ? "the selection" : `this ${input.typeLabel}`;
  return input.who ? `Ask ${input.who} about ${about}…` : `Ask about ${about}…`;
}

/** What Ask is about: one entry, or a whole page as its filters have it. */
export type AskSubject =
  | {
      readonly kind: "entry";
      readonly entityType: string;
      readonly entityId: string;
    }
  | {
      readonly kind: "page";
      readonly id: string;
      readonly query: Readonly<Record<string, string>>;
    };

/** A page's filters as a question carries them: what is no filter stays out. */
export function pageQuery(
  query: Readonly<Record<string, string | number | undefined>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(query).flatMap(([key, value]) => {
      const text = value === undefined ? "" : String(value);
      return text && text.length <= MAX_FILTER_LENGTH ? [[key, text]] : [];
    }),
  );
}

/** Where the conversation about something is kept: one for each. */
export function askContext(subject: AskSubject): {
  sourceId: string;
  itemId: string;
} {
  return subject.kind === "page"
    ? { sourceId: STUDIO_PAGE_CONTEXT_SOURCE, itemId: subject.id }
    : {
        sourceId: STUDIO_ENTRY_CONTEXT_SOURCE,
        itemId: studioEntryContextItemId(subject.entityType, subject.entityId),
      };
}

/** The open draft, as Ask reads it and writes in it. */
export interface AskDraft {
  /** A field's text as it stands in the editor. */
  read: (field: string) => string;
  /** The same field as it is saved, which is what this brain reads. */
  saved: (field: string) => string;
  /** Puts text in a field; `fromBrains` are those whose content it may hold. */
  write: (field: string, text: string, fromBrains: readonly string[]) => void;
}

/** What Ask is beside when nothing there is edited: read, never written. */
export function readOnlyDraft(body: string): AskDraft {
  const read = (field: string): string => (field === "body" ? body : "");
  return { read, saved: read, write: (): void => {} };
}

/** The longest text the brain is shown whole, so may write whole again. */
const WHOLE_TEXT = 50_000;

/** The field an answer's text ends up in: a selection is part of the body. */
export function fieldOf({ field }: Proposal): string {
  return field === "selection" ? "body" : field;
}

/** A field's text with what an answer wrote put in it, or why it cannot be. */
export function withAnswerText(
  current: string,
  proposal: Proposal,
  selection: AskSelection | null,
): { text: string } | { refused: string } {
  if (proposal.field === "selection") {
    const text = selection
      ? replaceSelection(current, selection, proposal.text)
      : null;
    return text === null
      ? {
          refused:
            "The selected passage has changed. Select it again and ask once more.",
        }
      : { text };
  }
  const { from } = proposal;
  if (from !== undefined) {
    const text = replaceSelection(
      current,
      { from: 0, to: 0, text: from },
      proposal.text,
    );
    return !from || text === null
      ? {
          refused:
            "The passage to change is not in the text as your brain quoted it. Select it, then ask again.",
        }
      : { text };
  }
  if (current.length > WHOLE_TEXT)
    return {
      refused:
        "This text is too long to replace whole. Select a passage, then ask again.",
    };
  return { text: proposal.text };
}

/** Whether what an answer wrote stands in the field already. */
export function isInText(current: string, { text, from }: Proposal): boolean {
  if (from === undefined) return current === text;
  const replaced = !current.includes(from) || text.includes(from);
  return replaced && current.includes(text);
}

/** What an answer changed: each field as it was, and as it is now. */
export type AnswerChanges = ReadonlyMap<
  string,
  { before: string; after: string }
>;

/**
 * What an answer's changes make of the draft: every one, or none and why. A
 * whole field is only replaced when it still is what the brain was asked
 * about, so nothing written meanwhile is lost; a passage may be replaced
 * wherever it still stands. What was only proposed is left to the person.
 */
export function answerChanges(
  proposals: readonly Proposal[],
  options: {
    read: (field: string) => string;
    /** The field as it was when the question was asked. */
    asked: (field: string) => string;
    selection: AskSelection | null;
  },
): AnswerChanges | { refused: string } {
  return proposals
    .filter(({ kind }) => kind !== "proposal")
    .reduce((made: AnswerChanges | { refused: string }, proposal) => {
      if ("refused" in made) return made;
      const field = fieldOf(proposal);
      const before = made.get(field)?.before ?? options.read(field);
      if (
        proposal.kind === "change" &&
        proposal.field !== "selection" &&
        before !== options.asked(field)
      )
        return {
          refused:
            "The text changed while your brain was writing. Read its version, then apply it if you still want it.",
        };
      const next = withAnswerText(
        made.get(field)?.after ?? before,
        proposal,
        options.selection,
      );
      return "refused" in next
        ? next
        : new Map([...made, [field, { before, after: next.text }]]);
    }, new Map());
}

/** What is written but not saved, for the brain to read in place of the saved text. */
export function unsavedText(
  draft: Pick<AskDraft, "read" | "saved">,
  fields: readonly ProposalField[],
): string {
  return fields
    .filter(
      ({ name }) =>
        name !== "selection" && draft.read(name) !== draft.saved(name),
    )
    .map(({ name, label }) => `# ${name} (${label})\n\n${draft.read(name)}`)
    .join("\n\n");
}
