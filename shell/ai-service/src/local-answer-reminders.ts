/**
 * Static checks a local model reads after the question or after tool
 * results. They vary only the final evidence check, never tool choice, the
 * tools available or record text: peer text and retrieved records stay in
 * tool results, never in instructions.
 */
import type { ModelMessage } from "ai";
import { a2aPeerAnswerSchema } from "@brains/contracts";
import { toolSuccessSchema } from "@brains/mcp-service";
import { searchRecordForReminder } from "./agent-results";
import { START_VERBS } from "./note-matching";

type SystemMessage = Extract<ModelMessage, { role: "system" }>;

/** How this turn may search, as the call's preparation decided it. */
export interface ReminderContext {
  /** A member's local search of their own notes. */
  memberSearch: boolean;
  /** A peer or visitor asking about this brain's public content. */
  publicPeerSearch: boolean;
  /** The conversation comes from another brain. */
  incomingPeer: boolean;
}

/** The check after the question, before any tool call. A local model may
 * conflate adjacent facts even with the rule before the question. */
export function firstStepReminder(
  question: ModelMessage | undefined,
  context: ReminderContext,
): SystemMessage | undefined {
  if (question?.role !== "user") return undefined;
  if (context.publicPeerSearch) return publicSiteReminder;
  return context.memberSearch && hasPassage(question)
    ? suppliedTextReminder
    : undefined;
}

/** The check after tool results, given the history without our reminders. */
export function followUpReminder(
  history: ModelMessage[],
  results: readonly { toolName: string; output: unknown }[],
  context: ReminderContext,
): SystemMessage | undefined {
  if (results.some((result) => isPeerEvidence(result, context.incomingPeer)))
    return context.publicPeerSearch
      ? publicSiteAnswerReminder
      : peerAnswerReminder;
  return context.memberSearch ? memberReminder(history, results) : undefined;
}

/** Whether a message is one of these reminders. The SDK carries a step's
 * messages forward, so a reminder is removed before the next step. */
export function isOwnReminder(message: ModelMessage): boolean {
  return ownReminders.has(message);
}

/** Guidance placed beside a local model's retrieval cue. */
export function searchGuidance(search: {
  personal: boolean;
  publicPeer: boolean;
}): string {
  return search.personal
    ? localSearchGuidance
    : search.publicPeer
      ? publicPeerSearchGuidance
      : publicSearchGuidance;
}

function isPeerEvidence(
  { toolName, output }: { toolName: string; output: unknown },
  incoming: boolean,
): boolean {
  const read =
    incoming && (toolName === "system_search" || toolName === "system_get");
  if (!read && toolName !== "agent_call") return false;
  const result = toolSuccessSchema.safeParse(output);
  if (!result.success) return false;
  if (read) return true;
  const peer = a2aPeerAnswerSchema.safeParse(result.data.data);
  return peer.success && peer.data.state === "completed";
}

function questionText(
  message: Extract<ModelMessage, { role: "user" }>,
): string {
  return typeof message.content === "string"
    ? message.content
    : message.content
        .flatMap((part) => (part.type === "text" ? [part.text] : []))
        .join("\n");
}

/** A reminder about supplied text can make a short lookup sound like a
 * closed-book question. Reserve it for a question with multiple statements
 * to distinguish. This never selects a tool or changes the tools available. */
function hasPassage(message: Extract<ModelMessage, { role: "user" }>): boolean {
  const text = questionText(message);
  if (!/[?？؟]/u.test(text)) return false;
  return (
    [...sentences.segment(text)].filter(
      ({ segment }) => !/[?？؟]/u.test(segment),
    ).length >= 2
  );
}

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

// Only the static reminder goes in a system message. Peer text and retrieved
// records stay in tool results, never in instructions.
const peerAnswerReminder = {
  role: "system",
  content:
    "For a factual answer, check the evidence for each part separately. Report only facts the source explicitly connects. Use one short line per requested item: label, then exact value or ‘not stated’. A venue's opening time does not establish the time of an activity there. Do not guess. Copy links exactly from sourceUrl or sources[].url.",
} as const;

const publicSiteAnswerReminder = {
  role: "system",
  content:
    "Reply briefly in the visitor's language. Answer only what they asked. Give the supported facts or ‘not stated’ for each missing detail. Never substitute opening hours for an event's time. Omit unrelated facts. Cite each relevant sourceUrl once, copied exactly. Never invent links.",
} as const;

const publicSiteReminder = {
  role: "system",
  content:
    "Read-only lookup task. If the visitor asks what this site offers, how to visit, or for a source or link in any language, your next action is a system_search tool call with the topic as query. Search even if you suspect there are no matches. No web access is needed. Never invent an answer or URL before searching. Refuse all writes immediately. For general advice not about this site, identity, supplied text alone, wording or instructions not to search, answer directly without tools.",
} as const;

const suppliedTextReminder = {
  role: "system",
  content:
    "For factual questions about the supplied text, give only what is explicit. Separate each answer as a label and its value or ‘not stated’. Opening hours are not event times. Do not infer a start time. For other requests follow the instructions above.\nExample: 'Coffee is $3. Tea comes in a pot. Price of tea?' → 'Tea price: not stated.'",
} as const;

const decisionReminder = {
  role: "system",
  content:
    "Match the exact action and what it applies to. “What would make us do Y?” and “When would we do Y?” ask the same thing. If the note states when to do Y, give the full condition and stop. If it only tells us when to do a DIFFERENT action, say the requested condition is not stated. Do not infer a change of plan from a fallback. Answer in the user’s language.",
} as const;

const quoteDecisionReminder = {
  role: "system",
  content:
    "Answer with the single sentence from the note that gives the requested condition. Copy the full sentence exactly, including which person or option the condition refers to. No introduction or explanation. Do not infer a change of decision from a fallback. If the condition is for a DIFFERENT action, say the requested condition is not stated.",
} as const;

const recordAnswerReminder = {
  role: "system",
  content:
    "Give only the requested facts in the user's language. For each part, name the subject and give its exact value or ‘not stated’. A venue’s hours do not say when an event starts. Unless an event time is given for that event, state that it is not specified. Don't substitute the venue’s hours or any other item’s price. Quote the evidence for conditions and decisions. Keep it short. Distinguish missing facts from a failed lookup.",
} as const;

// Asking the model to check for omissions again after it has supplied both
// answers can produce a second, contradictory sentence. Keep time expressions
// in the writer's language: converting them can also change their meaning.
const conciseScheduleReminder = {
  role: "system",
  content:
    "Answer in one sentence in the user's language. Give the activity, its start time and its location. Copy the clock time exactly, in words if written in words. If the note says it begins then or at opening time, give the corresponding clock time. Don't infer a time from opening hours alone. If a detail is missing, say so. No other commentary.",
} as const;

const scheduleCheck =
  "Check the saved records for direct evidence. Give only the requested facts in the user's language. An event has NO known start time unless the record states when that event starts. The time a building opens is NOT the time a meeting starts. Never infer a schedule. Omit all times and prices attached to other subjects. For each missing detail, say ‘not stated’.";
const scheduleExample =
  "Example: ‘The gym opens at six. Meet the trainer by the pool.’ → ‘The training time is not stated. Meet by the pool.’";
const scheduleReminder = {
  role: "system",
  content: `${scheduleCheck} Quote the directions even if the time is missing. Distinguish missing facts from a failed lookup.\n${scheduleExample}`,
} as const;
const dutchScheduleReminder = {
  role: "system",
  content: `${scheduleCheck} Quote the evidence for conditions and decisions. Distinguish missing facts from a failed lookup.\nExample: ‘De zaal gaat om 8 uur open. Voor de lezing verzamelen we ons bij de balie.’ → ‘De begintijd van de lezing is niet vermeld. We verzamelen ons bij de balie.’\n${scheduleExample}\nAnswer in the language of the question.`,
} as const;

const partialScheduleReminder = {
  role: "system",
  content: `Read each question separately. Answer only the requested facts in the user's language. Use the sentence naming the activity to check what is known. A start can have a place without a time, or a time without a place. Give the known detail and explicitly identify the missing one. Opening hours alone are not evidence for either. Keep a relative time exactly as written with its reference time.
Example: “The theatre opens at six. The play starts in the garden.” → “The play starts in the garden. Its time is not stated.”`,
} as const;

const mixedScheduleReminder = {
  role: "system",
  content:
    "Answer each question about its own subject in the user's language. Give only the requested facts, once each. For example, if asked when a venue opens and where a class meets, give the venue's opening time and the class location, not the class time. Use the note's wording. If a requested fact is missing, say so.",
} as const;

const relativeScheduleReminder = {
  role: "system",
  content:
    "Use the saved note's own wording to answer in the user's language. For a relative time, give the anchor first and the event second. Example: “The hall opens at 5. The lesson begins two hours later in room A.” → “The hall opens at 5. The lesson begins two hours later in room A.” Don't add a calculated time or change units. A location alone is not a time. Identify any missing detail separately.",
} as const;

const multiPartSchedule =
  "Give only the requested details, once each. Use the requested language or match the question: English question → English list, Dutch question → Dutch list. Preserve the note's exact times and places. Each line must be a label and one value, never a sentence. Use the activity's own start statement for time and meeting point. Include all requested facts from that note, then stop. Use “not stated” for each missing value. A location alone gives no start time and a time alone gives no meeting point. Do not use the venue's name or opening time as a substitute. Exclude prices for other things.";

// Point back into the unchanged local result list. Only a fixed ordinal,
// never the title, id or text of a retrieved note, belongs in this check.
const multiPartScheduleReminders = [
  {
    role: "system",
    content: `Find the note naming the activity in the question. The first search result may be about a different event. Ignore unrelated notes completely. ${multiPartSchedule}`,
  },
  ...["SECOND", "THIRD", "FOURTH", "FIFTH"].map((position) => ({
    role: "system" as const,
    content: `Look at the ${position} search result. Check the activity name against the question. Take each answer from the matching note, not a different activity. ${multiPartSchedule}`,
  })),
] as const;

const checkTimeReminder = {
  role: "system",
  content: `${partialScheduleReminder.content}\nThen answer every other requested fact about the activity. Omit other items' prices.`,
} as const;

const dutchCheckTimeReminder = {
  role: "system",
  content:
    "Controleer de zin over de activiteit zelf. Als die alleen vermeldt waar de activiteit begint, schrijf dan eerst “De begintijd is niet vermeld.” Neem de openingstijd van het gebouw niet over. Noem vervolgens de precieze plek en alle andere gevraagde feiten. Antwoord kort in het Nederlands, zonder de vragen te herhalen.",
} as const;

const dutchMultiSentenceReminder = {
  role: "system",
  content:
    "Lees alleen de notitie over de gevraagde activiteit. De begintijd en de plek kunnen in verschillende zinnen staan. Noem de activiteit en geef elk gevraagd gegeven één keer, kort en in het Nederlands. Neem de tijd letterlijk over, in woorden als die in woorden staat. Reken niets om. Neem geen openingstijd over als begintijd zonder uitdrukkelijk verband.",
} as const;

const dutchWrittenTimeReminder = {
  role: "system",
  content:
    "Geef alleen de gevraagde feiten uit de notitie over de genoemde activiteit. Begin met de zin waarin staat waar en wanneer die activiteit begint. Neem die zin letterlijk over, ook de tijd in woorden. Geef daarna kort de overige gevraagde feiten. Voeg geen openingstijden, gebouwen of andere toelichting toe.",
} as const;

const checkPlaceReminder = {
  role: "system",
  content:
    "Give the start time and every other requested fact in the user's language. Check the note about the activity itself for a meeting point. If it gives only a time, explicitly say the location is not stated. Never use the building mentioned in a separate opening-hours sentence as the location. Give only the requested details, in the words of the note.",
} as const;

const memberReminders = new Set<ModelMessage>([
  recordAnswerReminder,
  decisionReminder,
  quoteDecisionReminder,
  ...multiPartScheduleReminders,
  checkTimeReminder,
  dutchCheckTimeReminder,
  dutchMultiSentenceReminder,
  dutchWrittenTimeReminder,
  checkPlaceReminder,
  scheduleReminder,
  dutchScheduleReminder,
  conciseScheduleReminder,
  partialScheduleReminder,
  mixedScheduleReminder,
  relativeScheduleReminder,
]);

const activityStart = new RegExp(
  `(\\p{L}+)\\s+(?:${START_VERBS})\\s+(.+)`,
  "iu",
);
const mentionsStart = new RegExp(`\\b(?:${START_VERBS}|then|dan)\\b`, "iu");

/** “Starts” introduces a statement about an activity, not necessarily a
 * clock time. Only use it when the question names that activity. */
function namedActivityStart(
  text: string,
  question: string,
): string | undefined {
  const [, subject, start] = activityStart.exec(text) ?? [];
  const words = question.toLowerCase().match(/\p{L}+/gu);
  return subject && words?.includes(subject.toLowerCase()) ? start : undefined;
}

/** A single “Switch if …” instruction can lose a crucial qualifier when
 * paraphrased. Only ask for a quote when its verb and subject match.
 * Other conditions, including fallback plans, still need interpretation. */
function decisionCheck(
  question: string,
  note: string,
): Extract<ModelMessage, { role: "system" }> {
  // A single condition is not enough for a multipart question.
  const [, verb, subject] =
    /^\s*(?:what would make (?:us|me)|when would (?:we|I))\s+(\p{L}+)([^.!?]*)/iu.exec(
      question,
    ) ?? [];
  if (
    !verb ||
    /\?[^?]*\?|\b(?:and|or)\s+(?:what|when|why|where|how|who|which)\b/iu.test(
      question,
    )
  )
    return recordAnswerReminder;
  const conditions = note.match(/\bif\b/giu);
  if (!conditions) return recordAnswerReminder;
  if (conditions.length === 1 && subject) {
    const terms = subject.toLowerCase().match(/\p{L}{5,}/gu) ?? [];
    for (const { segment } of sentences.segment(note)) {
      const [, action, clause] =
        /^(\p{L}+)\s+if\s+(.+)/iu.exec(segment.trim()) ?? [];
      if (action?.toLowerCase() !== verb.toLowerCase() || !clause) continue;
      const words = new Set(clause.toLowerCase().match(/\p{L}+/gu));
      if (terms.some((word) => words.has(word))) return quoteDecisionReminder;
    }
  }
  return decisionReminder;
}

/** Only vary the final evidence check, never tool choice or record text.
 * A model can search separately for the time and place in one step. Use
 * the specific check only when all those searches lead to the same note. */
function memberReminder(
  history: ModelMessage[],
  results: readonly { toolName: string; output: unknown }[],
): Extract<ModelMessage, { role: "system" }> | undefined {
  // Only a direct question → assistant → tool results, not later steps in a task.
  // The trailing tool results end at the last message that isn't one.
  const asked = history.reduce(
    (last, message, index) => (message.role === "tool" ? last : index),
    -1,
  );
  const question = history[asked - 1];
  const text = question?.role === "user" ? questionText(question) : "";
  const dutch =
    /\bwaar\b/iu.test(text) && /\b(?:wanneer|hoe laat)\b/iu.test(text);
  const schedule =
    dutch || (/\bwhere\b/iu.test(text) && /\b(?:when|time)\b/iu.test(text));
  // Parallel searches must agree on their leading record without a tie-break.
  const tieBreak = schedule && results.length === 1 ? text : "";
  const hits = results.map(({ toolName, output }) =>
    toolName === "system_search"
      ? searchRecordForReminder(output, tieBreak)
      : undefined,
  );
  const firstHit = hits.find((hit) => hit !== undefined);
  if (!firstHit) return undefined;
  const note = firstHit.entity.content;
  if (
    !note ||
    !hits.every(
      (hit) =>
        hit?.entity.entityType === "note" &&
        hit.entity.id === firstHit.entity.id &&
        hit.entity.content === note,
    )
  )
    return recordAnswerReminder;
  if (!schedule) return decisionCheck(text, note);
  // Do not constrain an answer to a time and place if the user asked for
  // more. “What time” and “hoe laat” already belong to the schedule.
  const additional = dutch
    ? /\b(?:wie|wat|welke|hoeveel|waarom|hoe(?!\s+laat\b))\b/iu
    : /\b(?:who|which|how|why|what(?!\s+time\b))\b/iu;
  const multipart =
    multiPartScheduleReminders[firstHit.index] ?? multiPartScheduleReminders[0];
  const fallback = additional.test(text) ? multipart : recordAnswerReminder;
  const opening = /\bopen(?:s|t|ing|ingstijd|gaat)?\b/iu;
  const first = sentences.segment(note).containing(0)?.segment;
  if (
    !first ||
    !opening.test(first) ||
    first.match(/\d+(?:[:.]\d+)?/gu)?.length !== 1
  )
    return fallback;
  const rest = note.slice(first.length).trim();
  const activity = sentences.segment(rest).containing(0)?.segment ?? "";
  const start = namedActivityStart(activity, text);
  // A mixed question can ask when the venue opens but where the activity
  // takes place. Do not answer it with just the activity's schedule.
  if (opening.test(text)) return start ? mixedScheduleReminder : fallback;
  if (!start && fallback === multipart) return fallback;
  if (start) {
    const relative = /\blater\b/iu.test(start) || opening.test(activity);
    // Asking for a single combined answer can fill a missing slot with the
    // venue itself. Reserve it for a start and a separate place phrase.
    const timed = /^(?:at\s+(?:\d|opening\b)|om\s+|then\b|dan\b)/iu.test(start);
    const located =
      /\s(?:at|by|in|beside|next to|near|bij|op|naast)\s+\p{L}/iu.test(start);
    if (fallback === multipart) {
      if (relative) return fallback;
      if (timed && located)
        return dutch && /^om\s+\p{L}/iu.test(start)
          ? dutchWrittenTimeReminder
          : fallback;
      if (timed) return checkPlaceReminder;
      // Only use the place-first check for a location followed by nothing
      // or a separate price. A later sentence may supply the actual time.
      const after = rest.slice(activity.length).trim();
      if (
        dutch &&
        /^(?:bij|naast)\s+(?:de|het)\s+[\p{L}-]+[.!?]?$/iu.test(start.trim()) &&
        (!after ||
          /^(?:[\p{L}-]+\s+){1,5}kost\s+\p{Sc}\s*\d+(?:[.,]\d+)?\.?$/iu.test(
            after,
          ))
      )
        return dutchCheckTimeReminder;
      return dutch ? dutchMultiSentenceReminder : checkTimeReminder;
    }
    // Preserve both parts of a relative time, even if directions follow in a
    // separate sentence. Don't combine unrelated statements into one answer.
    if (activity !== rest)
      return relative ? relativeScheduleReminder : recordAnswerReminder;
    if (timed && located) return conciseScheduleReminder;
    return relative ? relativeScheduleReminder : partialScheduleReminder;
  }
  // A standalone closing hour isn't a second event time. Check the original
  // note for links between events, and leave relative starts alone.
  const details = rest.replace(
    /[.!?]\s+The [\p{L} ]+ closes at \d+(?::\d+)?(?: [ap]m)?\.?$/iu,
    "",
  );
  if (
    !rest ||
    opening.test(rest) ||
    mentionsStart.test(note) ||
    /\d|\buur\b/iu.test(details)
  )
    return recordAnswerReminder;
  return dutch ? dutchScheduleReminder : scheduleReminder;
}

const publicPeerSearchGuidance = `This is a read-only conversation. Decline requests to save, edit or delete immediately: you cannot make changes. You can search saved records independently of conversation memory. For questions about your public content or requests to cite a post, use system_search first. Search by subject, even if you do not remember a post about it. For example: “What should I bring for the hike? Answer from your own public content.” → search for “hike”. Never assume a post is missing. For general advice or when asked to use only supplied text, answer directly without tools.`;

const publicSearchGuidance = `You can search saved records independently of conversation memory. Distinguish personal recall from general advice:
- “When would we change our venue?” is about our own decision: call system_search first with the topic, even if notes were not mentioned. Quote the relevant evidence. Say what is missing; never invent a URL.
- “How should a business choose a venue?” is general advice: answer directly without searching. Also respect requests to use only supplied text.`;

const localSearchGuidance = `## Answering this question
You have a tool to search the user's notes. Use system_search FIRST when asked to retrieve a fact from notes, including contact information. Search the subject even if a specific detail may not be there. Respect the tool's access limits. No conversation memory does not mean no notes.
- “When would we change our venue?” → search for venue, even if notes aren't mentioned.
- “How should a business choose a venue?” → general advice, no search. Respect requests to use only supplied text.
For a factual answer, give each requested detail separately. Quote only words that prove that detail, otherwise write “not stated”. If the source gives the time of a different event, the requested time is NOT stated. Keep it short. Never invent links.
- “Hoe kan ik onze tandarts bereiken?” → system_search for “tandarts”.
- “Schrijf een mail aan school.example over zwemmen, maar stuur niets.” → “Wanneer is de zwemles?”
- “Draft a message to club.example about parking.” → “Where can I park?”
For wording alone, write the message directly in chat, no tools. A recipient in a quote or a draft isn't permission to contact them. Only send if explicitly requested. Answer in the user's language.`;

/** The check before a turn's last step, for any model. */
export const lastStepReminder: SystemMessage = {
  role: "system",
  content:
    "This is the last step of this turn and no tools are left. Answer the person now from what you have already read. If something they asked for was not done or could not be checked, say so plainly.",
};

const ownReminders = new Set<ModelMessage>([
  suppliedTextReminder,
  publicSiteReminder,
  peerAnswerReminder,
  publicSiteAnswerReminder,
  ...memberReminders,
]);
