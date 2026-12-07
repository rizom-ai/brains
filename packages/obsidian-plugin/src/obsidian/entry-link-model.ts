import type { OtherBrainFound, ResolveAnswer } from "@brains/vault-sync";
import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";

/**
 * Links to another brain's entry, `[[@yeehaa.io/post/x|words]]`: what is
 * being typed, what is offered, and what a click on one names. Nothing here
 * touches Obsidian.
 */

/** A link to another brain's entry being typed: after `[[`, from `@` on. */
export interface OtherBrainTyping {
  /** Where its `[[` starts in the line. */
  from: number;
  /** What follows the `[[`. */
  typed: string;
  /** The brain as typed so far, lowercased: the domain, or part of a name. */
  brain: string;
  /** What follows the brain's slash, once it is typed. */
  query?: string;
}

/** What is offered after `[[@`: a brain, then one of its entries. */
export type EntryLinkSuggestion =
  | { kind: "brain"; domain: string; name: string }
  | { kind: "entry"; address: string; title: string; link: string };

/**
 * The link to another brain's entry being typed in the text before the
 * cursor: after the last `[[` that is not closed and not an embed, when what
 * follows it starts with `@`.
 */
export function otherBrainTyping(before: string): OtherBrainTyping | undefined {
  const from = before.lastIndexOf("[[");
  if (from === -1 || before[from - 1] === "!") return undefined;
  const typed = before.slice(from + 2);
  if (!typed.startsWith("@") || typed.includes("]]")) return undefined;
  const rest = typed.slice(1);
  const slash = rest.indexOf("/");
  if (slash === -1) return { from, typed, brain: rest.toLowerCase() };
  return {
    from,
    typed,
    brain: rest.slice(0, slash).toLowerCase(),
    query: rest.slice(slash + 1).trim(),
  };
}

/** The brains whose domain or name holds what was typed. */
export function brainSuggestions(
  brains: Array<{ domain: string; name: string }>,
  typed: string,
): EntryLinkSuggestion[] {
  const query = typed.toLowerCase();
  return brains
    .filter(
      (brain) =>
        brain.domain.toLowerCase().includes(query) ||
        brain.name.toLowerCase().includes(query),
    )
    .map((brain) => ({
      kind: "brain",
      domain: brain.domain,
      name: brain.name,
    }));
}

/** A title as a link's words: nothing in it closes or splits the link. */
function wordsOf(title: string): string {
  return title
    .replace(/\||\]\]|\[\[/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A link to another brain's entry, named by its title: `[[@yeehaa.io/post/x|Title]]`. */
export function linkTo(address: string, title: string): string {
  return `[[${address}|${wordsOf(title)}]]`;
}

/** One brain's entries a search found, each with the link that names it. */
export function entrySuggestions(
  others: OtherBrainFound[],
  domain: string,
): EntryLinkSuggestion[] {
  return others
    .filter((other) => other.brain === domain)
    .flatMap((other) => other.results)
    .map((entry) => ({
      kind: "entry",
      address: entry.address,
      title: entry.title,
      link: `${entry.address}|${wordsOf(entry.title)}`,
    }));
}

/**
 * The address a clicked link names when it is another brain's entry,
 * without its heading; nothing for any other link, which Obsidian opens.
 */
export function otherBrainAddress(linktext: string): string | undefined {
  const address = parseEntryAddress(linktext);
  if (address?.brain === undefined) return undefined;
  return formatEntryAddress({
    brain: address.brain,
    type: address.type,
    id: address.id,
  });
}

/**
 * What a person is told when a link to another brain's entry does not open
 * its page; nothing when it does. Undefined answers come from a vault not
 * connected to a brain.
 */
export function resolveNotice(
  address: string,
  answer: ResolveAnswer | undefined,
): string | undefined {
  const brain = address.split("/")[0] ?? address;
  if (answer === undefined) {
    return "Connect to your brain first, in the Rizom Brain settings.";
  }
  switch (answer.status) {
    case "found":
      return answer.stale
        ? `${brain} does not answer now: this is the page it last gave.`
        : undefined;
    case "not-found":
      return `${brain} shows no entry ${address}, or not to you.`;
    case "not-answering":
      return `${brain} does not answer, so ${address} cannot be opened now.`;
    case "old-brain":
      return "Your brain is from before it could open other brains' entries. Update it to use this.";
    case "offline":
      return "Your brain cannot be reached.";
    case "unavailable":
      return "Your brain is not answering for now.";
    case "signed-out":
      return "Your brain did not accept the app password. Connect again in the Rizom Brain settings.";
  }
}
