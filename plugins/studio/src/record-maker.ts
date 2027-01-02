import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { StudioContext } from "./studio-context";

/** What a record's page says of who made it. */
export interface RecordMakerDisclosure {
  /** Who made the record, as the brain's people would say it. */
  madeBy?: string;
}

/**
 * Who made a record, in words: a member by name, and everyone else by what
 * they are, since an id says nothing to a reader. Nothing when the brain was
 * not told, or when this reader is not (`createdBy` is absent for them).
 */
export async function recordMakerDisclosure(
  context: Pick<StudioContext, "assignableMembers">,
  { createdBy }: Pick<BaseEntity, "createdBy">,
): Promise<RecordMakerDisclosure> {
  if (!createdBy) return {};
  switch (createdBy.kind) {
    case "user": {
      const member = (await context.assignableMembers()).find(
        ({ id }) => id === createdBy.userId,
      );
      return { madeBy: member?.name ?? "A former member" };
    }
    case "agent":
      return { madeBy: "The assistant" };
    case "service":
      return { madeBy: "This brain" };
    case "external":
      return { madeBy: "An outside account" };
  }
}
