/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { KnowledgeMapTemplate } from "../src/knowledge-map-template";
import type { KnowledgeMapTemplateData } from "../src/knowledge-map-template";
import { getKnowledgeMapTemplate } from "../src/knowledge-map-template";
import { topicSourceTypesContract } from "@brains/contracts";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  createMockShell,
  createServicePluginContext,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import knowledgeMapPackage from "../src";

/* The knowledge-map site template. The proof
   section — authored copy on the left, the live map on the right, honest
   counts and proof links in the foot. Copy is overlay-authored like the
   proximity hero; the map payload comes from the datasource. */

const data: KnowledgeMapTemplateData = {
  cap: null,
  headingLead: null,
  headingAccent: null,
  intro: null,
  primaryCta: null,
  secondaryCta: null,
  proofLinks: null,
  zones: [
    {
      id: "future-of-work",
      name: "Future of Work",
      x: 0.3,
      y: 0.3,
      memberIds: ["play-essay"],
    },
  ],
  points: [
    {
      id: "play-essay",
      entityType: "post",
      title: "The Future of Work is Play",
      kind: "published",
      x: 0.35,
      y: 0.35,
      zoneId: "future-of-work",
    },
  ],
  counts: { entities: 2, topics: 1 },
};

describe("KnowledgeMapTemplate", () => {
  test("renders the proof section with defaults when no copy is authored", () => {
    const html = render(<KnowledgeMapTemplate {...data} />);

    // defaults are brain-agnostic — the plugin ships to every brain, so no
    // site-specific routes or repos may appear here
    expect(html).toContain("The corpus");
    expect(html).toContain("What this brain");
    expect(html).not.toContain("github.com");
    expect(html).toContain("kmap--site");
    expect(html).toContain("Future of Work · 1");
    // honest counts in the foot
    expect(html).toContain(">2</b> entities");
    expect(html).toContain(">1</b> topics");
    // proof links fold the alive-line in
    expect(html).toContain('href="/dashboard"');
  });

  test("authored copy replaces the defaults wholesale", () => {
    const authored: KnowledgeMapTemplateData = {
      ...data,
      cap: "Proof",
      headingLead: "The corpus",
      headingAccent: "as a sky",
      intro: "Custom intro.",
      primaryCta: { label: "Go →", href: "/go" },
      secondaryCta: { label: "Source", href: "https://example.com" },
      proofLinks: [{ label: "card", href: "/card" }],
    };
    const html = render(<KnowledgeMapTemplate {...authored} />);
    expect(html).toContain("The corpus");
    expect(html).toContain("Custom intro.");
    expect(html).toContain('href="/go"');
    expect(html).toContain('href="/card"');
    expect(html).not.toContain("waiting to be filed");
  });
});

describe("knowledge-map template registration", () => {
  test("registers with the datasource and a round-tripping overlay formatter", () => {
    const template = getKnowledgeMapTemplate();
    expect(template.dataSourceId).toBe("knowledge-map:knowledge-map");
    expect(template.requiredPermission).toBe("public");
    expect(template.schema.safeParse(data).success).toBe(true);

    const copy = {
      cap: "It starts with you",
      headingLead: "This site is",
      headingAccent: "a brain",
      intro: "It runs the platform it describes.",
      primaryCta: { label: "Start Building →", href: "/brain#quickstart" },
      secondaryCta: {
        label: "View on GitHub",
        href: "https://github.com/rizom-ai",
      },
      proofLinks: [
        { label: "talk to it", href: "/chat" },
        { label: "agent card", href: "/.well-known/agent-card.json" },
      ],
    };
    const markdown = template.overlayFormatter?.format(copy) ?? "";
    expect(markdown).toContain("## Cap");
    expect(markdown).toContain("## Heading Lead");
    expect(markdown).toContain("### Link 1");
    expect(template.overlayFormatter?.parse(markdown)).toMatchObject(copy);
  });

  test("installs the template and its data source under the knowledge map's id", async () => {
    const shell = createMockShell();
    Object.assign(shell.getEntityService(), {
      projectSemanticSpace: async () => ({ points: [] }),
    });
    createServicePluginContext(shell, "topics").messaging.answer(
      topicSourceTypesContract,
      async () => ({ types: [] }),
    );
    const [plugin] = instantiatePluginPackageDefinition(
      knowledgeMapPackage,
      {},
      { name: "@brains/knowledge-map", version: "0.0.0-test" },
      { pluginId: "knowledge-map" },
    );
    if (!plugin) throw new Error("The knowledge map installs no plugin");
    await plugin.register(shell);

    expect(
      shell.getTemplates().get("knowledge-map:knowledge-map")?.dataSourceId,
    ).toBe("knowledge-map:knowledge-map");
    const source = shell
      .getDataSourceRegistry()
      .get("knowledge-map:knowledge-map");
    if (!source?.fetch) throw new Error("No knowledge map data source");
    // An empty corpus is an empty map, validated against the caller's schema.
    expect(
      await source.fetch(
        {},
        z.object({ counts: z.object({ entities: z.number() }) }),
        { entityService: shell.getEntityService() },
      ),
    ).toEqual({ counts: { entities: 0 } });
  });
});

describe("KnowledgeMapTemplate label colors", () => {
  test("maps the label tokens to the site's text colors and page ground", () => {
    const html = render(<KnowledgeMapTemplate {...data} />);
    expect(html).toContain("--console-text-dim: var(--color-text-muted)");
    expect(html).toContain(
      "--console-secondary-text: var(--color-secondary-text)",
    );
    expect(html).toContain("--console-bg-deep: var(--color-bg)");
  });
});
