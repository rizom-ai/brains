import { beforeEach, describe, expect, it, mock } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { createCaseStudyPrintableProvider } from "../../src/attachments/printable-provider";
import type { CaseStudy } from "../../src/schemas/case-study";
import {
  portfolioPlugin,
  type PortfolioEntityPlugin,
} from "../portfolio-plugin";

const sampleCaseStudy: CaseStudy = {
  id: "project-1",
  entityType: "case-study",
  visibility: "public",
  contentHash: "project-hash",
  created: "2024-01-01T00:00:00Z",
  updated: "2024-01-01T00:00:00Z",
  // As a declared project reads back: its sections, its frontmatter its
  // metadata.
  content: `## Context

City teams needed a shared view of maintenance patterns.

## Problem

Signals were spread across disconnected systems.

## Solution

We built a lightweight knowledge interface.

## Outcome

Teams spotted patterns earlier.
`,
  metadata: {
    title: "Civic Signals",
    slug: "civic-signals",
    authoredSlug: true,
    status: "published",
    publishedAt: "2024-02-01T00:00:00.000Z",
    description:
      "A civic data project for surfacing slow infrastructure signals.",
    year: 2024,
    url: "https://example.com/projects/civic-signals",
  },
};

describe("Project printable attachment provider", () => {
  beforeEach(() => {});

  it("registers a project printable attachment provider", async () => {
    const harness = createPluginHarness<PortfolioEntityPlugin>();
    await harness.installPlugin(portfolioPlugin());

    const context = harness.getEntityContext("test");
    expect(context.attachments.hasProvider("case-study", "printable")).toBe(
      true,
    );
    expect(
      context.views.hasRenderer("portfolio:case-study-printable", "pdf"),
    ).toBe(true);
  });

  it("resolves a project into a printable PDF attachment", async () => {
    const renderPdf = mock(async (url: string) => {
      expect(url).toContain("/_media/printable/case-study/project-1/");
      const html = await (await fetch(url)).text();
      expect(html).toContain("Civic Signals");
      expect(html).toContain("City teams needed a shared view");
      expect(html).toContain("https://example.com/projects/civic-signals");
      return Buffer.from("%PDF-project-printable");
    });
    const harness = createPluginHarness<PortfolioEntityPlugin>();
    await harness.installPlugin(portfolioPlugin());
    await harness.getEntityService().createEntity({ entity: sampleCaseStudy });

    const provider = createCaseStudyPrintableProvider(
      {
        entityService: harness.getEntityService(),
        themeCSS: "",
        identity: harness.getEntityContext("test").identity,
        views: harness.getEntityContext("test").views,
        domain: "example.com",
      },
      { renderPdf },
    );

    const attachment = await provider.resolve({
      sourceEntityType: "case-study",
      sourceEntityId: "project-1",
      attachmentType: "printable",
    });

    expect(renderPdf).toHaveBeenCalled();
    expect(attachment).toEqual({
      type: "document",
      data: Buffer.from("%PDF-project-printable"),
      mimeType: "application/pdf",
      filename: "civic-signals-printable.pdf",
    });
  });
});
