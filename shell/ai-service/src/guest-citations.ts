import { SourceCitationSchema, type SourceCitation } from "@brains/contracts";
import { getGuestSourceCards } from "@brains/contracts/chat";
import { markdownLinks } from "@brains/utils/markdown";
import type { SourceCandidate } from "./answer-sources";
import {
  publishedGuestSource,
  siteBase,
  type EntityLinks,
} from "./entity-citation";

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
): GuestTarget | undefined {
  return target(publishedGuestSource(entity, links));
}

export function guestPeerTarget(value: unknown): GuestTarget | undefined {
  const source = SourceCitationSchema.safeParse(value).data;
  return source?.brain ? target(source) : undefined;
}

/** A final row of citations should be usable as navigation. In prose, a
 * rejected link must still keep its label. Never treat the answer itself,
 * examples, or sentences containing links as a source footer. */
function renderGuestLinks(
  answer: string,
  parsed: ReturnType<typeof markdownLinks>,
  candidates: SourceCandidate[],
  resolve: (url: string) => string | undefined,
): string {
  const row = parsed.trailingParagraph;
  if (!row) return parsed.rewrite(resolve);
  const text = answer.slice(row.start, row.end);
  const prefix =
    /^(?:sources?:|\*\*sources?:\*\*|\*\*sources?\*\*:)[ \t]+/i.exec(
      text,
    )?.[0] ?? "";
  const separator = /[ \t]+[·•][ \t]+/.exec(text)?.[0];
  if ((!prefix && !separator) || /[\r\n]/.test(text))
    return parsed.rewrite(resolve);
  const list = text.slice(prefix.length);
  const items = separator ? list.split(separator) : [list];
  const kept: string[] = [];
  for (const item of items) {
    const url = row.links.get(item);
    if (url) {
      if (resolve(url)) kept.push(item);
    } else {
      // Never guess whether unmarked plain text is a title or advice.
      const knownTitle = candidates.some(
        ({ citation }) => citation.title === item,
      );
      const labeledTitle =
        prefix && /^[\p{L}\p{N}][\p{L}\p{M}\p{N}’' :–-]*$/u.test(item);
      if (!knownTitle && !labeledTitle) return parsed.rewrite(resolve);
    }
  }
  if (kept.length === items.length) return parsed.rewrite(resolve);
  const before = answer.slice(0, row.start);
  const cleaned = kept.length
    ? before + prefix + kept.join(separator)
    : before.trimEnd();
  return markdownLinks(cleaned + answer.slice(row.end)).rewrite(resolve);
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
  const cited = new Set<SourceCitation>();
  for (const ref of choices.values()) if (ref) cited.add(ref.source);
  return {
    // A failed explicit citation must not fall back to matching its label.
    cited: requested.size ? cited : undefined,
    prose: parsed.prose,
    render(cards): string {
      // Only link to what survived peer/profile deduplication and the guest
      // source budget. Site-owned corrections do not create attribution.
      const shown = getGuestSourceCards(cards).flatMap((card) => card.sources);
      const replacements = links?.guestLinkReplacements;
      return renderGuestLinks(answer, parsed, candidates, (url) => {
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
    },
  };
}
