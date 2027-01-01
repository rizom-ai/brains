import type { EntityTypeInfo, ValidationIssue } from "./api";

/** Whether a new entry of a type is offered: this person may, and its form can. */
export function startsInForm(
  type: Pick<EntityTypeInfo, "capabilities" | "createdElsewhere"> | undefined,
): boolean {
  return type?.capabilities.canCreate === true && !type.createdElsewhere;
}

/** Whether an issue is with where a new entry goes: its File name box says it. */
export function isDestinationIssue({ path }: ValidationIssue): boolean {
  return path[0] === "segment" || path[0] === "prefix";
}
