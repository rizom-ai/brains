import { describe, expect, it } from "bun:test";
import type { EntityContentForm } from "@brains/entity-service";
import { createTestEntity } from "@brains/entity-service/test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import {
  readPromptOverride,
  resolvePrompt,
  type PromptEntityStore,
} from "../../src/entity/prompt-resolver";

/**
 * A prompt copy read in its type's read form: a declared prompt's ordinary
 * read hands back its body, which is the prompt's text whatever it opens
 * with.
 */
function store(content: string, form: EntityContentForm): PromptEntityStore {
  const entity = createTestEntity("prompt", {
    id: "blog-generation",
    content,
    metadata: { title: "Blog Generation", target: "blog:generation" },
  });
  return {
    getEntity: async () => entity,
    createEntity: async () => ({
      entityId: entity.id,
      jobId: "",
      skipped: false,
    }),
    getEntityReadForm: () => form,
  };
}

describe.each(BODY_OPENING_BLOCK_CASES)(
  "a prompt body that opens with %s",
  (_name, body) => {
    it("is the prompt generation follows", async () => {
      expect(
        await resolvePrompt(store(body, "body"), "blog:generation", "Default"),
      ).toBe(body);
    });

    it("is the override a generation reads", async () => {
      expect(
        await readPromptOverride(
          store(body, "body"),
          "blog:generation",
          "Default",
        ),
      ).toBe(body);
    });
  },
);

describe("a prompt read as its whole document", () => {
  it("is the text below the header", async () => {
    expect(
      await resolvePrompt(
        store(
          "---\ntitle: Blog Generation\ntarget: blog:generation\n---\nCustom prompt text.",
          "document",
        ),
        "blog:generation",
        "Default",
      ),
    ).toBe("Custom prompt text.");
  });
});
