/** @jsxImportSource react */
import type { JSX } from "react";
import {
  proximityMapCopySchema,
  proximityMapDataSchema,
} from "@brains/agent-discovery/proximity-map";
import { StructuredContentFormatter } from "@brains/content-formatters";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";

/** The opening and the Ask room share the live map and guest Ask data. */
export const openingSchema: z.ZodObject<
  (typeof proximityMapDataSchema)["shape"] & {
    topics: z.ZodDefault<z.ZodArray<z.ZodString>>;
    askBox: z.ZodDefault<z.ZodBoolean>;
    prompt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  }
> = proximityMapDataSchema.extend({
  topics: z.array(z.string()).default([]),
  prompt: z.string().nullable().default(null),
  askBox: z.boolean().default(false),
});
export type OpeningData = z.output<typeof openingSchema>;

const DEFAULT_COPY = {
  headingLead: "Distributed Living Memory",
  lede: "For hybrid human–AI teams: memory kept in brains each team owns, connected from one team to an economy.",
};

export function Opening(data: OpeningData): JSX.Element {
  const headingLead = data.headingLead ?? DEFAULT_COPY.headingLead;
  const lede = data.lede ?? DEFAULT_COPY.lede;
  return (
    <section id="hero" className="chapter chapter--opening" data-title="Top">
      {data.kicker && <p className="eyebrow">{data.kicker}</p>}
      <h1>
        {headingLead}
        {data.headingAccent && (
          <>
            {" "}
            <em>{data.headingAccent}</em>
          </>
        )}
      </h1>
      <p className="lede">{lede}</p>
      {data.ctaHref && data.ctaLabel && (
        <a className="opening__door" href={data.ctaHref}>
          {data.ctaLabel}
        </a>
      )}
    </section>
  );
}

// The hero's authored copy, edited as an ordinary markdown section and spliced
// over the live data by the content overlay. The same fields as before, so the
// section's content file is unchanged.
const openingCopyFormatter = new StructuredContentFormatter(
  proximityMapCopySchema,
  {
    title: "Network",
    mappings: [
      { key: "headingLevel", label: "Heading Level", type: "string" },
      { key: "kicker", label: "Kicker", type: "string" },
      { key: "headingLead", label: "Heading Lead", type: "string" },
      { key: "headingAccent", label: "Heading Accent", type: "string" },
      { key: "lede", label: "Lede", type: "string" },
      { key: "ctaLabel", label: "Cta Label", type: "string" },
      { key: "ctaHref", label: "Cta Href", type: "string" },
    ],
  },
);

export const openingTemplate: Template = createTemplate({
  name: "opening",
  description:
    "The homepage opening: the authored words over the live network, with the door",
  schema: openingSchema,
  dataSourceId: "rizom:opening",
  overlayFormatter: openingCopyFormatter,
  requiredPermission: "public",
  layout: { component: Opening },
});
