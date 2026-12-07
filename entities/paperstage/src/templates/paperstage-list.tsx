import type { JSX } from "react";
import { Card, CardMetadata, CardTitle, formatDate } from "@rizom/brain-ui";
import { z } from "@brains/sdk/entities";

// Each item as the data source lists it, with the link fields the site
// builder adds to every entity it renders.
const itemSchema = z.object({
  id: z.string(),
  created: z.string(),
  url: z.string().optional(),
  metadata: z.object({
    title: z.string(),
    description: z.string().nullable(),
    publishedAt: z.string().nullable(),
    event: z.string().nullable(),
  }),
});
const listPropsSchema = z.object({ paperstage: z.array(itemSchema) });

/** The list of paperstages: title, occasion and date, each linked to its page. */
export function PaperstageList(props: unknown): JSX.Element {
  const parsed = listPropsSchema.safeParse(props);
  const items = parsed.success ? parsed.data.paperstage : [];
  return (
    <div
      style={{ maxWidth: "1100px", margin: "0 auto", padding: "4rem 1.5rem" }}
    >
      <h1 style={{ marginBottom: "2rem" }}>Presentations</h1>
      {items.length === 0 ? (
        <p>No presentations yet.</p>
      ) : (
        <div style={{ display: "grid", gap: "1.5rem" }}>
          {items.map((item) => (
            <Card key={item.id} href={item.url}>
              <CardTitle {...(item.url !== undefined && { href: item.url })}>
                {item.metadata.title}
              </CardTitle>
              {item.metadata.description !== null && (
                <p>{item.metadata.description}</p>
              )}
              <CardMetadata>
                {[
                  item.metadata.event,
                  formatDate(item.metadata.publishedAt ?? item.created),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </CardMetadata>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
