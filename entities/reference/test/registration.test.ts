import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { referencePlugins } from "./reference-fixture";

async function installed(): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({});
  for (const plugin of referencePlugins()) await harness.installPlugin(plugin);
  return harness;
}

describe("the references' registered surface", () => {
  it("registers the reference type, bodiless and created from an address", async () => {
    const harness = await installed();
    const registry = harness.getEntityRegistry();

    const adapter = registry.getAdapter("reference");

    expect(adapter.purpose).toBe(
      "A pointer to an entity published on another brain: its title, summary, author and address, never its content.",
    );
    expect(adapter.getBodyTemplate()).toBe("");
    expect(registry.getCreateInterceptor("reference")).toBeDefined();
  });

  it("registers the capture job and exposes no tools", async () => {
    const harness = createPluginHarness({});
    const capabilities = await Promise.all(
      referencePlugins().map((plugin) => harness.installPlugin(plugin)),
    );

    expect(capabilities.flatMap(({ tools }) => tools)).toEqual([]);
    expect(
      harness
        .getMockShell()
        .getJobQueueService()
        .getRegisteredTypes()
        .filter((type) => type.includes("reference")),
    ).toEqual(["reference:capture"]);
  });

  it("registers the section template on its data source, and the daily recheck", async () => {
    const harness = await installed();

    expect(
      [...harness.getTemplates()]
        .filter(([name]) => name.startsWith("references:"))
        .map(([name, template]) => [name, template.dataSourceId ?? null]),
    ).toEqual([["references:list", "references:entities"]]);
    expect([...harness.getDataSources().keys()]).toContain(
      "references:entities",
    );
    expect(
      harness.getMockShell().getRecurringCheck("references:source-recheck")
        ?.cadence,
    ).toBe("daily");
  });

  it("stores a reference as frontmatter alone", async () => {
    const harness = await installed();
    const adapter = harness.getEntityRegistry().getAdapter("reference");

    const markdown = adapter.toMarkdown({
      id: "author-example-essay",
      entityType: "reference",
      content: "",
      created: "2026-11-25T00:00:00.000Z",
      updated: "2026-11-25T00:00:00.000Z",
      visibility: "public",
      contentHash: "hash",
      metadata: {
        status: "published",
        title: "An essay",
        author: "Ada Author",
        authorSite: "author.example",
        url: "https://author.example/essays/essay",
        publishedAt: "2026-05-02T09:00:00.000Z",
        sourceState: "active",
        sourceUri: "at://did:plc:author/ai.rizom.brain.post/essay",
        address: "@author.example/post/essay",
      },
    });

    expect(markdown).toBe(
      [
        "---",
        "status: published",
        "title: An essay",
        "author: Ada Author",
        "authorSite: author.example",
        "url: 'https://author.example/essays/essay'",
        "publishedAt: '2026-05-02T09:00:00.000Z'",
        "sourceState: active",
        "sourceUri: 'at://did:plc:author/ai.rizom.brain.post/essay'",
        "address: '@author.example/post/essay'",
        "---",
        "",
        "",
      ].join("\n"),
    );
    expect(adapter.fromMarkdown(markdown).metadata).toMatchObject({
      status: "published",
      sourceState: "active",
    });
  });
});

/** A reference as releases before one address stored it. */
function storedBefore(fields: Record<string, string>): string {
  return [
    "---",
    "status: published",
    "title: An essay",
    "author: Ada Author",
    "authorSite: author.example",
    "url: 'https://author.example/essays/essay'",
    "publishedAt: '2026-05-02T09:00:00.000Z'",
    "sourceState: active",
    "sourceUri: 'at://did:plc:author/ai.rizom.brain.post/essay'",
    ...Object.entries(fields).map(([key, value]) => `${key}: '${value}'`),
    "---",
    "",
    "",
  ].join("\n");
}

describe("a reference stored before one address", () => {
  it("reads its source as the address of the brain its did:web names", async () => {
    const harness = await installed();
    const adapter = harness.getEntityRegistry().getAdapter("reference");

    const read = adapter.fromMarkdown(
      storedBefore({
        sourceEntityType: "post",
        sourceEntityId: "essay",
        sourceBrain: "did:web:Brain.Example%3A8080",
      }),
    );

    expect(read.metadata).toMatchObject({
      address: "@brain.example:8080/post/essay",
    });
    expect(read.metadata).not.toHaveProperty("sourceBrain");
  });

  it("keeps a title-shaped source id distinct from the record key and URL", async () => {
    const harness = await installed();
    const adapter = harness.getEntityRegistry().getAdapter("reference");
    const read = adapter.fromMarkdown(
      storedBefore({
        sourceEntityType: "post",
        sourceEntityId: "Field Notes from May",
        sourceBrain: "did:web:author.example",
      }),
    );
    expect(read.metadata).toMatchObject({
      address: "@author.example/post/Field Notes from May",
      sourceUri: "at://did:plc:author/ai.rizom.brain.post/essay",
      url: "https://author.example/essays/essay",
    });
  });

  it("reads a brain named by another DID, or by none, from the page it links to", async () => {
    const harness = await installed();
    const adapter = harness.getEntityRegistry().getAdapter("reference");

    for (const sourceBrain of ["did:plc:author", undefined]) {
      const read = adapter.fromMarkdown(
        storedBefore({
          sourceEntityType: "post",
          sourceEntityId: "essay",
          ...(sourceBrain !== undefined && { sourceBrain }),
        }),
      );
      expect(read.metadata).toMatchObject({
        address: "@author.example/post/essay",
      });
    }
  });
});
