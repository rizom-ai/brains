import { describe, expect, it } from "bun:test";
import type { Tool, ToolContext } from "@brains/mcp-service";
import type { BaseEntity } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import {
  MAX_SEARCH_CONTENT_CHARS,
  matchingPassages,
  matchingSections,
} from "../../src/system/search-excerpt";
import { createMockSystemServices } from "./mock-services";

const resultSchema = z.object({
  entity: z.looseObject({ id: z.string(), content: z.string().optional() }),
  excerpt: z.string(),
  excerpted: z.literal(true).optional(),
});
const searchReplySchema = z.object({
  success: z.literal(true),
  data: z.object({ results: z.array(resultSchema) }),
});

const filler = (topic: string, sentences: number): string =>
  Array.from(
    { length: sentences },
    (_, index) =>
      `Paragraph ${index + 1} about ${topic} goes on at some length so the section is long enough to matter.`,
  ).join("\n\n");

const interfaceDoc = [
  "# Interface Setup",
  "",
  "Interfaces are how users and tools talk to a running brain.",
  "",
  "## Webserver",
  "",
  filler("serving the site", 12),
  "",
  "## MCP",
  "",
  "MCP connects clients to the brain.",
  "",
  "### MCP tool modes",
  "",
  "The basic mode is the default and exposes chat and confirm. Debug mode exposes raw tools for operator inspection.",
  "",
  "```yaml",
  "# not a heading: a comment in a fenced block",
  "mode: debug",
  "```",
  "",
  "## Discord adapter",
  "",
  filler("chat platforms", 12),
  "",
  "## A2A",
  "",
  filler("peer agents", 12),
].join("\n");

function doc(id: string, body: string): BaseEntity {
  return {
    id,
    entityType: "doc",
    content: `---\ntitle: ${id}\n---\n${body}`,
    contentHash: `hash-${id}`,
    visibility: "public",
    metadata: { title: id },
    created: "2026-05-01T00:00:00.000Z",
    updated: "2026-05-01T00:00:00.000Z",
  };
}

const context: ToolContext = {
  interfaceType: "test",
  actor: { kind: "user", userId: "test" },
  userPermissionLevel: "admin",
};

async function search(
  entities: BaseEntity[],
  query: string,
): Promise<z.output<typeof resultSchema>[]> {
  const services = createMockSystemServices();
  services.addEntities(entities);
  const tool: Tool | undefined = createSystemTools(services).find(
    (candidate) => candidate.name === "system_search",
  );
  if (!tool) throw new Error("system_search not found");
  const raw = await tool.handler({ query, scope: { kind: "all" } }, context);
  return searchReplySchema.parse(raw).data.results;
}

describe("system_search on long content", () => {
  it("returns a long entity's sections that match the query, not its whole text", async () => {
    expect(interfaceDoc.length).toBeGreaterThan(MAX_SEARCH_CONTENT_CHARS);

    const [result] = await search(
      [doc("interface-setup", interfaceDoc)],
      "What MCP tool modes does a brain support?",
    );

    expect(result?.entity.content).toBeUndefined();
    expect(result?.excerpted).toBe(true);
    expect(result?.excerpt).toContain("### MCP tool modes");
    expect(result?.excerpt).toContain("Debug mode exposes raw tools");
    expect(result?.excerpt).toContain("mode: debug");
    expect(result?.excerpt).not.toContain("about peer agents");
    expect(result?.excerpt.length).toBeLessThanOrEqual(
      MAX_SEARCH_CONTENT_CHARS,
    );
  });

  it("includes the matching evidence deep inside one long section", async () => {
    const body = [
      "# Workshop handover",
      filler("cleaning", 50),
      "The projector lamp order reference is VEL-7319-Q.",
      filler("repairs", 50),
    ].join("\n\n");
    const [result] = await search([doc("workshop", body)], "projector lamp");
    expect(result?.excerpted).toBe(true);
    expect(result?.entity.content).toBeUndefined();
    expect(result?.excerpt).toContain("# Workshop handover");
    expect(result?.excerpt).toContain(
      "The projector lamp order reference is VEL-7319-Q.",
    );
    expect(result?.excerpt.length).toBeLessThanOrEqual(
      MAX_SEARCH_CONTENT_CHARS,
    );
  });

  // A declared type's read hands back its body alone: whatever the body
  // opens with is text, never a header to cut from the excerpt.
  it.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "excerpts a long body that opens with %s from its opening",
    async (_case, opening) => {
      const services = createMockSystemServices();
      const adapterOf = services.entityRegistry.getAdapter.bind(
        services.entityRegistry,
      );
      Object.assign(services.entityRegistry, {
        getAdapter: (type: string) =>
          type === "doc"
            ? { ...adapterOf(type), metadataFromFrontmatter: true }
            : adapterOf(type),
      });
      services.addEntities([
        { ...doc("opening", ""), content: `${opening}\n\n${interfaceDoc}` },
      ]);
      const tool = createSystemTools(services).find(
        (candidate) => candidate.name === "system_search",
      );
      if (!tool) throw new Error("system_search not found");
      const [result] = searchReplySchema.parse(
        await tool.handler({ query: "zebra", scope: { kind: "all" } }, context),
      ).data.results;

      expect(result?.excerpted).toBe(true);
      expect(result?.excerpt.startsWith(opening)).toBe(true);
    },
  );

  it("keeps a short entity's whole content", async () => {
    const body = "# Short\n\nA short doc about MCP tool modes.";
    const [result] = await search([doc("short", body)], "MCP tool modes");

    expect(result?.entity.content).toBe(`---\ntitle: short\n---\n${body}`);
    expect(result?.excerpted).toBeUndefined();
  });
});

describe("matchingSections", () => {
  it("keeps the sections in document order, marking the gaps between them", () => {
    const body = [
      "## Alpha modes",
      "",
      "Alpha text.",
      "",
      "## Beta",
      "",
      filler("nothing relevant", 40),
      "",
      "## Gamma modes",
      "",
      "Gamma text.",
    ].join("\n");

    expect(matchingSections(body, "modes", 200)).toBe(
      "## Alpha modes\n\nAlpha text.\n\n…\n\n## Gamma modes\n\nGamma text.",
    );
  });

  it("does not split at a heading-like line inside a fenced block", () => {
    const body = [
      "## Setup modes",
      "",
      "```bash",
      "# set the key in .env",
      "```",
      "",
      "## Other",
      "",
      filler("unrelated", 40),
    ].join("\n");

    expect(matchingSections(body, "setup modes", 200)).toBe(
      "## Setup modes\n\n```bash\n# set the key in .env\n```",
    );
  });

  it("starts from the beginning when no section matches", () => {
    const body = `${filler("one thing", 30)}\n\n## Next\n\n${filler("another", 30)}`;
    const excerpt = matchingSections(body, "zebra", 300);

    expect(excerpt.startsWith("Paragraph 1 about one thing")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(300);
  });

  it("keeps a heading and a late detail together within a local model's budget", () => {
    const body = `## Windmolen\n\n${filler("Windmolen", 30)}\n\nDe reservesleutel hangt onder de trap.`;
    const excerpt = matchingSections(body, "Windmolen reservesleutel", 800);
    expect(excerpt.startsWith("## Windmolen\n\n…\n\n")).toBe(true);
    expect(excerpt.endsWith("De reservesleutel hangt onder de trap.")).toBe(
      true,
    );
    expect(excerpt.length).toBeLessThanOrEqual(800);
  });

  it("prefers nearby distinct terms to a single repeated one, without losing the next sentence", () => {
    const body = [
      "Batteries for other equipment. ".repeat(45),
      "The hydrophone needs spare batteries. Do not use the old ones. Collect them from locker D-42.",
      "The charger is under repair. ".repeat(55),
    ].join(" ");
    const excerpt = matchingSections(body, "hydrophone batteries", 400);
    expect(excerpt).toContain(
      "The hydrophone needs spare batteries. Do not use the old ones. Collect them from locker D-42.",
    );
    expect(excerpt.startsWith("…")).toBe(true);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(400);
  });

  it("breaks a heading-score tie in favor of the section matching both terms", () => {
    const body = [
      "# Juniper recordings",
      "Send the log to the archivist.",
      "## Field equipment",
      filler("cables", 40),
      "Juniper hydrophone: collect it from locker D-42.",
    ].join("\n\n");
    const excerpt = matchingSections(body, "Juniper hydrophone", 800);
    expect(excerpt).toContain("## Field equipment");
    expect(excerpt).toContain(
      "Juniper hydrophone: collect it from locker D-42.",
    );
    expect(excerpt.length).toBeLessThanOrEqual(800);
  });

  it("keeps a late match in a list without spaces and never splits a surrogate pair", () => {
    const body = "🌿".repeat(800) + "\nFährhafen\n" + "🌲".repeat(800);
    const excerpt = matchingSections(body, "Fährhafen", 801);
    expect(excerpt).toContain("Fährhafen");
    expect(excerpt).not.toMatch(/[\uD800-\uDFFF]/u);
    expect(excerpt.length).toBeLessThanOrEqual(801);
  });

  it("cuts a matching section longer than the bound", () => {
    const body = `## Modes\n\n${filler("modes", 60)}`;
    const excerpt = matchingSections(body, "modes", 500);

    expect(excerpt.startsWith("## Modes")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(500);
    expect(excerpt.endsWith("…")).toBe(true);
  });
});

describe("matching passages of plain text", () => {
  it("finds a sentence deep inside a page read as one line", () => {
    const sentence = (topic: string, index: number): string =>
      `Sentence ${index} about ${topic} fills the page with words that do not match.`;
    const page = [
      ...Array.from({ length: 60 }, (_, index) => sentence("tides", index)),
      "The pilot station keeps the soundings log in the harbor office.",
      ...Array.from({ length: 60 }, (_, index) => sentence("weather", index)),
    ].join(" ");

    const excerpt = matchingPassages(page, "soundings log", 1_000);

    expect(excerpt.length).toBeLessThanOrEqual(1_000);
    expect(excerpt).toContain("pilot station keeps the soundings log");
  });

  it("finds the matching words in a single long sentence without punctuation", () => {
    const text =
      "standard items ".repeat(160) +
      "cañón del río: sector azul " +
      "more items ".repeat(140);
    const excerpt = matchingPassages(text, "CAÑÓN río", 800);
    expect(excerpt).toContain("cañón del río: sector azul");
    expect(excerpt.length).toBeLessThanOrEqual(800);
  });

  it("keeps an answer just past an artificial passage break with its subject", () => {
    for (const repeats of [55, 90]) {
      const text =
        "background ".repeat(repeats) +
        "Replacement lamp. Its code is TUL-82. " +
        "unrelated ".repeat(150) +
        "\n\nLamp maintenance: " +
        "background ".repeat(60);
      const excerpt = matchingPassages(text, "replacement lamp", 800);
      expect(excerpt).toContain("Replacement lamp. Its code is TUL-82.");
      expect(excerpt.length).toBeLessThanOrEqual(800);
    }
  });

  it("is the text's start when nothing matches", () => {
    const text = "word ".repeat(2_000).trim();

    expect(matchingPassages(text, "harbor", 500).startsWith("word")).toBe(true);
  });
});
