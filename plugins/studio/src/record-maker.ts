import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { StudioContext } from "./studio-context";

/** What a record's page says of who made it and who last changed it. */
export interface RecordMakerDisclosure {
  /** Who made the record, as the brain's people would say it. */
  madeBy?: string;
  /** Who last changed the record, said the same way. */
  changedBy?: string;
}

type Writer = NonNullable<BaseEntity["createdBy"]>;

/**
 * A writer in words: a member by name, and everyone else by what they are,
 * since an id says nothing to a reader.
 */
async function named(
  context: Pick<StudioContext, "assignableMembers">,
  writer: Writer,
): Promise<string> {
  switch (writer.kind) {
    case "user": {
      const member = (await context.assignableMembers()).find(
        ({ id }) => id === writer.userId,
      );
      return member?.name ?? "A former member";
    }
    case "agent":
      return "The assistant";
    case "service":
      return "This brain";
    case "external":
      return "An outside account";
  }
}

/**
 * Who made a record and who last changed it, in words. Nothing of either
 * when the brain was not told, or when this reader is not (`createdBy` and
 * `updatedBy` are absent for them).
 */
export async function recordMakerDisclosure(
  context: Pick<StudioContext, "assignableMembers">,
  { createdBy, updatedBy }: Pick<BaseEntity, "createdBy" | "updatedBy">,
): Promise<RecordMakerDisclosure> {
  return {
    ...(createdBy && { madeBy: await named(context, createdBy) }),
    ...(updatedBy && { changedBy: await named(context, updatedBy) }),
  };
}
