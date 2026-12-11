import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { paperstageSetMetadataSchema } from "@brains/paperstage-format";
import { paperstageSetMarkdown } from "./lib/paperstage-set-markdown";

/**
 * A set of pieces visitors can put on their paperstages: image entities the
 * body names as `![alt](entity://image/<id> "placing")`. Naming them there is
 * what has the site build serve them. Only published sets are offered.
 */
export const paperstageSet: EntityDefinition<
  "paperstage-set",
  typeof paperstageSetMetadataSchema
> = defineEntity({
  type: "paperstage-set",
  purpose:
    "A set of cut-out pieces visitors can put on their paperstages, offered once published.",
  metadata: paperstageSetMetadataSchema,
  markdown: paperstageSetMarkdown,
  config: {
    projectionSource: false,
    projectionSourceRole: "excluded",
    includeInBroadSearch: false,
    publish: { publishStatuses: ["published"] },
  },
  instructions:
    'A paperstage set lists cut-out pieces, one markdown image per line: `![alt](entity://image/<id> "place=bottom size=l")`. The optional title places the piece as an actor\'s attributes would, and may put it on a shelf visitors find pieces on: shelf=people, nature, city, work, objects or sky. A piece on no shelf is served for the talks that use it but not offered. Frontmatter: title, status (draft or published), stages (the stages it suits; none means all).',
});
