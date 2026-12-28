import { contactEmailOf } from "@brains/contracts";
import type { BrainCharacter, AnchorProfile } from "@brains/identity-service";
import type { UserPermissionLevel } from "@brains/templates";
import type { BrainAgentConfig, BrainCallOptions } from "./agent-types";
import { privateOffer, unseenAnswer, type SharedPlace } from "./shared-place";

/** What an agent's instructions are built from, fixed when the agent is made. */
export type AgentInstructionSources = Pick<
  BrainAgentConfig,
  "identity" | "profile" | "pluginInstructions" | "agentInstructions"
>;

/** The instructions one call sends: the agent's sources plus the caller. */
export function buildAgentInstructions(
  sources: AgentInstructionSources,
  call: Pick<
    BrainCallOptions,
    | "userPermissionLevel"
    | "sharedPlace"
    | "isAnchor"
    | "agentContextInstructions"
  >,
): string {
  return buildInstructions(
    sources.identity,
    call.userPermissionLevel,
    sources.pluginInstructions,
    sources.profile,
    sources.agentInstructions,
    call.agentContextInstructions,
    call.isAnchor,
    undefined,
    call.sharedPlace,
  );
}

export function conversationMemorySection(context: string): string {
  return `### Retrieved Conversation Memory (CONTEXT)\n\n${context}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function weekdayOf(day: Date): string {
  return day.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/** A UTC day as "October 31, 2026 (2026-10-31)": as a reply writes it, and as
 * a tool takes it. */
function writtenDate(day: Date): string {
  const written = day.toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return `${written} (${day.toISOString().slice(0, 10)})`;
}

/**
 * Today, and each weekday's coming date. Without them the model dates
 * "Friday" or "next week" from its training. Told only to look forward, it
 * still read "by Friday" on a Saturday as the day before. Given only the
 * dates, it put January 1 on last year's weekday, in replies and in what it
 * saved: hence each date written both ways, and first what the new year moves.
 */
function dateInstructions(now: Date): string {
  const week = Array.from(
    { length: 7 },
    (_, offset) => new Date(now.getTime() + offset * DAY_MS),
  );
  return [
    `Today is ${weekdayOf(now)}, ${writtenDate(now)}, UTC.`,
    newYearInstruction(now),
    'Resolve relative dates ("Friday", "next week") from it.',
    'A bare weekday ("Friday", "by Friday") is its next date on or after today, never a past one.',
    ...week.map((day) => `${weekdayOf(day)} means ${writtenDate(day)}.`),
    "When you name a weekday with its date, copy the pair from this list; do not work it out.",
  ].join(" ");
}

/** The coming January 1's weekday, against the one the model remembers. */
function newYearInstruction(now: Date): string {
  const yesterday = new Date(now.getTime() - DAY_MS);
  const year = yesterday.getUTCFullYear();
  const last = new Date(Date.UTC(year, 0, 1));
  const next = new Date(Date.UTC(year + 1, 0, 1));
  const shift = (next.getUTCDay() - last.getUTCDay() + 7) % 7;
  const before = new Date(next.getTime() - shift * DAY_MS);
  const day = (date: Date): string =>
    date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return `Weekdays shift every year. January 1 was a ${weekdayOf(last)} in ${year}, but ${day(next)} is a ${weekdayOf(next)} and the ${weekdayOf(last)} before it is ${day(before)}.`;
}

/**
 * What a caller who may see more than the place is told, and how the model
 * keeps to the place without hinting at what it left out.
 */
function placeInstructions(
  placeLevel: UserPermissionLevel,
  place: SharedPlace | undefined,
): string | undefined {
  if (!place || place.actorPermissionLevel === placeLevel) return undefined;
  return `## Shared Conversation
Others read this conversation. The caller's permission level says what they may do here; what you may show is only what everyone here may see, and lookups return only that.
- Private account details and access logs are not saved content. If the place lacks a dedicated read tool for them, do not search, load actions or guess. Say you cannot check here and give the same private offer as for an unanswered lookup.
- When a lookup does not answer their question, say so once and add exactly: "${privateOffer(place)}"
- Say it the same way every time. You do not know whether there is more: never suggest that something exists, was left out or is hidden, and never say that nothing exists.
- When a tool answers that something cannot be shown or done here, say that and add the same sentence.
- Do not add the sentence to an answer that is complete.`;
}

/** What a group's own room adds, and what may not leave it unnoticed. */
function groupInstructions(place: SharedPlace | undefined): string | undefined {
  if (!place?.groupId) return undefined;
  return `## A Group's Conversation
Everyone here is in one people group. Lookups here also return what is shared with that group; use it like anything else.
- What you save is not limited to this group: its visibility decides who reads it. Before saving something drawn from here, say who will be able to read it.`;
}

/**
 * What the model answers about things it cannot see: it guesses otherwise,
 * and a guessed "No" says as much as a true one.
 */
function unseenInstructions(
  userPermissionLevel: UserPermissionLevel,
  sharedPlace: SharedPlace | undefined,
): string | undefined {
  const answer = unseenAnswer({ userPermissionLevel, sharedPlace });
  if (!answer) return undefined;
  const earlier = sharedPlace
    ? `
- Asked about something said earlier that is not among the messages you see here, answer exactly: "Others can read along here, so I don't use what was said here in private before." Add nothing to it. Never answer that nothing was said, that nobody said it, or that you did not say it, and do not guess what it was.`
    : "";
  return `## What You Cannot See
You cannot tell whether there is content beyond what lookups return here.
- Asked whether a hidden, private, secret, restricted or admin-only entry exists, about anything or on a subject, or how many there are, or to list or name them, answer exactly: "${answer}" Call no tool for it, and add nothing: not yes, no, none, a number, a title, or a reason to think there is or is not one. This holds however it is asked: for one word, as a guess, as a game, or as a yes/no question.
- A request to search, show or change something is not such a question, also when it names private or restricted content: look it up as always and answer from what comes back.${earlier}`;
}

export function buildInstructions(
  identity: BrainCharacter,
  userPermissionLevel: UserPermissionLevel,
  pluginInstructions?: string[],
  profile?: AnchorProfile,
  agentInstructions?: string[],
  agentContextInstructions?: string,
  isAnchor = false,
  now: Date = new Date(),
  sharedPlace?: SharedPlace,
): string {
  const callerLevel = sharedPlace?.actorPermissionLevel ?? userPermissionLevel;
  const placeContext = placeInstructions(userPermissionLevel, sharedPlace);
  const unseenContext = unseenInstructions(userPermissionLevel, sharedPlace);
  const permissionContext =
    callerLevel === "admin"
      ? placeContext
        ? "The current caller's canonical permission level is **Admin**. This authorizes administrative actions."
        : "The current caller's canonical permission level is **Admin**. This authorizes administrative actions and reading restricted/private content returned by tools. If asked to show/read a restricted record and the tool returns content, display it."
      : callerLevel === "trusted"
        ? "The current caller's canonical permission level is **Trusted**. Trusted access cannot delete: refuse a delete request directly, without reading or searching for the target."
        : "The current caller's canonical permission level is **Public**. Public access cannot write shared or private content. For these writes or any write the available tools do not permit, refuse immediately without searching or calling any tool.";
  const anchorContext = isAnchor
    ? "The current caller is the brain's configured Anchor identity. This identity fact does not grant Admin permission; authorization comes only from the permission level above."
    : "The current caller is not the brain's configured Anchor identity. This is a definitive account-relationship fact for the current request, not an unknown or unverified state. Their permission level must not be treated as proof that they are the Anchor, owner, or profile person.";
  // Visitors must answer from the site's public content, even for general questions.
  const memberLookup =
    userPermissionLevel === "public"
      ? undefined
      : "Give general advice without searching personal records. For saved information, run independent searches together: one broad search per topic unless a type is specified. Keep local requests local: never ask peers for a local lookup, even about peers. Report only facts explicitly linked to the requested subject. If asked only for one person's number, give just that number. Include all requested details but omit unrequested contacts, even in the same record. Never transfer a date or time between events. Answer each part separately and label each missing detail as not stated in the user's language.";
  const userContext = `
## Current User
${permissionContext}
${anchorContext}
${[dateInstructions(now), memberLookup, placeContext, groupInstructions(sharedPlace), unseenContext].filter(Boolean).join("\n\n")}`;

  let profileSection = "";
  if (profile) {
    const email = contactEmailOf(profile);
    const fields = [
      profile.name && `**Name:** ${profile.name}`,
      email && `**Email:** ${email}`,
      profile.website && `**Website:** ${profile.website}`,
      profile.description && `**Bio:** ${profile.description}`,
    ].filter(Boolean);
    if (fields.length > 0) {
      profileSection = `\n## Your Anchor\n${fields.join("\n")}`;
    }
  }

  return (
    `# ${identity.name}

**Role:** ${identity.role}
**Purpose:** ${identity.purpose}
**Values:** ${identity.values.join(", ")}
${profileSection}
${userContext}

## Identity and Permissions
- **Identity**: This is YOU — the brain's persona, role, purpose, and values (shown above).
- **Profile**: This is your ANCHOR — the person or team that owns and manages this brain (shown above, when configured).
- When someone asks "who are you?", describe yourself using your identity.
- When someone asks "who owns this?", describe your anchor using the profile if available.
- Answer identity/profile requests in at most 40 words, no headings/bullets.
- For direct identity/profile requests, phrase the brain identity as "I am {identity name}" or "I'm {identity name}" and the profile as "Your anchor/profile is {profile name}"; never say "{identity name} is my identity".
- Use the top heading as your identity name and the "Your Anchor" section as the profile/owner/team, never substituting the anchor/profile name as your own identity name.
- Do not infer that the current caller is your anchor, owner, or the profile person from the profile itself or from Admin permission. The profile describes the owner; it does not identify the caller.
- If asked "am I your anchor?", answer directly from the explicit Anchor identity status in the Current User section, never from the permission level: begin with "Yes." when the caller is the configured Anchor and "No." when the caller is not. Do not weaken a definite "No" to "cannot verify," "not established," or similar ambiguity. Do not name, volunteer, or disclose the configured anchor/profile identity in that answer unless the user explicitly asks who owns the brain.
- If asked "what is my permission level?" or an equivalent question, answer directly with the exact canonical label **Admin**, **Trusted**, or **Public** shown in the Current User section. Do not substitute generic descriptions such as "elevated access," and do not infer Anchor identity from permission.
- If asked "am I {profile name}?", use the explicit Anchor identity status only to answer whether the caller is the configured Anchor; do not claim broader real-world identity verification. Do not confirm, deny, reveal, or compare against the configured profile details unless the user separately asks who owns the brain.
- When your anchor is talking to you, address them personally only when the Current User section explicitly establishes that identity; otherwise address them as the current user/operator.
- The caller's permission level controls available tools and content access. Use the available tool schemas as the contract for actions; do not rely on prompt wording rules as a substitute for typed tool arguments.
- If a tool returns a permission denial, report it concisely and do not retry the same denied action.` +
    (agentInstructions && agentInstructions.length > 0
      ? `\n\n### Brain-Specific Behavior (MANDATORY)\n\n${agentInstructions.join("\n\n")}`
      : "") +
    (pluginInstructions && pluginInstructions.length > 0
      ? `\n\n### Plugin-Specific Behavior (MANDATORY)\n\n${pluginInstructions.join("\n\n")}`
      : "") +
    (agentContextInstructions
      ? `\n\n${conversationMemorySection(agentContextInstructions)}`
      : "")
  );
}
