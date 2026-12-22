import type { SourceCitation } from "@brains/contracts";
import { entitySourceCitation, type EntityLinks } from "@brains/ai-service";
import {
  permissionToVisibilityScope,
  type IEntityService,
} from "@brains/entity-service";

/** Candidates searched; many are types the site does not cite. */
const SEARCH_LIMIT = 20;
/** The embedding search's own floor for a relevant match. */
const MIN_SCORE = 0.5;
/** How far below the closest page a source may score and still count. */
const SCORE_BAND = 0.06;
const MAX_SOURCES = 5;

export interface GuestAnswerSourcesDeps extends EntityLinks {
  entityService: Pick<IEntityService, "search">;
}

/**
 * Further reading only: a semantic match to the finished answer does not
 * establish that the model consulted the page.
 */
export function createGuestAnswerSources(
  deps: GuestAnswerSourcesDeps,
): (request: { answer: string }) => Promise<SourceCitation[]> {
  return async ({ answer }) => {
    const results = await deps.entityService.search({
      query: answer,
      options: {
        limit: SEARCH_LIMIT,
        minScore: MIN_SCORE,
        visibilityScope: permissionToVisibilityScope("public"),
        publishedOnly: true,
      },
    });
    // Filter before ranking: a close directory record or an unpublished
    // section must not crowd actual reading out of the score band.
    const citable = results.flatMap(({ entity, score }) => {
      const type = entity.entityType;
      if (type === "agent" || !deps.isCitable(type)) return [];
      const citation = entitySourceCitation(entity, deps);
      return citation.url?.startsWith("https://") ? [{ citation, score }] : [];
    });
    const closest = Math.max(...citable.map((result) => result.score));
    return citable
      .filter((result) => result.score >= closest - SCORE_BAND)
      .slice(0, MAX_SOURCES)
      .map(({ citation }) => citation);
  };
}
