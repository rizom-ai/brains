/** @jsxImportSource react */
import type { JSX } from "react";
import { StructuredContentFormatter } from "@brains/content-formatters";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";
import { Part } from "../foundation/parts";
import { pieceDay, writingPieces, writingSchema } from "../writing";
import { EntryList } from "./list";

/**
 * The activities page's writing: the three newest pieces, read through the
 * archive's datasource, and the way to all of them. Its words are spliced
 * over the live pieces by the content overlay.
 */

const SHOWN = 3;

type CopySchema = z.ZodObject<{
  label: z.ZodDefault<z.ZodString>;
  heading: z.ZodDefault<z.ZodString>;
  intro: z.ZodDefault<z.ZodString>;
  more: z.ZodDefault<z.ZodString>;
}>;

const copySchema: CopySchema = z.object({
  label: z.string().default("Writing"),
  heading: z.string().default("What we publish"),
  intro: z
    .string()
    .default(
      "The Foundation's own essays and presentations, and a selection from the people in the network.",
    ),
  more: z.string().default("All writing →"),
});

export const activitiesWritingSchema: z.ZodObject<
  (typeof writingSchema)["shape"] & CopySchema["shape"]
> = writingSchema.extend(copySchema.shape);

export function ActivitiesWriting(
  data: z.output<typeof activitiesWritingSchema>,
): JSX.Element {
  const newest = writingPieces(data).slice(0, SHOWN);
  return (
    <Part
      id="writing"
      kind="act"
      label={data.label}
      heading={data.heading}
      intro={data.intro}
    >
      {newest.length > 0 && (
        <EntryList
          entries={newest.map((piece) => ({
            when: pieceDay(piece),
            title: piece.title,
            text: piece.text,
            note: piece.label,
            href: piece.url,
          }))}
        />
      )}
      <p className="act-doors">
        <a className="act-link" href="/writing">
          {data.more}
        </a>
      </p>
    </Part>
  );
}

const copyFormatter = new StructuredContentFormatter(copySchema, {
  title: "Writing",
  mappings: [
    { key: "label", label: "Label", type: "string" },
    { key: "heading", label: "Heading", type: "string" },
    { key: "intro", label: "Intro", type: "string" },
    { key: "more", label: "More", type: "string" },
  ],
});

export const activitiesWritingTemplate: Template = createTemplate({
  name: "activities-writing",
  description:
    "The activities page's writing: the three newest pieces, and the way to all of them",
  schema: activitiesWritingSchema,
  dataSourceId: "rizom:writing",
  overlayFormatter: copyFormatter,
  requiredPermission: "public",
  layout: { component: ActivitiesWriting },
});
