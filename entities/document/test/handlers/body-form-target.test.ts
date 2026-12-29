import { beforeEach, describe, expect, it } from "bun:test";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import {
  createMockShell,
  createServicePluginContext,
  type MockShell,
  type ServicePluginContext,
} from "@brains/plugins/test";
import { createTestEntity } from "@brains/entity-service/test";
import {
  BODY_OPENING_BLOCK_CASES,
  createSilentLogger,
} from "@brains/test-utils";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { z } from "@brains/utils/zod";
import { createPdfDataUrl } from "../../src";
import { documentPlugin } from "../document-plugin";

/**
 * A target read in the body form: its documents are its metadata's, and
 * nothing its body opens with is read as its header.
 */
const card = defineEntity({
  type: "card",
  purpose: "A card a document is attached to.",
  metadata: z.object({
    title: z.string(),
    documents: z.array(z.object({ id: z.string() })).optional(),
  }),
});

const pdf = Buffer.from("%PDF-1.7\n%carousel");

describe("a document attached to a target whose body opens with a block", () => {
  let shell: MockShell;
  let context: ServicePluginContext;

  beforeEach(async () => {
    shell = createMockShell({ logger: createSilentLogger("document-body") });
    await documentPlugin({ renderPdf: async () => pdf }).register(shell);
    for (const plugin of instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "cards", entities: [card] }),
      {},
      { name: "@fixture/cards", version: "0.1.0" },
    )) {
      await plugin.register(shell);
    }
    context = createServicePluginContext(shell, "document");
  });

  /** The card as the store keeps it: its header above its body. */
  function storeCard(metadata: Record<string, unknown>, body: string): void {
    shell.addEntities([
      createTestEntity("card", {
        id: "card-1",
        content: generateMarkdown(metadata, body),
        metadata,
      }),
    ]);
  }

  async function generate(replace: boolean): Promise<unknown> {
    const handler = shell.getJobQueueService().getHandler("document:generate");
    if (!handler) throw new Error("document:generate is not registered");
    const reporter = CallbackProgressReporter.from(async () => undefined);
    if (!reporter) throw new Error("No progress reporter");
    return handler.process(
      handler.validateAndParse({
        renderUrl: "http://localhost/_media/carousel/deck-1",
        sourceEntityType: "deck",
        sourceEntityId: "deck-1",
        attachmentType: "carousel",
        dedupKey: replace ? "new-key" : "first-key",
        ...(replace && { replace: true }),
        targetEntityType: "card",
        targetEntityId: "card-1",
      }),
      "job-1",
      reporter,
      new AbortController().signal,
    );
  }

  async function documentsOfCard(): Promise<unknown> {
    const read = await context.entityService.getEntity({
      entityType: "card",
      id: "card-1",
    });
    return read?.metadata["documents"];
  }

  it.each(BODY_OPENING_BLOCK_CASES)(
    "attaches the document under a body that opens with %s",
    async (_name, body) => {
      storeCard({ title: "Card" }, body);

      expect(await generate(false)).toMatchObject({ success: true });

      const read = await context.entityService.getEntity({
        entityType: "card",
        id: "card-1",
      });
      expect(read?.content).toBe(body);
      expect(await documentsOfCard()).toHaveLength(1);
    },
  );

  it("replaces the card's own documents, not the ones a body block names", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "old-carousel",
        entityType: "document",
        content: createPdfDataUrl(pdf),
        metadata: {
          mimeType: "application/pdf",
          filename: "old.pdf",
          sourceEntityType: "deck",
          sourceEntityId: "deck-1",
          attachmentType: "carousel",
        },
      },
    });
    storeCard(
      { title: "Card", documents: [{ id: "old-carousel" }] },
      "---\ndocuments:\n  - id: unrelated-doc\n---\n\nText under an example.",
    );

    expect(await generate(true)).toMatchObject({ success: true });

    const documents = await documentsOfCard();
    expect(documents).toHaveLength(1);
    expect(documents).not.toContainEqual({ id: "old-carousel" });
  });
});
