import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { withDisplayTitle } from "@brains/sdk/internal/entity-runtime";
import { composeSummaryBody, parseSummaryBody } from "./lib/summary-body";
import {
  SUMMARY_RETIRED_FIELDS,
  summaryMetadataSchema,
} from "./schemas/summary";
import { SUMMARY_ENTITY_TYPE } from "./lib/constants";
import { memoryCodec } from "./lib/memory-codec";

/**
 * A read-only, system-maintained summary derived from stored conversation
 * messages: its body is its entries, its frontmatter its metadata. A read
 * takes the body as stored, as the summary adapter kept it; a write renders
 * the body from its entries, refusing one that does not parse, as the
 * adapter did, so a malformed summary is never imported. It reads either
 * stored form and writes the one its store writes.
 */
export const summary: EntityDefinition<
  typeof SUMMARY_ENTITY_TYPE,
  typeof summaryMetadataSchema
> = withDisplayTitle(
  defineEntity({
    type: SUMMARY_ENTITY_TYPE,
    purpose:
      "A read-only, system-maintained summary derived from stored conversation messages.",
    reader: { exclude: "Distilled from private conversations." },
    metadata: summaryMetadataSchema,
    // Its next form states the time range as startedAt and endedAt and its
    // participants as actor refs, each whole in the body's People section.
    markdown: memoryCodec({
      schema: summaryMetadataSchema,
      people: [{ key: "participants", label: "Participants" }],
      body: (content) => composeSummaryBody(parseSummaryBody(content).entries),
      accepts: (under) =>
        under.at(-1) === "Key Points"
          ? "“Key Points” takes a list, each item on a line that starts with “- ”."
          : "Write it as the text of an entry, under its ## heading.",
    }),
    config: {
      projectionSource: false,
      projectionSourceRole: "excluded",
      retiredFields: [...SUMMARY_RETIRED_FIELDS],
    },
    // Nobody edits a summary by hand. A user who could rewrite one could
    // rewrite what the brain remembers happening.
    actions: {
      create: "never",
      update: "never",
      delete: "never",
      extract: "never",
      publish: "never",
    },
  }),
  // Named by where and when its conversation happened: the day it started,
  // or the day the summary was stored when it records no start.
  ({ metadata, created }) =>
    `${metadata.channelName ?? metadata.channelId} · ${(metadata.timeRange?.start ?? created).slice(0, 10)}`,
);
