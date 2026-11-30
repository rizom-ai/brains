import { describe, expect, it } from "bun:test";
import {
  AttachmentRegistry,
  createAttachmentsNamespace,
} from "../src/service/attachment-registry";

const request = {
  sourceEntityType: "book",
  sourceEntityId: "harbor",
  attachmentType: "epub",
};

describe("what an attachment's output depends on", () => {
  it("is the key its provider names for the source", async () => {
    const registry = AttachmentRegistry.createFresh();
    registry.register("book", "epub", {
      resolve: () => undefined,
      // A book's EPUB changes with its sections, which its own record
      // does not show.
      key: ({ sourceEntityId }) => `${sourceEntityId}:sections-v2`,
    });

    expect(await createAttachmentsNamespace(registry).key(request)).toBe(
      "harbor:sections-v2",
    );
  });

  it("is unnamed for a provider that depends on its source alone, or none", async () => {
    const registry = AttachmentRegistry.createFresh();
    const attachments = createAttachmentsNamespace(registry);

    expect(await attachments.key(request)).toBeUndefined();
    registry.register("book", "epub", { resolve: () => undefined });
    expect(await attachments.key(request)).toBeUndefined();
  });
});
