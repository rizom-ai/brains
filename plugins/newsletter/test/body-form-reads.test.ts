import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type { DataSource } from "@brains/plugins";
import { generateMarkdownWithFrontmatter } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import type { Newsletter } from "../src/entity/schemas/newsletter";
import { newsletterDetailSchema } from "../src/entity/templates/newsletter-detail";
import { newsletterListSchema } from "../src/entity/templates/newsletter-list";
import { createNewsletterEntityPlugin } from "./newsletter-plugins";

/**
 * An issue read in the body form: its content is text, whatever it opens
 * with. Nothing a body opens with is read as the issue's header.
 */
const CASES: [string, string][] = [
  ...BODY_OPENING_BLOCK_CASES,
  // A block an issue's own header would hold, quoted at the top of an
  // issue about writing one.
  [
    "a block naming a subject and a status",
    "---\nsubject: Example\nstatus: draft\n---\n\nText under an example.",
  ],
];

describe.each(CASES)("an issue body that opens with %s", (_name, body) => {
  async function source(): Promise<{
    fetch: NonNullable<DataSource["fetch"]>;
    context: {
      entityService: ReturnType<
        ReturnType<typeof createMockShell>["getEntityService"]
      >;
    };
  }> {
    const shell = createMockShell();
    await createNewsletterEntityPlugin().register(shell);
    const metadata = { subject: "The issue", status: "published" as const };
    // Stored as the declared type stores an issue: its header, then its body.
    shell.addEntities([
      createTestEntity<Newsletter>("newsletter", {
        id: "nl-1",
        content: generateMarkdownWithFrontmatter(body, metadata),
        metadata,
      }),
    ]);
    const registered = shell.getDataSourceRegistry().get("newsletter:entities");
    const fetch = registered?.fetch?.bind(registered);
    if (!fetch) throw new Error("newsletter:entities is not registered");
    return { fetch, context: { entityService: shell.getEntityService() } };
  }

  it("is the text the issue's page shows", async () => {
    const { fetch, context } = await source();
    const detail = await fetch(
      { entityType: "newsletter", query: { id: "nl-1" } },
      newsletterDetailSchema,
      context,
    );
    expect(detail.content).toBe(body);
  });

  it("is the text the list's excerpt is cut from", async () => {
    const { fetch, context } = await source();
    const list = await fetch(
      { entityType: "newsletter" },
      newsletterListSchema,
      context,
    );
    expect(list.newsletters[0]?.excerpt).toBe(body);
  });
});
