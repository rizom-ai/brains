import { afterEach, describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "../src";

/**
 * The harness's store follows the real store's form rule: a write that
 * hands in a body is never read for a header, whatever the body opens
 * with, so it reads back as written.
 */

const memo = defineEntity({
  type: "memo",
  purpose: "A memo.",
  metadata: z.object({ title: z.string().optional() }),
});

const BODIES: Record<string, string> = {
  "a block of fields": "---\nkey: value\n---\n\nText under an example.",
  "a block naming a title and a status":
    "---\ntitle: Example\nstatus: draft\n---\n\nText under an example.",
  "a rule, with a later rule and no YAML between":
    "---\n\nKey: value\nthen a line of prose\n\n---\n\nThe end.",
  "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
  "an empty block": "---\n---\n\nText under two rules.",
};

type Harness = ReturnType<typeof createPluginHarness>;

describe("the harness store reads a body write back as written", () => {
  const open: Harness[] = [];
  afterEach(async () => {
    await Promise.all(open.splice(0).map((harness) => harness.reset()));
  });

  async function install(): Promise<Harness> {
    const harness = createPluginHarness({
      logger: createSilentLogger("mock-entity-body-form"),
    });
    open.push(harness);
    for (const plugin of instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "memos", entities: [memo] }),
      {},
      { name: "@fixture/memos", version: "0.1.0" },
    )) {
      await harness.installPlugin(plugin);
    }
    return harness;
  }

  async function read(harness: Harness, id: string): Promise<string> {
    const entity = await harness
      .getEntityService()
      .getEntity({ entityType: "memo", id });
    if (!entity) throw new Error(`No memo ${id}`);
    return entity.content;
  }

  for (const [name, body] of Object.entries(BODIES)) {
    it(`keeps ${name} on a create`, async () => {
      const harness = await install();
      expect(harness.getEntityService().getEntityReadForm("memo")).toBe("body");
      const { entityId } = await harness.getEntityService().createEntity({
        entity: {
          id: "memo-1",
          entityType: "memo",
          content: body,
          metadata: { title: "Memo" },
        },
      });

      expect(await read(harness, entityId)).toBe(body);
    });

    it(`keeps ${name} on an update`, async () => {
      const harness = await install();
      const service = harness.getEntityService();
      await service.createEntity({
        entity: {
          id: "memo-1",
          entityType: "memo",
          content: "Plain text.",
          metadata: { title: "Memo" },
        },
      });
      const before = await service.getEntity({
        entityType: "memo",
        id: "memo-1",
      });
      if (!before) throw new Error("No memo");

      await service.updateEntity({ entity: { ...before, content: body } });

      expect(await read(harness, "memo-1")).toBe(body);
      expect(
        (await service.getEntity({ entityType: "memo", id: "memo-1" }))
          ?.metadata,
      ).toEqual({ title: "Memo" });
    });
  }

  it("still reads a document write's header", async () => {
    const harness = await install();
    const service = harness.getEntityService();
    await service.createEntity({
      entity: {
        id: "memo-1",
        entityType: "memo",
        content: "Plain text.",
        metadata: { title: "Memo" },
      },
    });
    const before = await service.getEntity({
      entityType: "memo",
      id: "memo-1",
    });
    if (!before) throw new Error("No memo");

    await service.updateEntity({
      entity: { ...before, content: "---\ntitle: Renamed\n---\nNew text." },
      options: { contentForm: "document" },
    });

    expect(await read(harness, "memo-1")).toBe("New text.");
  });
});
