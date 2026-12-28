import { describe, expect, it, spyOn } from "bun:test";
import { createMockEntityService } from "@brains/entity-service/test";
import { opportunityMetadataSchema } from "@brains/opportunity-pipeline";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { OperatorCaller } from "@brains/sdk/services";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { sha256Hex } from "@brains/utils/hash";
import type { z } from "@brains/utils/zod";
import { agendaLoaderOf } from "../src/agenda-load";
import { prepareSuggestion } from "../src/suggestion-jobs";
import { handleOpportunityChange } from "../src/suggestion-listener";
import { suggestionBasis } from "../src/suggestion-basis";

/**
 * An opportunity read in the body form: its content is text, whatever it
 * opens with. What the agenda shows, what the model is asked and what a
 * suggestion was prepared from are that text, whole.
 */

const NOW = new Date("2026-12-11T12:00:00.000Z");

function record(body: string, extra: Record<string, unknown> = {}): BaseEntity {
  const metadata = {
    kind: "grant",
    applicant: "foundation",
    title: "Open Knowledge Fellowship",
    status: "watch",
    ...extra,
  };
  return {
    id: "okf",
    entityType: "opportunity",
    content: body,
    created: "2026-12-01T09:00:00.000Z",
    updated: "2026-12-01T09:00:00.000Z",
    visibility: "restricted",
    metadata,
    contentHash: sha256Hex(JSON.stringify([body, metadata])),
  };
}

/** The body with a line added inside its opening block. */
function editedOpening(body: string): string {
  const [first, ...rest] = body.split("\n");
  return [first, "edited: yes", ...rest].join("\n");
}

const admin: OperatorCaller = {
  permission: "admin",
  isAnchor: false,
  actor: { id: "u-ada" },
  ref: { kind: "user", userId: "u-ada" },
};

describe.each(BODY_OPENING_BLOCK_CASES)(
  "an opportunity body that opens with %s",
  (_name, body) => {
    it("is the text the agenda shows for the record to decide", async () => {
      const service = createMockEntityService({
        entityTypes: ["opportunity"],
        listEntitiesImpl: async ({ options }) =>
          options?.filter?.metadata?.["status"] === "watch"
            ? [record(body)]
            : [],
      });
      spyOn(service, "getEntityReadForm").mockReturnValue("body");

      const data = await agendaLoaderOf(service, () => NOW)(admin, {
        triage: "okf",
        offset: 0,
      });

      expect(data.triage).toMatchObject({
        state: "record",
        record: { id: "okf", text: body },
      });
    });

    it("is the text the model is asked about", async () => {
      const prompts: string[] = [];
      const stored = record(body);
      await prepareSuggestion(
        {
          readStored: async () => stored,
          listByStatus: async () => [],
          readForm: () => "body",
          update: async () => "written",
          generateObject: async <T>(
            prompt: string,
            schema: z.ZodType<T>,
          ): Promise<{ object: T }> => {
            prompts.push(prompt);
            return {
              object: schema.parse({
                call: "go",
                reason: "Fits.",
                fit: "Open tools.",
              }),
            };
          },
          about: () => "A foundation building open tools.",
          now: () => NOW,
          logger: { warn: () => {}, debug: () => {} },
        },
        "okf",
      );
      expect(prompts[0]).toContain(body);
    });

    it("prepares the suggestion again after an edit to the opening block alone", async () => {
      const before = record(body);
      const prepared = record(editedOpening(body), {
        suggestedCall: "go",
        suggestedReason: "Fits.",
        suggestedFit: "Open tools.",
        suggestionBasis: suggestionBasis(
          {
            content: before.content,
            metadata: opportunityMetadataSchema.parse(before.metadata),
          },
          "body",
        ),
        suggestionPreparedAt: "2026-12-10T09:00:00.000Z",
      });
      const enqueued: string[] = [];
      await handleOpportunityChange(
        {
          readStored: async () => prepared,
          listByStatus: async () => [],
          readForm: () => "body",
          enqueuePrepare: async (id) => {
            enqueued.push(id);
          },
          enqueueTheme: async () => {},
        },
        // An event that names only the record: it is read in its read form.
        { entityType: "opportunity", entityId: "okf" },
      );
      expect(enqueued).toEqual(["okf"]);
    });
  },
);
