import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createSqliteClient } from "@brains/db";
import { createTestDirectory } from "@brains/test-utils";
import { answerAskedBefore } from "../src/lib/asked-before";
import { faqDocument, faqMetadata } from "../src/lib/faq-body";
import { faqSchema } from "../src/schemas/faq";
import { openFoldStorage } from "./helpers/fold-storage";

describe("asked-before eligibility after confirmation (SQLite)", () => {
  let directory: Awaited<ReturnType<typeof createTestDirectory>>;
  let entities: Awaited<ReturnType<typeof openFoldStorage>>;
  const fields = {
    question: "How does memory work?",
    status: "published" as const,
    asked: 3,
  };
  beforeEach(async () => {
    directory = await createTestDirectory("faq-answer-race");
    entities = await openFoldStorage(directory.dir);
    await entities.createEntity({
      entity: {
        id: "faq",
        entityType: "faq",
        visibility: "public",
        content: faqDocument(fields, "Approved answer."),
        metadata: faqMetadata(fields),
      },
      options: { contentForm: "document" },
    });
  });
  afterEach(async () => {
    entities.close();
    await directory.cleanup();
  });

  it.each([
    "draft",
    "restricted",
    "question",
    "answer",
    "metadata",
    "delete",
  ] as const)(
    "refuses a hit after %s changes while the generator confirms the old snapshot",
    async (change) => {
      const response = await answerAskedBefore(
        {
          entityService: entities,
          sameQuestionDistance: 0.25,
          searchWithDistances: async () => [
            { entityType: "faq", entityId: "faq", distance: 0.1 },
          ],
          ai: {
            generateObject: async (_prompt, schema) => {
              const current = await entities.getEntity(
                { entityType: "faq", id: "faq" },
                faqSchema,
              );
              if (!current) throw new Error("Missing fixture");
              if (change === "delete") {
                await entities.deleteEntity({ entityType: "faq", id: "faq" });
              } else if (change === "metadata") {
                // An independent writer changes only canonical metadata, outside the
                // FAQ adapter's compact schema. The full revision must still notice.
                const db = createSqliteClient({
                  url: `file:${directory.dir}/entities.db`,
                });
                try {
                  await db.execute(
                    "UPDATE entities SET metadata = json_set(metadata, '$.reviewRace', 'changed') WHERE entityType = 'faq' AND id = 'faq'",
                  );
                } finally {
                  db.close();
                }
              } else {
                const next = {
                  ...fields,
                  ...(change === "draft" ? { status: "draft" as const } : {}),
                  ...(change === "question"
                    ? { question: "Another question?" }
                    : {}),
                };
                await entities.updateEntity({
                  entity: {
                    ...current,
                    visibility:
                      change === "restricted" ? "restricted" : "public",
                    content: faqDocument(
                      next,
                      change === "answer"
                        ? "Different answer."
                        : "Approved answer.",
                    ),
                    metadata: faqMetadata(next),
                  },
                  options: { contentForm: "document" },
                });
              }
              return { object: schema.parse({ same: true }) };
            },
          },
        },
        { question: fields.question },
      );
      expect(response).toEqual({});
      const retained = await entities.getEntity(
        { entityType: "faq", id: "faq", visibilityScope: "restricted" },
        faqSchema,
      );
      if (change === "delete") expect(retained).toBeNull();
      else {
        expect(retained?.metadata.asked).toBe(3);
        if (change === "restricted")
          expect(retained?.visibility).toBe("restricted");
      }
    },
  );
});
