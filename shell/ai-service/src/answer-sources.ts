/** Which records an answer rests on: the sources card, narrowed to the hits the answer uses. */
import {
  SourceCitationSchema,
  type AgentContextItem,
  type EntityContentForm,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { httpUrlSchema } from "@brains/utils/http-url";
import {
  markdownBody,
  type MarkdownBodyOptions,
} from "@brains/utils/markdown-frontmatter";
import { entitySourceCitation, type EntityLinks } from "./entity-citation";
import { definedFields } from "@brains/utils/strip-undefined";
import type {
  EntityReadForm,
  SourceCitation,
  StructuredChatCard,
} from "./agent-types";
import { escapeRegExp } from "@brains/utils/string-utils";
import {
  closeScores,
  comparable,
  distinctive,
  isStartVerb,
  literal,
  namedNoteIndex,
} from "./note-matching";
import {
  getToolDataSchema,
  searchToolDataSchema,
  type sourceEntitySchema,
  toolSourcesDataSchema,
} from "./tool-data-schemas";

const MAX_SOURCE_EXCERPT_LENGTH = 500;
const MAX_SEARCH_SOURCES = 3;

/** None when there is no text to quote, such as an all-frontmatter entity. */
function truncateSourceExcerpt(content: string): string | undefined {
  const trimmed = content.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length <= MAX_SOURCE_EXCERPT_LENGTH) return trimmed;
  return `${trimmed.slice(0, MAX_SOURCE_EXCERPT_LENGTH - 1).trimEnd()}…`;
}

/** An entity's text: a body is text whatever it opens with; a document loses its header. */
function textOf(
  content: string,
  form: EntityContentForm,
  options: MarkdownBodyOptions,
): string {
  return form === "body"
    ? content.trim()
    : markdownBody(content, { ...options, trim: true });
}

/** A citation that breaks the contract is left out, not sent to fail the answer. */
function validCitation(citation: unknown): SourceCitation[] {
  const parsed = SourceCitationSchema.safeParse(citation);
  return parsed.success ? [parsed.data] : [];
}

function getStringProvenanceValue(
  provenance: AgentContextItem["provenance"],
  key: string,
): string | undefined {
  const value = provenance?.[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function buildSourcesCardFromContextItems(
  contextItems: AgentContextItem[] | undefined,
): StructuredChatCard | undefined {
  // Instructions for an active run are not evidence for the answer.
  const sources = (contextItems ?? [])
    .filter((item) => item.source !== "active-playbook")
    .flatMap((item) =>
      validCitation({
        id: item.id,
        source: item.source,
        ...definedFields({
          excerpt: truncateSourceExcerpt(item.content),
          title: item.title,
          url: getStringProvenanceValue(item.provenance, "url"),
          entityType: getStringProvenanceValue(item.provenance, "entityType"),
          entityId: getStringProvenanceValue(item.provenance, "entityId"),
          provenance: item.provenance,
        }),
      }),
    );
  if (sources.length === 0) return undefined;

  return {
    kind: "sources",
    id: "sources:agent-context",
    title: "Retrieved context",
    sources,
  };
}

function buildSourceCitationFromEntity(params: {
  toolName: string;
  entity: z.infer<typeof sourceEntitySchema>;
  /** The form the tool handed the entity's content back in. */
  form: EntityContentForm;
  excerpt?: string | undefined;
  score?: number | undefined;
  links: EntityLinks | undefined;
}): SourceCitation[] {
  const { entity, toolName, score } = params;
  const excerpt =
    params.excerpt !== undefined
      ? truncateSourceExcerpt(params.excerpt)
      : entity.content !== undefined
        ? truncateSourceExcerpt(
            textOf(entity.content, params.form, { keepEmptyBlock: true }),
          )
        : undefined;
  return validCitation({
    ...entitySourceCitation(entity, params.links),
    ...definedFields({ excerpt }),
    provenance: {
      toolName,
      ...definedFields({ score }),
    },
  });
}

/** A source the turn saw; a search result keeps its rank within its search. */
export interface SourceCandidate {
  citation: SourceCitation;
  /** Original record for checking public visibility, never sent as card data. */
  entity?: z.infer<typeof sourceEntitySchema>;
  rank?: number;
  requireCitation?: boolean;
  namedTopic?: boolean;
  /** Short note text seen by the model, before search-preview truncation. */
  noteText?: string | undefined;
}

export const broadScope: z.ZodObject<
  { kind: z.ZodLiteral<"all"> },
  z.core.$strip
> = z.object({ kind: z.literal("all") });

export function buildToolSourceCitations(params: {
  toolName: string;
  args: Record<string, unknown> | undefined;
  data: unknown;
  links: EntityLinks | undefined;
  /** How a search hit's content reads; without it, as a document. */
  readForm?: EntityReadForm | undefined;
}): SourceCandidate[] {
  if (params.toolName === "system_search") {
    const parsed = searchToolDataSchema.safeParse(params.data);
    if (!parsed.success) return [];
    const broad = broadScope.safeParse(params.args?.["scope"]).success;
    // A hit carries its content as its type's reads hand it back.
    const formOf = (entityType: string): EntityContentForm =>
      params.readForm?.(entityType) ?? "document";
    return [...parsed.data.results]
      .sort(
        (a, b) =>
          (b.score ?? Number.NEGATIVE_INFINITY) -
          (a.score ?? Number.NEGATIVE_INFINITY),
      )
      .flatMap((result, rank) =>
        buildSourceCitationFromEntity({
          toolName: params.toolName,
          entity: result.entity,
          form: formOf(result.entity.entityType),
          excerpt: result.excerpt,
          score: result.score,
          links: params.links,
        }).map((citation) => ({
          rank,
          citation,
          entity: result.entity,
          noteText:
            citation.entityType === "note" &&
            result.entity.content &&
            result.entity.content.length <= MAX_SOURCE_EXCERPT_LENGTH &&
            result.excerpt?.endsWith("...") &&
            result.entity.content.includes(result.excerpt.slice(0, -3))
              ? textOf(
                  result.entity.content,
                  formOf(result.entity.entityType),
                  {},
                )
              : undefined,
          // A general search can match the Brain's own background records.
          // Rank alone doesn't make them evidence for the answer.
          requireCitation:
            broad &&
            (citation.entityType === "anchor-profile" ||
              citation.entityType === "brain-character"),
        })),
      );
  }

  if (params.toolName === "system_get") {
    const parsed = getToolDataSchema.safeParse(params.data);
    if (!parsed.success) return [];
    return buildSourceCitationFromEntity({
      toolName: params.toolName,
      entity: parsed.data.entity,
      // system_get hands back the stored document, or its body when asked.
      form: params.args?.["part"] === "body" ? "body" : "document",
      links: params.links,
    }).map((citation) => ({ citation, entity: parsed.data.entity }));
  }

  // A tool's own citations count like a direct read: kept whatever the answer names.
  const own = toolSourcesDataSchema.safeParse(params.data);
  if (own.success) {
    return own.data.sources.flatMap((source) =>
      validCitation(source).map((citation) => ({ citation })),
    );
  }

  return [];
}

/** Whether the answer links the page at this address, by path or in full. */
export function linksTo(answer: string, url: string | undefined): boolean {
  // The contract lets a citation carry any address; only a web page is linked.
  const page = httpUrlSchema.safeParse(url);
  if (!page.success) return false;
  const { origin, pathname, search, hash } = new URL(page.data);
  if (pathname === "/" && !hash && !search) return false;
  const path = escapeRegExp(pathname + search + hash);
  // A different host with the same path, or another section on the same
  // page, is not this citation. Absolute and site-relative links both count.
  return new RegExp(
    `(?:^|[\\s(<])(?:${escapeRegExp(origin)})?${path}(?=$|[\\s)>]|[.,;:!?](?:\\s|$))`,
  ).test(answer);
}

/**
 * A note can be quoted without its title. Look for six consecutive words
 * from its bounded excerpt, ignoring punctuation and Markdown as for titles.
 * A shared topic or a couple of common words shouldn't displace other hits.
 */
function quotesExcerpt(
  text: string,
  excerpt: string | undefined,
  length = 6,
): boolean {
  if (!excerpt || !text) return false;
  const words = comparable(excerpt).trim().split(" ");
  for (let i = 0; i + length <= words.length; i++) {
    if (text.includes(` ${words.slice(i, i + length).join(" ")} `)) return true;
  }
  return false;
}

/** A short list may repeat values but not the subject. Require two
 * independent matches in a note: a number and text, or a
 * clock time and price (even if the answer translates the place).
 * Keep independent evidence and all explicit citations. */
function narrowListedValues(
  hits: SourceCandidate[],
  answer: string,
  searched: string,
): SourceCandidate | undefined {
  const leading = hits[0];
  if (leading?.citation.entityType !== "note" || !answer.includes("\n")) return;
  const values: string[] = [];
  const labels = new Set<string>();
  const clocks = new Set<string>();
  const prices = new Set<string>();
  for (const line of answer.trim().split(/\n+/u)) {
    // A question can be the label. In “When? 8:20”, the colon is part of the value.
    const match = /^\s*[-*] ([^:?]{1,64})[:?]\s*(.+)$/u.exec(line);
    const value = literal(match?.[2] ?? "");
    if (!value) return;
    values.push(value);
    const raw = match?.[2]?.replaceAll("*", "").trim() ?? "";
    if (/^\d{1,2}:\d{2}$/u.test(raw)) clocks.add(raw);
    if (/^\p{Sc}\d+(?:[.,]\d+)?$/u.test(raw)) prices.add(raw);
    if (/^\d{1,2}$/u.test(value)) {
      for (const word of literal(match?.[1] ?? "").split(" "))
        if (word.length >= 3) labels.add(word);
    }
  }
  const textOf = (hit: SourceCandidate): string =>
    hit.noteText ?? hit.citation.excerpt ?? "";
  const matches = (hit: SourceCandidate): string[] => {
    const record = ` ${literal(textOf(hit))} `;
    return values.filter((value) => record.includes(` ${value} `));
  };
  const hasPair = (text: string): boolean =>
    !!text.match(/\b\d{1,2}:\d{2}\b/gu)?.some((time) => clocks.has(time)) &&
    !!text.match(/\p{Sc}\d+(?:[.,]\d+)?/gu)?.some((cost) => prices.has(cost));
  // A list may omit the activity name. A near tie alone isn't enough to
  // displace the leading note: the answer must use both time and price.
  let paired: SourceCandidate | undefined;
  if (clocks.size && prices.size && hasPair(textOf(leading))) {
    paired = leading;
  } else if (clocks.size && prices.size) {
    const index = namedNoteIndex(
      hits.map((hit) => ({
        entity: { entityType: hit.citation.entityType, content: textOf(hit) },
        score: hit.citation.provenance?.["score"],
      })),
      searched,
    );
    const named = hits[index];
    if (named && hasPair(textOf(named))) paired = named;
  }
  const primaryHit = paired ?? leading;
  const primaryText = textOf(primaryHit);
  const evidence = matches(primaryHit);
  if (
    !paired &&
    (!evidence.some((value) => /\d/u.test(value)) ||
      !evidence.some((value) => !/\d/u.test(value) && /\p{L}{4}/u.test(value)))
  )
    return;
  // A lone number already explained by the leading record is weak
  // corroboration: two unrelated venues can both open at 8. Don't discount
  // a second subject in the query or confuse a clock component with a fact.
  const topics = searched
    .trim()
    .split(" ")
    .filter((word) => word.length >= 4);
  const primary = comparable(
    `${primaryHit.citation.title ?? ""} ${primaryText}`,
  );
  const named = topics.some((word) => primary.includes(` ${word} `));
  const numbers = new Set(
    primaryText.match(
      /(?<![\p{L}\p{N}\p{Sc}]|\d[:.,])\d{1,2}(?![\p{L}\p{N}]|[:.,]\d)/gu,
    ),
  );
  for (const hit of hits.slice(0, MAX_SEARCH_SOURCES)) {
    if (hit === primaryHit) continue;
    const { excerpt, title } = hit.citation;
    if (!excerpt) continue;
    const shared = matches(hit);
    if (!shared.length) hit.requireCitation = true;
    else if (named && shared.every((value) => numbers.has(value))) {
      const record = comparable(`${title ?? ""} ${excerpt}`);
      if (![...topics, ...labels].some((word) => record.includes(` ${word} `)))
        hit.requireCitation = true;
    }
  }
  return primaryHit;
}

/**
 * A broad search may also find the right kind of detail about a different
 * subject. When a leading title, search and answer all name the same
 * subject, rank alone shouldn't cite a record that mentions none of it.
 * This is local to one search; explicit citations still take precedence.
 */
export function narrowSearchFallback(
  hits: SourceCandidate[],
  query: unknown,
  answer: string,
): void {
  const first = hits[0];
  if (
    !first?.citation.title ||
    first.requireCitation ||
    hits.length < 2 ||
    typeof query !== "string"
  )
    return;
  const searched = comparable(query);
  const replied = comparable(answer);
  const subjectOf = (
    hit: SourceCandidate,
    distinctiveOnly = false,
  ): string[] => {
    const { title } = hit.citation;
    if (!title) return [];
    // Short answers can quote directions instead of naming the event. Five
    // quoted words only corroborate a topic also found in the search; they
    // don't count as an explicit citation or override one.
    const quoted = quotesExcerpt(replied, title, 5);
    const shared = (phrase: string): boolean =>
      searched.includes(` ${phrase} `) &&
      (quoted || replied.includes(` ${phrase} `));
    const words = comparable(title).trim().split(" ");
    // A title derived from note prose can name the subject mid-sentence.
    // Keep existing single-word matches as well, so a later pair doesn't
    // displace another record about that subject.
    const subject = new Set<string>();
    for (const [i, word] of words.entries()) {
      if (word.length < 4) continue;
      const next = words[i + 1];
      if (
        !distinctiveOnly &&
        next &&
        next.length >= 4 &&
        shared(`${word} ${next}`)
      ) {
        subject.add(word);
        if (!isStartVerb(next)) subject.add(next);
        if (replied.includes(` ${word} ${next} `)) hit.namedTopic = true;
      } else if (distinctive(word, next) && shared(word)) {
        subject.add(word);
      }
    }
    return [...subject];
  };
  const leading = hits.slice(0, MAX_SEARCH_SOURCES);
  // An exact short topic can be more specific than its individual words.
  // A distant match for just “workshop” isn't evidence about a different
  // workshop. Retain close results and anything explicitly cited below.
  const topScore = first.citation.provenance?.["score"];
  if (
    first.citation.entityType === "note" &&
    typeof topScore === "number" &&
    /^ (?:\p{L}{7,}|\p{L}{4,} \p{L}{4,}) $/u.test(searched) &&
    comparable(first.citation.title).includes(searched) &&
    replied.includes(searched)
  ) {
    for (const hit of leading) {
      const { entityType, title, excerpt, provenance } = hit.citation;
      const score = provenance?.["score"];
      if (
        entityType === "note" &&
        typeof score === "number" &&
        topScore - score > 0.2 &&
        !comparable(`${title ?? ""} ${excerpt ?? ""}`).includes(searched)
      )
        hit.requireCitation = true;
    }
  }
  let subject = subjectOf(first);
  let preferred: SourceCandidate | undefined;
  if (!subject.length && first.citation.entityType === "note") {
    // Only prefer a lower-ranked note when the answer itself repeats a
    // distinctive search term from its title, not just a short quotation.
    const named = hits
      .slice(1)
      .filter(
        ({ citation }) =>
          citation.entityType === "note" &&
          closeScores(
            first.citation.provenance?.["score"],
            citation.provenance?.["score"],
          ),
      )
      .filter((hit) =>
        subjectOf(hit, true).some((word) => replied.includes(` ${word} `)),
      );
    if (named.length === 1 && named[0]) {
      preferred = named[0];
      subject = subjectOf(preferred);
    }
  }
  if (subject.length === 0) {
    preferred = narrowListedValues(hits, answer, searched);
  } else {
    for (const hit of leading) {
      const { title, excerpt } = hit.citation;
      // A comparison can name another subject in the same search.
      if (subjectOf(hit).length > 0) continue;
      const record = comparable(`${title ?? ""} ${excerpt ?? ""}`);
      if (!subject.some((word) => record.includes(` ${word} `)))
        hit.requireCitation = true;
    }
  }
  // Reuse a discarded fallback slot if the named note was below the cutoff.
  // The search order, scores, explicit citations and chip limit are unchanged.
  if (preferred && !leading.includes(preferred)) {
    const slot = leading.find((hit) => hit.requireCitation)?.rank;
    if (slot !== undefined) preferred.rank = slot;
  }
}

/**
 * What an answer drew on: results it names, links or quotes, however they
 * scored, and what it read directly. Only member turns fall back to rank.
 */
export function selectAnswerSources(
  candidates: SourceCandidate[],
  answer: string | undefined,
  guest?: {
    question: string;
    links: EntityLinks | undefined;
    cited: ReadonlySet<SourceCitation> | undefined;
  },
): SourceCitation[] {
  const text = answer === undefined ? "" : comparable(answer);
  const question = guest && comparable(guest.question);
  const cited = ({ citation, rank }: SourceCandidate): boolean => {
    if (guest?.cited) return guest.cited.has(citation);
    if (
      (!guest && linksTo(answer ?? "", citation.url)) ||
      quotesExcerpt(text, citation.excerpt)
    )
      return true;
    const title = comparable(citation.title ?? "");
    if (!title.trim() || !text.includes(title)) return false;
    // Directory search commonly returns the same few names. A name alone
    // only counts for a profile read directly or asked about by the visitor.
    if (guest && citation.entityType === "agent")
      return rank === undefined || !!question?.includes(title);
    return title.trim().length >= 4;
  };
  if (guest) {
    const peers: SourceCitation[] = [];
    const local: SourceCitation[] = [];
    for (const candidate of candidates) {
      const { citation, rank, entity } = candidate;
      const type = citation.entityType;
      const visibility = entity?.["visibility"];
      if (citation.brain) peers.push(citation);
      else if (
        type &&
        (visibility === undefined || visibility === "public") &&
        entity?.metadata["status"] !== "draft" &&
        (!guest.links || guest.links.isCitable(type)) &&
        (!guest.links?.citationPages?.(type) || citation.url) &&
        ((rank === undefined && type !== "agent") || cited(candidate))
      )
        local.push(citation);
    }
    return [...peers, ...local];
  }
  const searched = candidates.filter(
    (candidate) => candidate.rank !== undefined,
  );
  const citedResults = searched.filter(cited);
  // An answer can cite an update and quote a shorter detail from the old
  // record. Retain both if it also names the topic in that search.
  const chosen =
    citedResults.length > 0
      ? searched.filter(
          (candidate) =>
            citedResults.includes(candidate) ||
            (candidate.namedTopic &&
              !candidate.requireCitation &&
              quotesExcerpt(text, candidate.citation.excerpt, 5)),
        )
      : searched.filter(
          (candidate) =>
            !candidate.requireCitation &&
            (candidate.rank ?? 0) < MAX_SEARCH_SOURCES,
        );
  return [
    ...chosen,
    ...candidates.filter((candidate) => candidate.rank === undefined),
  ].map((candidate) => candidate.citation);
}

export function buildToolSourcesCard(
  sources: SourceCitation[],
): StructuredChatCard | undefined {
  if (sources.length === 0) return undefined;

  const uniqueSources = new Map<string, SourceCitation>();
  // Every card source passes the contract, which keeps only a web page link.
  for (const source of sources.flatMap(validCitation)) {
    const prior = uniqueSources.get(source.id);
    // A directory lookup and the peer's own reply share an agent id.
    // Prefer the actual reply even if the lookup happened first.
    if (
      !prior ||
      (prior.entityType === "agent" && !prior.brain && source.brain)
    )
      uniqueSources.set(source.id, source);
  }

  return {
    kind: "sources",
    id: "sources:tool-results",
    title: "Retrieved sources",
    sources: [...uniqueSources.values()],
  };
}

/**
 * Cards whose sources are the given ones in place of what the tools returned;
 * without any, the tools' sources stay.
 */
export function withAnswerSources(
  cards: StructuredChatCard[],
  sources: SourceCitation[],
): StructuredChatCard[] {
  const card = buildToolSourcesCard(sources);
  if (!card) return cards;
  return [
    ...cards.filter(
      (existing) => existing.kind !== "sources" || existing.id !== card.id,
    ),
    card,
  ];
}
