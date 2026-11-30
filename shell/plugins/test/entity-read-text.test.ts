import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type AnyEntityDefinition,
} from "../src";

/** A file type found by its text, unless it is a view of another record. */
const file = defineEntity({
  type: "file",
  purpose: "A stored file.",
  metadata: z.object({ origin: z.enum(["uploaded", "rendered"]).optional() }),
  // An old record named its origin "upload".
  metadataFrom: (stored) =>
    isPlainRecord(stored) && stored["origin"] === "upload"
      ? { ...stored, origin: "uploaded" }
      : stored,
  config: { binaryStorage: "asset" },
  readText: {
    appliesTo: (metadata) => metadata.origin !== "rendered",
    read: async (bytes) => ({
      status: "read",
      text: new TextDecoder().decode(bytes),
      unit: "page",
      read: 1,
      total: 1,
    }),
  },
});

async function install(
  entities: readonly AnyEntityDefinition[],
): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({
    logger: createSilentLogger("entity-read-text"),
  });
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "files", entities }),
    {},
    { name: "@fixture/files", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

describe("a type found by its file's text", () => {
  it("hands the entity service its reader", async () => {
    const harness = await install([file]);
    try {
      const reader = harness.getEntityRegistry().getAdapter("file").readText;
      expect(
        await reader?.read(new TextEncoder().encode("Tide tables")),
      ).toEqual({
        status: "read",
        text: "Tide tables",
        unit: "page",
        read: 1,
        total: 1,
      });
    } finally {
      await harness.reset();
    }
  });

  it("judges which records are read by their current metadata", async () => {
    const harness = await install([file]);
    try {
      const reader = harness.getEntityRegistry().getAdapter("file").readText;
      expect(reader?.appliesTo({ origin: "uploaded" })).toBe(true);
      expect(reader?.appliesTo({ origin: "upload" })).toBe(true);
      expect(reader?.appliesTo({})).toBe(true);
      expect(reader?.appliesTo({ origin: "rendered" })).toBe(false);
      expect(reader?.appliesTo({ origin: 3 })).toBe(false);
    } finally {
      await harness.reset();
    }
  });

  it("leaves a type that reads no file without a reader", async () => {
    const harness = await install([
      defineEntity({
        type: "memo",
        purpose: "A memo.",
        metadata: z.object({}),
      }),
    ]);
    try {
      expect(
        harness.getEntityRegistry().getAdapter("memo").readText,
      ).toBeUndefined();
    } finally {
      await harness.reset();
    }
  });

  it("is refused on a type that stores no file", () => {
    expect(() =>
      defineEntity({
        type: "memo",
        purpose: "A memo.",
        metadata: z.object({}),
        readText: {
          read: async () => ({ status: "no-text", unit: "page", total: 0 }),
        },
      }),
    ).toThrow(
      'Entity "memo" reads text from its file, which only an asset-backed type stores',
    );
  });
});
