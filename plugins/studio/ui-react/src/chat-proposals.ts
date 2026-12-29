/** A field of the open entry an answer may write text for. */
export interface ProposalField {
  name: string;
  label: string;
}

/** Text an answer writes for one field of the open entry. */
export interface Proposal {
  /**
   * A change of a whole field, or an edit of one passage of it, was asked
   * for; a proposal is text the person may want and chooses to apply.
   */
  kind: "change" | "edit" | "proposal";
  field: string;
  label: string;
  text: string;
  /** The passage it replaces, as it stands in the field; none for the whole. */
  from?: string | undefined;
}

/** What stands between the passage a text replaces and that text. */
const BECOMES = "=== becomes ===";
const OPENING = /^(`{3,})(change|edit|proposal)[ \t]+([A-Za-z0-9_-]+)[ \t]*$/;
const FENCE = /^[ \t]*(`{3,})(.*)$/;

interface Block {
  kind: Proposal["kind"];
  name: string;
  text: string;
  /** The line after its closing fence. */
  next: number;
}

/**
 * The block that opens on a line, read to its own closing fence: code inside
 * it, opened with a language of its own, closes first. None when it is still
 * being written.
 */
function blockAt(lines: readonly string[], start: number): Block | undefined {
  const opening = OPENING.exec(lines[start] ?? "");
  if (!opening) return undefined;
  const [, fence = "", kind = "", name = ""] = opening;
  const closed = lines.slice(start + 1).reduce(
    (state: { inner: string; end: number | undefined }, line, index) => {
      if (state.end !== undefined) return state;
      const [, ticks = "", info = ""] = FENCE.exec(line) ?? [];
      if (!ticks) return state;
      if (state.inner) {
        return !info.trim() && ticks.length >= state.inner.length
          ? { ...state, inner: "" }
          : state;
      }
      if (info.trim()) return { ...state, inner: ticks };
      return ticks.length >= fence.length
        ? { ...state, end: start + 1 + index }
        : state;
    },
    { inner: "", end: undefined },
  ).end;
  if (closed === undefined) return undefined;
  return {
    kind: kind === "change" || kind === "edit" ? kind : "proposal",
    name,
    text: lines.slice(start + 1, closed).join("\n"),
    next: closed + 1,
  };
}

/** A block as what it does to its field; none when it says it badly. */
function written(block: Block, field: ProposalField): Proposal | undefined {
  const { kind, text } = block;
  const base = { field: field.name, label: field.label };
  const lines = text.split("\n");
  const at = lines.findIndex((line) => line.trim() === BECOMES);
  if (at < 0) return kind === "edit" ? undefined : { ...base, kind, text };
  const from = lines.slice(0, at).join("\n");
  return from.trim()
    ? {
        ...base,
        // Whatever it was called, it names a passage: the rest stays.
        kind: kind === "proposal" ? kind : "edit",
        from,
        text: lines.slice(at + 1).join("\n"),
      }
    : undefined;
}

/**
 * An answer's prose and the text it writes for the open entry's fields. A
 * block for a field the entry lacks, or one still streaming, stays in the
 * prose as the model wrote it.
 */
export function splitProposals(
  content: string,
  fields: readonly ProposalField[],
): { prose: string; proposals: Proposal[] } {
  const lines = content.split("\n");
  const read = lines.reduce(
    (
      state: { prose: string[]; proposals: Proposal[]; next: number },
      line,
      index,
    ) => {
      if (index < state.next) return state;
      const block = blockAt(lines, index);
      const field = fields.find(({ name }) => name === block?.name);
      const proposal = block && field && written(block, field);
      if (!block || !proposal) {
        state.prose.push(line);
        return state;
      }
      state.proposals.push(proposal);
      return { ...state, next: block.next };
    },
    { prose: [], proposals: [], next: 0 },
  );
  return {
    prose:
      read.proposals.length > 0
        ? read.prose
            .join("\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim()
        : content,
    proposals: read.proposals,
  };
}
