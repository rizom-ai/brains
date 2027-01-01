import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";

export const PUBLICATION_CHANGED =
  "This entry changed elsewhere. Reopen it and review the latest version before publishing.";

/** What a person is told of an entry nobody knows the delivery of. */
export const PUBLISH_UNCONFIRMED =
  "It may already have gone out: nothing confirmed it. Check where it publishes before you send it again.";

/**
 * The fields an entry still has to fill before it can go out: those its type
 * declares as needed to publish, left empty. A draft may leave them empty.
 */
export function missingPublishFields(
  requiredFields: readonly string[] | undefined,
  entity: Pick<BaseEntity, "metadata">,
): string[] {
  return (requiredFields ?? []).filter((field) => {
    const value = entity.metadata[field];
    return (
      value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim() === "")
    );
  });
}

/** "Add excerpt and author before publishing." */
export function publishRequirementMessage(missing: readonly string[]): string {
  const names =
    missing.length <= 1
      ? missing.join("")
      : `${missing.slice(0, -1).join(", ")} and ${missing.at(-1) ?? ""}`;
  return `Add ${names} before publishing.`;
}
