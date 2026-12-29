import { SourceCitationSchema, type SourceCitation } from "@brains/contracts";
import { getGuestSourceCards } from "@brains/contracts/chat";
import { markdownLinks } from "@brains/utils/markdown";
import type { SourceCandidate } from "./answer-sources";
import {
  publishedGuestSource,
  siteBase,
  type EntityLinks,
} from "./entity-citation";

export interface GuestPageRead {
  entityType: string;
  id: string;
}

/** A declared title is a routing hint, never evidence. Only an unambiguous
 * multi-word name in the latest question can narrow an already allowed get. */
export function namedGuestPage(
  question: string,
  links: EntityLinks | undefined,
): GuestPageRead | undefined {
  if (!links?.siteBaseUrl || !links.citationPages) return undefined;
  const words = (text: string): string =>
    text
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim();
  const asked = ` ${words(question)} `;
  let match: GuestPageRead | undefined;
  for (const entityType of links.citationPageTypes ?? []) {
    if (entityType === "agent" || !links.isCitable(entityType)) continue;
    for (const [id, page] of Object.entries(
      links.citationPages(entityType) ?? {},
    )) {
      const title = words(page.title);
      if (!title.includes(" ") || !asked.includes(` ${title} `)) continue;
      if (match) return undefined;
      match = { entityType, id };
    }
  }
  return match;
}

interface GuestTarget {
  citationId: string;
  citationTitle: string;
  url: string;
}

/** Use the transcript's own projection, including its URL and identity rules.
 * A local directory record and a reply from that Brain are different choices. */
function target(source: SourceCitation | undefined): GuestTarget | undefined {
  if (!source?.url) return undefined;
  const visible = getGuestSourceCards([
    { kind: "sources", id: "sources:tool-results", sources: [source] },
  ])[0]?.sources[0];
  if (!visible?.url || /\/a2a\/?$/i.test(new URL(visible.url).pathname))
    return undefined;
  if (/\p{Surrogate}/u.test(visible.id)) return undefined;
  const key = encodeURIComponent(visible.id)
    .replaceAll("%3A", ":")
    .replaceAll("(", "%28")
    .replaceAll(")", "%29");
  return {
    citationId: `cite:${visible.brain ? "peer" : "local"}:${key}`,
    citationTitle: visible.title ?? visible.id,
    url: visible.url,
  };
}

export function guestEntityTarget(
  entity: unknown,
  links?: EntityLinks,
  requestedId?: string,
): GuestTarget | undefined {
  const source = publishedGuestSource(entity, links);
  if (requestedId && source?.id !== requestedId) return undefined;
  return target(source);
}

export function guestPeerTarget(value: unknown): GuestTarget | undefined {
  const source = SourceCitationSchema.safeParse(value).data;
  return source?.brain ? target(source) : undefined;
}

/** The projected evidence card is the source list. Read the model's citations
 * first, then remove duplicate navigation, never a sentence that uses a link.
 * A model sometimes attaches its list to the last sentence with a space. */
function withoutSourceRow(
  answer: string,
  parsed: ReturnType<typeof markdownLinks>,
  candidates: SourceCandidate[],
  replacements: EntityLinks["guestLinkReplacements"],
  absolute: (url: string) => string,
): ReturnType<typeof markdownLinks> {
  const row = parsed.trailingBlock;
  if (!row?.links.length) return parsed;
  let start = row.start;
  let labeled: boolean;
  let items: string[];
  if (row.type === "list") {
    // Only a standalone, explicit source heading can own a bullet list.
    if (
      row.introStart === undefined ||
      !/^(?:#{1,6} )?(?:sources?:?|\*\*sources?:?\*\*:?)$/i.test(
        answer.slice(row.introStart, start).trim(),
      )
    )
      return parsed;
    items = answer
      .slice(start, row.end)
      .split(/\r?\n/)
      .map((line) => line.replace(/^(?:[-*+]|\d+[.)])[ \t]+/, ""));
    if (items.length !== row.links.length) return parsed;
    start = row.introStart;
    labeled = false;
  } else {
    const first = row.links.find(({ start }) =>
      /[.!?][ \t]+$/u.test(answer.slice(row.start, start)),
    );
    if (!first && !row.separate) return parsed;
    start = first?.start ?? row.start;
    const text = answer.slice(start, row.end);
    if (/[\r\n]/.test(text)) return parsed;
    const prefix =
      /^(?:sources?:|\*\*sources?:\*\*|\*\*sources?\*\*:)[ \t]+/i.exec(
        text,
      )?.[0];
    items = text.slice(prefix?.length ?? 0).split(/[ \t]+[·•|][ \t]+/);
    labeled = !!prefix;
    if (!labeled && items.length < 2) return parsed;
  }
  const links = new Map(
    row.links
      .filter((link) => link.start >= start)
      .map((link) => [answer.slice(link.start, link.end), link.url]),
  );
  if (!links.size) return parsed;
  for (const item of items) {
    const url = links.get(item);
    if (url) {
      // A site-owned correction may be useful without being evidence.
      if (replacements && Object.hasOwn(replacements, absolute(url)))
        return parsed;
      continue;
    }
    if (candidates.some(({ citation }) => citation.title === item)) continue;
    // Don't mistake advice beside a link for an unmarked title.
    if (!labeled || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N}’' :–-]*$/u.test(item))
      return parsed;
  }
  return markdownLinks(
    answer.slice(0, start).trimEnd() + answer.slice(row.end),
  );
}

/** Build the lookup table from successful reads in this answer, never the
 * full site catalog, prior messages or the search for further reading. */
export function guestCitations(
  answer: string,
  candidates: SourceCandidate[],
  links: EntityLinks | undefined,
): {
  cited: ReadonlySet<SourceCitation> | undefined;
  prose: string;
  render: (cards: unknown) => string;
} {
  const parsed = markdownLinks(answer);
  const base = links && siteBase(links);
  const absolute = (url: string): string =>
    base && /^\/[^/]/.test(url) ? base + url : url;
  const requested = new Set([...parsed.destinations].map(absolute));
  const choices = new Map<
    string,
    { source: SourceCitation; page: string } | null
  >();
  for (const { citation, entity } of candidates) {
    if (!requested.size) break;
    const ref = entity
      ? guestEntityTarget(entity, links)
      : guestPeerTarget(citation);
    if (!ref) continue;
    for (const key of [ref.citationId, ref.url]) {
      if (!requested.has(key)) continue;
      const prior = choices.get(key);
      // Repeated reads are fine. An ambiguous id or shared destination isn't.
      if (prior === undefined)
        choices.set(key, { source: citation, page: ref.url });
      else if (prior?.source.id !== citation.id || prior.page !== ref.url)
        choices.set(key, null);
    }
  }
  const body = withoutSourceRow(
    answer,
    parsed,
    candidates,
    links?.guestLinkReplacements,
    absolute,
  );
  const cited = new Set<SourceCitation>();
  for (const ref of choices.values()) if (ref) cited.add(ref.source);
  return {
    // A failed explicit citation must not fall back to matching its label.
    cited: requested.size ? cited : undefined,
    prose: body.prose,
    render(cards): string {
      // Only link to what survived peer/profile deduplication and the guest
      // source budget. Site-owned corrections do not create attribution.
      const shown = getGuestSourceCards(cards).flatMap((card) => card.sources);
      const replacements = links?.guestLinkReplacements;
      const rendered = body.rewrite((url) => {
        const key = absolute(url);
        if (replacements && Object.hasOwn(replacements, key))
          return replacements[key];
        const ref = choices.get(key);
        if (
          !ref ||
          !shown.some((s) => s.id === ref.source.id && s.url === ref.page)
        )
          return undefined;
        return replacements && Object.hasOwn(replacements, ref.page)
          ? replacements[ref.page]
          : ref.page;
      });
      return body === parsed ? rendered : rendered.trimEnd();
    },
  };
}
