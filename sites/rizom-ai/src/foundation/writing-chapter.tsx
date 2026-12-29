/** @jsxImportSource react */
import type { JSX } from "react";
import { StructuredContentFormatter } from "@brains/content-formatters";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";
import { emphasize } from "../story/emphasis";
import { pieceKicker, writingPieces, writingSchema } from "../writing";

/**
 * The Foundation home's writing chapter: the three newest pieces on
 * /writing, the Foundation's own and its members', and the way to all of
 * them. It reads the archive's datasource, so the home and /writing show the
 * same writing; its words are authored like every chapter's and spliced over
 * the live pieces by the content overlay.
 */

const SHOWN = 3;

type WritingCopySchema = z.ZodObject<{
  cap: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  headline: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  intro: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  more: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}>;

export const writingCopySchema: WritingCopySchema = z.object({
  /** The eyebrow. */
  cap: z.string().nullable().default(null),
  /** The heading; *stars* set its accent. */
  headline: z.string().nullable().default(null),
  /** The line under the heading. */
  intro: z.string().nullable().default(null),
  /** The link to all the writing. */
  more: z.string().nullable().default(null),
});

const DEFAULT_COPY = {
  cap: "Writing",
  headline: "The Foundation chooses; *the author keeps it.*",
  intro:
    "The Foundation's own essays and a curated selection from the people in the network. Every member's article stays published on its author's own Brain, and the Foundation points to it there.",
  more: "All writing →",
};

export const writingChapterSchema: z.ZodObject<
  (typeof writingSchema)["shape"] & WritingCopySchema["shape"]
> = writingSchema.extend(writingCopySchema.shape);

export type WritingChapterData = z.output<typeof writingChapterSchema>;

export function WritingChapter(data: WritingChapterData): JSX.Element {
  const newest = writingPieces(data).slice(0, SHOWN);
  return (
    <section id="writing" className="chapter" data-title="Writing">
      <p className="eyebrow">{data.cap ?? DEFAULT_COPY.cap}</p>
      <h2>{emphasize(data.headline ?? DEFAULT_COPY.headline)}</h2>
      <p>{data.intro ?? DEFAULT_COPY.intro}</p>
      {newest.length > 0 && (
        <ul className="entries">
          {newest.map((piece) => {
            const body = (
              <>
                <small>{pieceKicker(piece)}</small>
                <b>{piece.title}</b>
                {piece.text && <span>{piece.text}</span>}
              </>
            );
            return (
              <li key={`${piece.kind}-${piece.id}`}>
                {piece.url ? <a href={piece.url}>{body}</a> : <div>{body}</div>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="onward">
        <a href="/writing">{data.more ?? DEFAULT_COPY.more}</a>
      </p>
    </section>
  );
}

// The chapter's words, edited as an ordinary markdown section and spliced
// over the live pieces by the content overlay.
const writingCopyFormatter = new StructuredContentFormatter(writingCopySchema, {
  title: "Writing",
  mappings: [
    { key: "cap", label: "Cap", type: "string" },
    { key: "headline", label: "Headline", type: "string" },
    { key: "intro", label: "Intro", type: "string" },
    { key: "more", label: "More", type: "string" },
  ],
});

export const foundationWritingTemplate: Template = createTemplate({
  name: "foundation-writing",
  description:
    "The Foundation home's writing chapter: the three newest pieces, and the way to all of them",
  schema: writingChapterSchema,
  dataSourceId: "rizom:writing",
  overlayFormatter: writingCopyFormatter,
  requiredPermission: "public",
  layout: { component: WritingChapter },
});
