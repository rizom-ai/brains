import { describe, expect, it } from "bun:test";
import {
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type AnyEntityDefinition,
} from "../src";
import { readerViewOf } from "../src/service/entity-reader";

const content = createTestEntityAdapter("refined-note", { hasBody: true });
const record = createTestEntity("refined-note", {
  id: "pilot",
  content:
    "---\ntitle: Pilot\nsource: note/private-source\n---\n\n# Findings\n\nSix teams stayed.",
  metadata: { title: "Pilot", source: "note/private-source" },
});

describe("readerViewOf", () => {
  it("reads ordinary content as its title and own body, never its frontmatter", () => {
    expect(
      readerViewOf({
        adapter: content,
        config: {},
        entity: record,
        title: "Pilot",
      }),
    ).toEqual({ title: "Pilot", body: "# Findings\n\nSix teams stayed." });
  });

  it("reads a bodyless type as its title alone", () => {
    const adapter = createTestEntityAdapter("card", { hasBody: false });
    expect(
      readerViewOf({ adapter, config: {}, entity: record, title: "Pilot" }),
    ).toEqual({ title: "Pilot" });
  });

  it("reads an asset-backed type as its own stored file, not its reference", () => {
    expect(
      readerViewOf({
        adapter: content,
        config: { binaryStorage: "asset" },
        entity: { ...record, content: "asset://sha256/abc" },
        title: "Budget",
      }),
    ).toEqual({ title: "Budget", file: true });
  });

  it("never reads a system type or one that declares itself excluded", () => {
    expect(
      readerViewOf({
        adapter: content,
        config: { classification: "system" },
        entity: record,
        title: "Pilot",
      }),
    ).toBeUndefined();
    const excluded = Object.assign(
      createTestEntityAdapter("summary", { hasBody: true }),
      { reader: { exclude: "Distilled from private conversations." } },
    );
    expect(
      readerViewOf({
        adapter: excluded,
        config: {},
        entity: record,
        title: "Pilot",
      }),
    ).toBeUndefined();
  });

  it("reads malformed frontmatter as its title alone, never its raw text", () => {
    expect(
      readerViewOf({
        adapter: content,
        config: {},
        entity: { content: "---\ntags: [unclosed\n---\n\nHidden body" },
        title: "Pilot",
      }),
    ).toEqual({ title: "Pilot" });
  });

  it("leaves the title out rather than falling back to the record's id", () => {
    expect(
      readerViewOf({
        adapter: content,
        config: {},
        entity: record,
        title: undefined,
      }),
    ).toEqual({ body: "# Findings\n\nSix teams stayed." });
  });
});

async function install(
  entities: readonly AnyEntityDefinition[],
): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({
    logger: createSilentLogger("entity-reader"),
  });
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "memory", entities }),
    {},
    { name: "@fixture/memory", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

describe("a declared reader", () => {
  it("hands an excluded type's reason to its adapter", async () => {
    const harness = await install([
      defineEntity({
        type: "summary",
        purpose: "A summary of a conversation.",
        metadata: z.object({}),
        reader: { exclude: "Distilled from private conversations." },
      }),
    ]);
    try {
      expect(harness.getEntityRegistry().getAdapter("summary").reader).toEqual({
        exclude: "Distilled from private conversations.",
      });
    } finally {
      await harness.reset();
    }
  });

  it("refuses an exclusion without a reason", () => {
    expect(() =>
      defineEntity({
        type: "summary",
        purpose: "A summary of a conversation.",
        metadata: z.object({}),
        reader: { exclude: " " },
      }),
    ).toThrow('Entity "summary" is excluded from sharing without a reason');
  });
});
