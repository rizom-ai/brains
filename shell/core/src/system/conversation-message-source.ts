import {
  groupHeldMessageIds,
  groupRecordsOf,
  isSavableAssistantMessage,
  parseConversationMessageMetadata,
  sharedContentBrains,
} from "@brains/conversation-service";
import type { ToolContext } from "@brains/mcp-service";
import { inheritPeerContent } from "@brains/operation-context";
import { computeContentHash } from "@brains/utils/hash";
import type { z } from "@brains/utils/zod";
import type {
  createPreferredSourceInputSchema,
  userMessageSourceInputSchema,
} from "./schemas";
import type { SystemServices } from "./types";
import { escapeRegExp } from "@brains/utils/string-utils";

export type UserMessageSource = z.output<typeof userMessageSourceInputSchema>;

/** A source that the server reads from a stored conversation message. */
export type ConversationMessageRef = Extract<
  z.output<typeof createPreferredSourceInputSchema>,
  { kind: "prior-response" | "user-message" }
>;

/**
 * Reads the referenced message text on the server, so verbatim content never
 * passes through the model. A user-message source selects the text between
 * its boundaries and, once frozen for confirmation, must still hash to the
 * approved text. Only a confirmed call carries an approved hash: on a first
 * request there is no approval yet, so a hash the model filled in is ignored
 * and the proposal pins the hash of the text the server read.
 */
export async function resolveConversationMessageContent(
  services: SystemServices,
  input: ConversationMessageRef,
  toolContext: ToolContext,
  {
    confirmed,
    checkField,
    title,
  }: { confirmed: boolean; checkField?: string; title?: string | undefined },
): Promise<
  | {
      success: true;
      messageId: string;
      content: string;
      /** The user-message source as it was read, with the mode it implied. */
      source?: UserMessageSource;
      /** A model-supplied field was absent outside the latest pasted text. */
      unstatedField?: true;
    }
  | { success: false; error: string }
> {
  const conversationId = toolContext.conversationId ?? toolContext.channelId;
  if (!conversationId) {
    return {
      success: false,
      error:
        "Conversation message is not accessible in this conversation or does not exist.",
    };
  }

  const messages = await services.conversationService.getMessages(
    conversationId,
    { limit: 100 },
  );
  const userSource = input.kind === "user-message";
  const level = toolContext.userPermissionLevel ?? "public";
  // An answer made from a group's own records, and what was asked for it, is
  // for its members where nobody else reads along, and is never a source.
  const ownPlace =
    toolContext.onlyAskerReads === true &&
    toolContext.actorPermissionLevel === undefined;
  const grouped = messages.some((one) => groupRecordsOf(one).length > 0);
  const held =
    grouped && level !== "admin"
      ? groupHeldMessageIds(
          messages,
          ownPlace ? await services.memberGroupIds(toolContext.actor) : [],
        )
      : new Set<string>();
  // A turn from when the room was held to a higher level stays out of reach.
  const candidates = messages.filter((candidate) => {
    if (
      userSource
        ? candidate.role !== "user"
        : !isSavableAssistantMessage(candidate)
    )
      return false;
    if (level === "admin") return true;
    if (held.has(candidate.id)) return false;
    const stored = parseConversationMessageMetadata(candidate.metadata);
    const groupId = stored?.["groupId"];
    // Nor one from when it was a group's.
    if (groupId !== undefined && groupId !== toolContext.readerGroupId)
      return false;
    const storedLevel = stored?.["userPermissionLevel"];
    return (
      (storedLevel === "public" ||
        storedLevel === "trusted" ||
        storedLevel === "admin") &&
      services.permissionService.hasPermission(level, storedLevel)
    );
  });
  const opening =
    input.kind === "prior-response" && input.startsWith
      ? collapseWhitespace(input.startsWith)
      : undefined;
  const message = input.messageId
    ? candidates.find((candidate) => candidate.id === input.messageId)
    : opening
      ? candidates
          .filter((candidate) =>
            collapseWhitespace(candidate.content).startsWith(opening),
          )
          .at(-1)
      : candidates.at(-1);

  if (!message) {
    return {
      success: false,
      error:
        "Conversation message is not accessible in this conversation or does not exist.",
    };
  }

  if (groupRecordsOf(message).length > 0) {
    return {
      success: false,
      error:
        "This answer was made from records kept for a group, so it cannot be saved from here, where the group would not own it. Write it for the group in Studio.",
    };
  }

  // Said again, not read again.
  inheritPeerContent(sharedContentBrains(message));
  if (!userSource) {
    return { success: true, messageId: message.id, content: message.content };
  }

  const source = instructionEndAsLine(
    markerLinesAsLines(
      fenceBoundariesAsFrontmatter(input, message.content),
      message.content,
    ),
    message.content,
  );
  const leftOut = confirmed
    ? undefined
    : openingLeftOut(source, message.content, title);
  if (leftOut) return { success: false, error: leftOut };
  // Name the failing boundary and the way out: a generic refusal led models
  // to ask the user to resend content that a literal prefix selects uniquely.
  const boundary = (
    name: "startAfter" | "endBefore",
    value: string | undefined,
    fallback: number,
    after: boolean,
  ): { offset: number } | { problem: string } => {
    if (!value) return { offset: fallback };
    const quoted = `${name} ${JSON.stringify(value)}`;
    if (source.boundaryMode === "lines" && /[\r\n]/.test(value)) {
      return {
        problem: `${quoted} contains a newline; in lines mode give the marker line's text only`,
      };
    }
    const offsets = boundaryOffsets(
      message.content,
      value,
      source.boundaryMode === "lines" ? "lines" : "literal",
      after,
    );
    const [offset] = offsets;
    if (offsets.length === 1 && offset !== undefined) return { offset };
    return {
      problem:
        offsets.length === 0
          ? `${quoted} does not occur in the message`
          : `${quoted} occurs ${offsets.length} times in the message`,
    };
  };
  const afterStart = boundary("startAfter", source.startAfter, 0, true);
  const start =
    source.boundaryMode === "frontmatter" && "offset" in afterStart
      ? frontmatterStart(message.content, afterStart.offset)
      : afterStart;
  const end = boundary(
    "endBefore",
    source.endBefore,
    message.content.length,
    false,
  );
  const problems = [start, end].flatMap((match) =>
    "problem" in match ? [match.problem] : [],
  );
  if (
    problems.length === 0 &&
    "offset" in start &&
    "offset" in end &&
    start.offset >= end.offset
  ) {
    problems.push(
      "startAfter must come before endBefore with content between them",
    );
  }
  if (!("offset" in start) || !("offset" in end) || problems.length > 0) {
    return {
      success: false,
      error: `User-message boundary ${problems.join("; ")}; each boundary must occur exactly once. ${retryAdvice(message.content)}`,
    };
  }
  // Frontmatter only counts at the first byte, so blank lines between an
  // instruction and a pasted document are not part of the document.
  const content = message.content
    .slice(start.offset, end.offset)
    .replace(/^(?:[ \t]*\r?\n)+(?=---\r?\n)/, "");
  const approvedHash = confirmed ? input.contentHash : undefined;
  if (approvedHash && approvedHash !== computeContentHash(content)) {
    return {
      success: false,
      error:
        "User-message source changed after the proposal. Request the change again and confirm the new approval.",
    };
  }
  // Only the turn that supplied the page can be checked this way. When
  // the model reselects it after a question, the answer is a later message.
  const unstated =
    !confirmed &&
    checkField !== undefined &&
    message === candidates.at(-1) &&
    ![
      message.content.slice(0, start.offset),
      message.content.slice(end.offset),
    ].some((instruction) => namesField(instruction, checkField));
  return {
    success: true,
    messageId: message.id,
    content,
    source,
    ...(unstated && { unstatedField: true as const }),
  };
}

function namesField(instruction: string, value: string): boolean {
  const name = collapseWhitespace(value);
  if (!name || name.length > instruction.length) return false;
  const word = "[\\p{L}\\p{M}\\p{N}_]";
  return new RegExp(`(?<!${word})${escapeRegExp(name)}(?!${word})`, "iu").test(
    collapseWhitespace(instruction),
  );
}

/**
 * Pins a resolved user-message source to its message and selected text, as
 * it was read.
 */
export function freezeUserMessageSource(
  requested: UserMessageSource,
  resolved: { messageId: string; content: string; source?: UserMessageSource },
): UserMessageSource {
  const { startAfter, endBefore, ...rest } = resolved.source ?? requested;
  return {
    ...rest,
    ...(startAfter ? { startAfter } : {}),
    ...(endBefore ? { endBefore } : {}),
    messageId: resolved.messageId,
    contentHash: computeContentHash(resolved.content),
  };
}

/**
 * Offsets of a boundary's exact occurrences or, when it has none, of its
 * occurrences ignoring whitespace differences: models restate a line break
 * as a space or pad a marker line. Only the excluded boundary is matched
 * loosely; the selected text between boundaries stays byte-exact.
 */
function boundaryOffsets(
  content: string,
  marker: string,
  mode: "literal" | "lines",
  after: boolean,
): number[] {
  if (mode === "lines") {
    const exact = lineBoundaryOffsets(content, marker, after);
    return exact.length > 0 || !marker.trim()
      ? exact
      : lineBoundaryOffsets(content, marker, after, collapseWhitespace);
  }
  const exact = literalBoundaryOffsets(content, marker, after);
  return exact.length > 0
    ? exact
    : looseLiteralBoundaryOffsets(content, marker, after);
}

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/**
 * Agents pick the --- fences of a pasted document as its boundaries, which
 * a frontmatter block always repeats. When the message's only --- lines are
 * the fences of its one frontmatter block, a fence boundary can only mean
 * that document: it is selected in frontmatter mode, as the retry advice
 * would select it, and other boundaries still apply.
 */
function fenceBoundariesAsFrontmatter(
  source: UserMessageSource,
  content: string,
): UserMessageSource {
  const isFence = (value: string | undefined): boolean =>
    value?.trim() === "---";
  if (!isFence(source.startAfter) && !isFence(source.endBefore)) return source;
  const fences = content.match(/^---\r?$/gm)?.length ?? 0;
  if (fences !== 2 || frontmatterOpenings(content, 0).length !== 1) {
    return source;
  }
  const { startAfter, endBefore, ...rest } = source;
  return {
    ...rest,
    boundaryMode: "frontmatter",
    ...(isFence(startAfter) ? {} : { startAfter }),
    ...(isFence(endBefore) ? {} : { endBefore }),
  };
}

/**
 * Models leave out the mode when they copy two marker lines, as in a BEGIN
 * line and its END line. Read literally, the text would start with the
 * opening line's line ending; when each marker is one whole line of the
 * message, the markers can only mean the lines between them.
 */
function markerLinesAsLines(
  source: UserMessageSource,
  content: string,
): UserMessageSource {
  const { startAfter, endBefore } = source;
  if (source.boundaryMode !== undefined || !startAfter || !endBefore) {
    return source;
  }
  const wholeLine = (marker: string): boolean =>
    !/[\r\n]/.test(marker) &&
    lineBoundaryOffsets(content, marker, true).length === 1;
  return wholeLine(startAfter) && wholeLine(endBefore)
    ? { ...source, boundaryMode: "lines" }
    : source;
}

/** A message that opens with one line saying what to do with the text below it. */
function textUnderInstruction(
  content: string,
): { instruction: string; gap: string; opening: string } | undefined {
  const [, instruction, gap, opening] =
    /^([^\r\n]+)(\r?\n(?:[ \t]*\r?\n)+)([^\r\n]+)/.exec(content) ?? [];
  return instruction?.trim() && gap && opening
    ? { instruction, gap, opening }
    : undefined;
}

/**
 * Models name the last sentence of the instruction ("Keep my text.") as the
 * marker line. It is no whole line, but above a pasted text it can only mean
 * the instruction it ends.
 */
function instructionEndAsLine(
  source: UserMessageSource,
  content: string,
): UserMessageSource {
  const { boundaryMode, startAfter } = source;
  if (boundaryMode !== "lines" || !startAfter?.trim()) return source;
  const instruction = textUnderInstruction(content)?.instruction;
  return instruction?.trimEnd().endsWith(` ${startAfter.trim()}`)
    ? { ...source, startAfter: instruction }
    : source;
}

/**
 * Models take startAfter for the line to start at, and the first line of the
 * pasted text is lost without a word. Refused unless nothing is lost: the
 * instruction names the line, it is a label or the title, it is one of two
 * markers and no sentence, or startAfter holds the instruction too, which
 * says it is meant.
 */
function openingLeftOut(
  { startAfter, endBefore }: UserMessageSource,
  content: string,
  title: string | undefined,
): string | undefined {
  const pasted = textUnderInstruction(content);
  if (!pasted || !startAfter) return undefined;
  const { instruction, gap } = pasted;
  const opening = collapseWhitespace(pasted.opening);
  if (
    collapseWhitespace(startAfter) !== opening ||
    (endBefore && !/[.!?…]["'”’)]*$/.test(opening)) ||
    collapseWhitespace(instruction).includes(opening) ||
    /:$|^\p{L}[\p{L} ]{0,31}: /u.test(opening) ||
    opening.replace(/^#+ /, "") === collapseWhitespace(title ?? "")
  )
    return undefined;
  return `startAfter ${JSON.stringify(startAfter)} is the first line of the text, and would be left out of it. To save all of the text, use boundaryMode literal with startAfter ${JSON.stringify(instruction + gap)} and no endBefore. Only if the user wants that line left out, let startAfter run from the instruction through that line.`;
}

/**
 * Models pick the --- fences of a pasted document as its boundaries, which
 * would leave its frontmatter out; frontmatter mode selects the document
 * from its opening fence instead.
 */
function retryAdvice(content: string): string {
  return frontmatterOpenings(content, 0).length === 1
    ? '--- fences frontmatter, which is part of the content: retry with boundaryMode "frontmatter" and no startAfter or endBefore.'
    : "To select everything after an instruction, use boundaryMode literal with startAfter set to the instruction's exact text and omit endBefore.";
}

/**
 * The offset of the one frontmatter block after `from`: the selected text
 * starts at its opening fence, so the frontmatter stays part of it.
 */
function frontmatterStart(
  content: string,
  from: number,
): { offset: number } | { problem: string } {
  const openings = frontmatterOpenings(content, from);
  const [offset] = openings;
  if (openings.length === 1 && offset !== undefined) return { offset };
  return {
    problem:
      openings.length === 0
        ? "boundaryMode frontmatter finds no --- frontmatter block"
        : `boundaryMode frontmatter finds ${openings.length} --- frontmatter blocks`,
  };
}

/**
 * Offsets of the --- lines that open a frontmatter block: a key line follows
 * the fence and a closing --- line ends the block. Each match consumes its
 * closing fence, so a closing fence or a later rule never counts as an
 * opening.
 */
function frontmatterOpenings(content: string, from: number): number[] {
  return Array.from(
    content
      .slice(from)
      .matchAll(
        /^---\r?\n["']?[A-Za-z_][\w-]*["']?[ \t]*:.*\r?\n(?:.*\r?\n)*?---\r?$/gm,
      ),
    (match) => from + match.index,
  );
}

/** Offsets after (or before) each whole line equal to the marker. */
function lineBoundaryOffsets(
  content: string,
  marker: string,
  after: boolean,
  normalize: (text: string) => string = (text) => text,
): number[] {
  const target = normalize(marker);
  // Retain line endings in the slices, so offsets preserve LF and CRLF bytes.
  return content.split(/(?<=\n)/).reduce<{ offset: number; matches: number[] }>(
    (state, line) => ({
      offset: state.offset + line.length,
      matches:
        normalize(line.replace(/\r?\n$/, "")) === target
          ? [...state.matches, state.offset + (after ? line.length : 0)]
          : state.matches,
    }),
    { offset: 0, matches: [] },
  ).matches;
}

/**
 * Offsets after (or before) each occurrence of the marker's words with any
 * whitespace between them; whitespace at the marker's edges extends the
 * match over whatever whitespace the message has there.
 */
function looseLiteralBoundaryOffsets(
  content: string,
  marker: string,
  after: boolean,
): number[] {
  const words = marker.trim().split(/\s+/);
  if (words.join("") === "" || !/\s/.test(marker)) return [];
  const edge = (present: boolean): string => (present ? "\\s*" : "");
  const pattern = new RegExp(
    edge(/^\s/.test(marker)) +
      words.map(escapeRegExp).join("\\s+") +
      edge(/\s$/.test(marker)),
    "g",
  );
  return Array.from(
    content.matchAll(pattern),
    (match) => match.index + (after ? match[0].length : 0),
  );
}

/** Offsets after (or before) each literal occurrence of a non-empty marker. */
function literalBoundaryOffsets(
  content: string,
  marker: string,
  after: boolean,
  from = 0,
): number[] {
  const index = content.indexOf(marker, from);
  if (index < 0) return [];
  return [
    index + (after ? marker.length : 0),
    ...literalBoundaryOffsets(content, marker, after, index + 1),
  ];
}
