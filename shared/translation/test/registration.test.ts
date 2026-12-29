import { describe, expect, it } from "bun:test";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { createTranslationPlugins } from "./translation-plugins";

const version = `---
title: 品牌測驗
steps:
  - id: one
    title: 你是誰
---
`;

describe("the translation package", () => {
  it("registers language versions as system entries out of search and the model's reach", async () => {
    const shell = createMockShell();
    await registerAll(shell, createTranslationPlugins());
    const registry = shell.getEntityRegistry();
    expect(registry.getAllEntityTypes()).toEqual(["translation"]);
    expect(registry.getEntityTypeConfig("translation")).toMatchObject({
      storage: "yaml",
      classification: "system",
      embeddable: false,
      fullTextSearchable: false,
      includeInBroadSearch: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
    expect(registry.getAdapter("translation").hasBody).toBe(false);
  });

  it("reads as the document it was written as, its texts its header", async () => {
    const shell = createMockShell();
    await registerAll(shell, createTranslationPlugins());
    const adapter = shell.getEntityRegistry().getAdapter("translation");
    const read = adapter.fromMarkdown(version);
    expect(read.content).toBe(version);
    expect(read.metadata).toEqual({});
  });

  it("refuses a version not named <type>:<entry>:<language>", async () => {
    const shell = createMockShell();
    await registerAll(shell, createTranslationPlugins());
    const validator = shell
      .getEntityRegistry()
      .getPersistValidator("translation");
    if (!validator) throw new Error("Missing persist validator");
    const entity = {
      id: "form:brand-test:zh-TW",
      entityType: "translation",
      visibility: "public" as const,
      content: version,
      contentHash: "x",
      created: "2026-12-02T10:00:00.000Z",
      updated: "2026-12-02T10:00:00.000Z",
      metadata: {},
    };
    expect(await validator(entity, { operation: "create" })).toBeUndefined();
    for (const id of ["brand-test", "form:brand-test", "form:brand-test:12"])
      await expect(
        validator({ ...entity, id }, { operation: "create" }),
      ).rejects.toThrow(/language version/);
  });
});
