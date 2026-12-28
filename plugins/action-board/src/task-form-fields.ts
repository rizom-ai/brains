import type { BoardMember } from "./board-actions";

export function projectField(values?: string[]):
  | { label: string; control: "text" }
  | {
      label: string;
      control: "select";
      options: { label: string; value: string }[];
    } {
  // Above the form option bound use exact entry, still checked at write time.
  return values &&
    values.length <= 100 &&
    values.every((value) => value.length <= 160 && value.trim() === value)
    ? {
        label: "Project",
        control: "select" as const,
        options: values.map((value) => ({ value, label: value })),
      }
    : { label: "Project", control: "text" as const };
}

/** The Assign to choice, among the brain's members; none when it has none. */
export function assigneeField(members: readonly BoardMember[]): {
  assigneeId?: {
    label: string;
    control: "select";
    options: { value: string; label: string }[];
  };
} {
  if (members.length === 0) return {};
  return {
    assigneeId: {
      label: "Assign to",
      control: "select",
      options: members.map((member) => ({
        value: member.id,
        label: member.name,
      })),
    },
  };
}

/**
 * With no members to choose from, the form offers no Assign to, so the action
 * input carries the empty choice instead: Studio needs every input field
 * either on the form or bound.
 */
export function unassignable(members: readonly BoardMember[]): {
  assigneeId?: string;
} {
  return members.length === 0 ? { assigneeId: "" } : {};
}
