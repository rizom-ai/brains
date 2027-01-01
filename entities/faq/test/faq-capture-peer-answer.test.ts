import { expect, test } from "bun:test";
import type { BaseEntity } from "@brains/entity-service";
import { trackPeerContent } from "@brains/plugins";
import { createTestDirectory } from "@brains/test-utils";
import { openCaptureStorage } from "./helpers/capture-storage";
import { faqDocument, faqMetadata } from "../src/lib/faq-body";

/**
 * An answer another brain helped to write says so on the stored reply. The
 * job that captures it was queued by an event, so the reply is all that tells
 * it; the queue tracks each job, as `trackPeerContent` does here.
 */
test.each([
  ["by name", ["third.example"], ["third.example"]],
  // The first answers so marked name no brain.
  ["without a name", true, ["another brain"]],
])(
  "a FAQ made from an answer marked %s is marked too",
  async (_how, fromSharedCopy, brains) => {
    const directory = await createTestDirectory("faq-capture-peer-answer");
    const fixture = await openCaptureStorage(directory.dir, {
      replyMetadata: { fromSharedCopy },
    });
    try {
      const result = await trackPeerContent(fixture.process);
      if (!result.captured) throw new Error("Not captured");
      const read = (
        visibilityScope: "public" | "restricted",
      ): Promise<BaseEntity | null> =>
        fixture.service.getEntity({
          entityType: "faq",
          id: result.entityId,
          visibilityScope,
        });

      expect((await read("restricted"))?.fromBrains).toEqual(brains);
      expect(await read("public")).toBeNull();
    } finally {
      fixture.close();
      await directory.cleanup();
    }
  },
);

test("such an answer is not merged into a public FAQ that asks the same", async () => {
  const directory = await createTestDirectory("faq-capture-peer-merge");
  const fixture = await openCaptureStorage(directory.dir, {
    targetId: "target",
    replyMetadata: { fromSharedCopy: ["third.example"] },
  });
  try {
    const fields = {
      question: "What do you offer?",
      status: "published" as const,
      asked: 4,
    };
    await fixture.service.createEntity({
      entity: {
        id: "target",
        entityType: "faq",
        visibility: "public",
        content: faqDocument(fields, "Original answer."),
        metadata: faqMetadata(fields),
      },
      options: { contentForm: "document" },
    });
    expect(await trackPeerContent(fixture.process)).toMatchObject({
      captured: true,
      merged: false,
    });

    const published = await fixture.service.getEntity({
      entityType: "faq",
      id: "target",
      visibilityScope: "public",
    });
    expect(published?.content).toContain("Original answer.");
    expect(published?.content).not.toContain("An example service.");
  } finally {
    fixture.close();
    await directory.cleanup();
  }
});
