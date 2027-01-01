import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type {
  ContentVisibility,
  ListEntitiesRequest,
} from "@brains/sdk/internal/service-runtime";

/** Sources read per page: only what the mapper keeps outlives a page. */
export const SOURCE_PAGE_SIZE = 100;

export interface TopicSourcePageRequest {
  entityType: string;
  filter: { visibilityScope: ContentVisibility };
  publishedOnly?: true;
  signal?: AbortSignal;
}

/**
 * One type's sources, in id order, a page at a time. The mapper turns each
 * source into what the reader keeps of it, or nothing to drop it, so a large
 * corpus is never held in memory.
 */
export async function readTopicSourcePages<T>(
  entityService: {
    listEntities(request: ListEntitiesRequest): Promise<BaseEntity[]>;
  },
  { entityType, filter, publishedOnly, signal }: TopicSourcePageRequest,
  map: (source: BaseEntity) => T[],
): Promise<T[]> {
  const kept: T[] = [];
  let afterId: string | undefined;
  for (;;) {
    signal?.throwIfAborted();
    const page = await entityService.listEntities({
      entityType,
      options: {
        limit: SOURCE_PAGE_SIZE,
        sortFields: [{ field: "id", direction: "asc" }],
        filter: { ...filter, afterId },
        ...(publishedOnly && { publishedOnly }),
        ...(signal && { signal }),
      },
    });
    for (const source of page) kept.push(...map(source));
    const last = page.at(-1);
    if (!last || page.length < SOURCE_PAGE_SIZE) return kept;
    if (last.id === afterId)
      throw new Error("Topic source cursor did not advance");
    afterId = last.id;
  }
}
