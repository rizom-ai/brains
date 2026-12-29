/** @jsxImportSource react */
import type { JSX } from "react";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";

/**
 * The /writing archive: the Rizom Foundation's essays and presentations and
 * its members' writing on one thread, newest first. Only offer filters
 * that have a result, without scripting. The data comes from the blog, decks and
 * references datasources through the site's own (see ./writing-datasource).
 * Each post and deck keeps the entity fields the site builder links it by
 * (id, entityType, content and metadata.slug), and gets its url from that
 * pass; a member's piece links to its author's own site.
 */

const linked = {
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  created: z.string(),
  /** Added by the site builder once the entity is linked. */
  url: z.string().nullable().default(null),
};
const postSchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  url: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  metadata: z.ZodObject<{
    title: z.ZodString;
    slug: z.ZodString;
    publishedAt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  }>;
  frontmatter: z.ZodDefault<
    z.ZodObject<{ excerpt: z.ZodDefault<z.ZodString> }>
  >;
}> = z.object({
  ...linked,
  metadata: z.object({
    title: z.string(),
    slug: z.string(),
    publishedAt: z.string().nullable().default(null),
  }),
  frontmatter: z
    .object({ excerpt: z.string().default("") })
    .default({ excerpt: "" }),
});
const deckSchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  url: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  metadata: z.ZodObject<{ slug: z.ZodString }>;
  frontmatter: z.ZodObject<{
    title: z.ZodString;
    description: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    publishedAt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  }>;
}> = z.object({
  ...linked,
  metadata: z.object({ slug: z.string() }),
  frontmatter: z.object({
    title: z.string(),
    description: z.string().nullable().default(null),
    publishedAt: z.string().nullable().default(null),
  }),
});
/** A member's piece: a reference to what another brain published. */
const referenceSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  summary: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  author: z.ZodString;
  url: z.ZodString;
  publishedAt: z.ZodString;
  kicker: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}> = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string().nullable().default(null),
  author: z.string(),
  /** The piece on its author's own site. */
  url: z.string(),
  publishedAt: z.string(),
  /** A post's series, else what kind of thing it is. */
  kicker: z.string().nullable().default(null),
});
export const writingSchema: z.ZodObject<{
  posts: z.ZodDefault<z.ZodArray<typeof postSchema>>;
  decks: z.ZodDefault<z.ZodArray<typeof deckSchema>>;
  references: z.ZodDefault<z.ZodArray<typeof referenceSchema>>;
}> = z.object({
  posts: z.array(postSchema).default([]),
  decks: z.array(deckSchema).default([]),
  references: z.array(referenceSchema).default([]),
});
export type WritingData = z.output<typeof writingSchema>;

type Kind = "essay" | "deck" | "member";
export interface Piece {
  kind: Kind;
  id: string;
  url: string | null;
  /** What the piece is, or for a member's piece its author and series. */
  label: string;
  title: string;
  date: string;
  text: string;
}

const FILTERS = [
  { value: "all", label: "Everything" },
  { value: "essay", label: "Essays" },
  { value: "deck", label: "Presentations" },
  { value: "member", label: "Members' writing" },
];
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Everything published, newest first. */
export function writingPieces({
  posts,
  decks,
  references,
}: WritingData): Piece[] {
  return [
    ...posts.map((post): Piece => ({
      kind: "essay",
      id: post.id,
      url: post.url,
      label: "Essay",
      title: post.metadata.title,
      date: post.metadata.publishedAt ?? post.created,
      text: post.frontmatter.excerpt,
    })),
    ...decks.map((deck): Piece => ({
      kind: "deck",
      id: deck.id,
      url: deck.url,
      label: "Presentation",
      title: deck.frontmatter.title,
      date: deck.frontmatter.publishedAt ?? deck.created,
      text: deck.frontmatter.description ?? "",
    })),
    ...references.map((reference): Piece => ({
      kind: "member",
      id: reference.id,
      url: reference.url,
      label: reference.kicker
        ? `${reference.author} · ${reference.kicker}`
        : reference.author,
      title: reference.title,
      date: reference.publishedAt,
      text: reference.summary ?? "",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

export const pieceDay = (piece: Piece): string =>
  day.format(new Date(piece.date));

/** A piece's kicker: what it is, or whose it is, and when. */
export function pieceKicker(piece: Piece): string {
  return `${piece.label} · ${pieceDay(piece)}`;
}

function PieceBody({ piece }: { piece: Piece }): JSX.Element {
  return (
    <>
      <div className="piece__source">
        <span>{piece.label}</span>
        <time dateTime={piece.date}>{pieceDay(piece)}</time>
      </div>
      <div className="piece__copy">
        <h2>{piece.title}</h2>
        {piece.text && <p>{piece.text}</p>}
      </div>
      {piece.url && (
        <span aria-hidden="true" className="piece__arrow">
          {piece.kind === "member" ? "↗" : "→"}
        </span>
      )}
    </>
  );
}

export function WritingArchive(data: WritingData): JSX.Element {
  const thread = writingPieces(data);
  const filters = FILTERS.map(({ value, label }) => ({
    value,
    label,
    count:
      value === "all"
        ? thread.length
        : thread.filter((piece) => piece.kind === value).length,
  })).filter(({ count }) => count > 0);
  return (
    <section id="writing" className="archive">
      <link rel="stylesheet" href="/styles/writing.css" precedence="page" />
      <header className="archive__head">
        <h1>Writing</h1>
        <p className="lede">
          The Rizom Foundation's own essays and presentations, and a selection
          from the people in the network. A member's piece stays published on
          its author's own Brain; this page points to it there.
        </p>
        {filters.length > 2 && (
          <fieldset className="archive__filter">
            <legend>Show</legend>
            {filters.map(({ value, label, count }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="show"
                  value={value}
                  defaultChecked={value === "all"}
                />
                {label} <span>{count}</span>
              </label>
            ))}
          </fieldset>
        )}
      </header>
      {thread.length === 0 ? (
        <p className="archive__empty">Nothing published yet.</p>
      ) : (
        <ol className="thread-list">
          {thread.map((piece) => (
            <li
              key={`${piece.kind}-${piece.id}`}
              className={`piece piece--${piece.kind}`}
            >
              {piece.url ? (
                <a href={piece.url}>
                  <PieceBody piece={piece} />
                </a>
              ) : (
                <div>
                  <PieceBody piece={piece} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export const writingTemplate: Template = createTemplate({
  name: "writing",
  description:
    "The archive: the Foundation's essays and presentations and its members' writing on one thread, newest first",
  schema: writingSchema,
  dataSourceId: "rizom:writing",
  requiredPermission: "public",
  layout: { component: WritingArchive },
});
