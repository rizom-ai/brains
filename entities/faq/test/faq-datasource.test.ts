import { beforeEach, describe, expect, it } from "bun:test";
import { publishedQuestionsContract } from "@brains/contracts";
import { randomUUID } from "node:crypto";
import type { ContentVisibility, EntityPluginContext } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import {
  faqDocument,
  faqMetadata,
  faqSectionSchema,
  fetchFaqSection,
  loadPublicFaqs,
  type FaqFrontmatter,
  type FaqStatus,
} from "../src";
import { createFaqPlugins } from "./faq-plugins";

describe("FaqDataSource", () => {
  let context: EntityPluginContext;
  let harness: ReturnType<typeof createPluginHarness>;

  async function seed(
    id: string,
    status: FaqStatus,
    visibility: ContentVisibility,
    asked: number,
    { rank, created }: { rank?: number; created?: string } = {},
  ): Promise<void> {
    const frontmatter: FaqFrontmatter = {
      question: `Question ${id}?`,
      status,
      asked,
      ...(rank !== undefined && { rank }),
    };
    await context.entityService.createEntity({
      entity: {
        id,
        entityType: "faq",
        content: faqDocument(frontmatter, `Answer **${id}**.`),
        visibility,
        metadata: faqMetadata(frontmatter),
        ...(created !== undefined && { created }),
      },
      options: { contentForm: "document" },
    });
  }

  beforeEach(async () => {
    harness = createPluginHarness({
      dataDir: `/tmp/test-faq-datasource-${randomUUID()}`,
    });
    for (const plugin of createFaqPlugins())
      await harness.installPlugin(plugin);
    context = harness.getEntityContext("faq");
    await seed("once", "published", "public", 1);
    await seed("thrice", "published", "public", 3);
    await seed("draft", "draft", "public", 2);
    await seed("private", "published", "restricted", 4);
  });

  it("answers the dashboard with ranked published questions, never drafts or private entries", async () => {
    const reply = await harness.getMockShell().getMessageBus().send({
      type: publishedQuestionsContract.name,
      sender: "dashboard",
      payload: {},
    });
    expect(reply).toEqual({
      success: true,
      data: {
        faqs: [
          {
            id: "thrice",
            question: "Question thrice?",
            answer: "Answer **thrice**.",
            sources: [],
          },
          {
            id: "once",
            question: "Question once?",
            answer: "Answer **once**.",
            sources: [],
          },
        ],
      },
    });
  });

  function fetch(publishedOnly: boolean): Promise<unknown> {
    return fetchFaqSection(
      { query: {} },
      { entityService: context.entityService, publishedOnly },
    ).then((section) => faqSectionSchema.parse(section));
  }

  it("lists only public FAQs, unranked ones most asked first, as question and answer", async () => {
    expect(await fetch(false)).toEqual({
      faqs: [
        {
          id: "thrice",
          question: "Question thrice?",
          answer: "Answer **thrice**.",
          asked: 3,
          sources: [],
        },
        {
          id: "draft",
          question: "Question draft?",
          answer: "Answer **draft**.",
          asked: 2,
          sources: [],
        },
        {
          id: "once",
          question: "Question once?",
          answer: "Answer **once**.",
          asked: 1,
          sources: [],
        },
      ],
    });
  });

  it("puts the owner's ranked FAQs first, in rank order", async () => {
    await seed("second", "published", "public", 1, { rank: 2 });
    await seed("first", "published", "public", 1, { rank: 1 });

    const section = faqSectionSchema.parse(await fetch(true));

    expect(section.faqs.map((faq) => faq.id)).toEqual([
      "first",
      "second",
      "thrice",
      "once",
    ]);
  });

  it("orders unranked FAQs asked equally newest first", async () => {
    // Alphabetically after "once", but asked since.
    await seed("zeta", "published", "public", 1, {
      created: new Date(Date.now() + 60_000).toISOString(),
    });

    const section = faqSectionSchema.parse(await fetch(true));

    expect(section.faqs.map((faq) => faq.id)).toEqual([
      "thrice",
      "zeta",
      "once",
    ]);
  });

  it("shows only published FAQs to a published-only build", async () => {
    const section = faqSectionSchema.parse(await fetch(true));

    expect(section.faqs.map((faq) => faq.id)).toEqual(["thrice", "once"]);
  });

  // One FAQ whose body does not read must not take the page with it: a
  // homepage that shows FAQs beside its opening rendered empty for one.
  it("leaves out a FAQ whose body does not read, and serves the others", async () => {
    const listed = await context.entityService.listEntities({
      entityType: "faq",
      options: { filter: { visibility: "public" } },
    });
    const first = listed[0];
    if (!first) throw new Error("No FAQ seeded");
    const unreadable = {
      ...first,
      id: "unreadable",
      content:
        "---\nquestion: Unreadable?\nstatus: published\nasked: 99\n---\n## Answer\n\nA\n\n## Bogus\n\nx\n",
    };
    const section = await fetchFaqSection(
      { query: {} },
      {
        entityService: {
          ...context.entityService,
          listEntities: async () => [unreadable, ...listed],
        },
        publishedOnly: false,
      },
    );
    expect(section.faqs.map(({ id }) => id)).not.toContain("unreadable");
    expect(section.faqs.length).toBe(listed.length);
  });

  it("serves only the answer, never the alternative answers below it", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "with-alternatives",
        entityType: "faq",
        content: faqDocument(
          {
            question: "Question with alternatives?",
            status: "published",
            asked: 9,
          },
          "The chosen answer.",
          [{ answer: "An unreviewed alternative." }],
        ),
        visibility: "public",
        metadata: {
          question: "Question with alternatives?",
          status: "published",
          asked: 9,
        },
      },
      options: { contentForm: "document" },
    });

    const section = faqSectionSchema.parse(await fetch(true));

    expect(section.faqs[0]).toMatchObject({
      id: "with-alternatives",
      answer: "The chosen answer.",
    });
    expect(JSON.stringify(section)).not.toContain("unreviewed alternative");
  });

  it("carries the sources a FAQ kept, so a page can show whose memory answered", async () => {
    const frontmatter: FaqFrontmatter = {
      question: "How does Rizom keep memory?",
      status: "published",
      asked: 5,
    };
    await context.entityService.createEntity({
      entity: {
        id: "sourced",
        entityType: "faq",
        content: faqDocument(
          frontmatter,
          "In their brains.",
          [],
          [
            {
              id: "post:handoffs",
              title: "Handoffs between teams",
              url: "https://becca.rizom.ai/essays/handoffs",
              brain: { name: "Becca", url: "https://becca.rizom.ai/" },
            },
          ],
        ),
        visibility: "public",
        metadata: faqMetadata(frontmatter),
      },
      options: { contentForm: "document" },
    });
    const section = faqSectionSchema.parse(await fetch(true));
    const sourced = section.faqs.find((faq) => faq.id === "sourced");
    expect(sourced?.sources).toEqual([
      {
        id: "post:handoffs",
        title: "Handoffs between teams",
        url: "https://becca.rizom.ai/essays/handoffs",
        brain: { name: "Becca", url: "https://becca.rizom.ai/" },
      },
    ]);
    expect(section.faqs.find((faq) => faq.id === "once")?.sources).toEqual([]);
  });

  // A site shows the first FAQs beside its other content.
  it("loads the first public FAQs for a site, up to a limit", async () => {
    const preview = await loadPublicFaqs(
      { entityService: context.entityService, publishedOnly: false },
      2,
    );
    expect(preview.map((faq) => faq.id)).toEqual(["thrice", "draft"]);
    const production = await loadPublicFaqs(
      { entityService: context.entityService, publishedOnly: true },
      6,
    );
    expect(production.map((faq) => faq.id)).toEqual(["thrice", "once"]);
  });

  it("loads none where the brain does not capture FAQs", async () => {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-faq-none-${randomUUID()}`,
    });
    expect(
      await loadPublicFaqs(
        { entityService: harness.getEntityService(), publishedOnly: true },
        6,
      ),
    ).toEqual([]);
  });
});
