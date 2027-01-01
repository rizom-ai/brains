import { canonicalContentVisibilitySchema } from "@brains/contracts";
import {
  canWriteVisibility,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  canPerformEntityAction,
  defaultVisibility,
  makingPublicDenied,
} from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { GROUP_FIELD, keepingGroups, type WorkEntity } from "./group-notes";
import type { StudioContext } from "./studio-context";

type Visibility = BaseEntity["visibility"];

/** A field of the editor's Access section: who reads the entry. */
interface AccessField {
  name: string;
  label: string;
  widget: "select";
  required: boolean;
  default: string;
  description?: string;
  options: string[];
  /** What a level is called here, where its own name does not say it. */
  optionLabels?: Record<string, string>;
  condition?: { field: string; value: string };
}

/** Why someone is not offered Public, or nothing when they are. */
async function publicNote(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
): Promise<string | undefined> {
  const denied = await makingPublicDenied(context, entityType, access);
  if (!denied) return undefined;
  return denied.never
    ? "This kind of entry is never public."
    : "Only an Admin, or someone with the right to publish it, can make this public.";
}

function hasFixedVisibility(
  context: StudioContext,
  entityType: string,
): boolean {
  return (
    context.entityService.getEntityTypeConfig(entityType).fixedVisibility !==
    undefined
  );
}

/**
 * Who reads an entry of a type is one question: one of the person's own
 * groups, or else a level. A level a save would refuse is not offered. The
 * fields are the same for a new entry and an existing one; the entry says
 * which group it is kept for. No level is asked for a type that fixes its own.
 */
export async function typeAccessFields(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
  defaultNoteVisibility: EditorRouteOptions["defaultNoteVisibility"],
  /** Public is a choice for an entry that is public already. */
  isPublic = false,
): Promise<AccessField[]> {
  const groups = await keepingGroups(context, access, entityType);
  const group: AccessField = {
    name: GROUP_FIELD,
    label: "Group",
    widget: "select",
    required: false,
    default: "",
    description: "Only the people in this group read and edit it.",
    options: groups.map(({ name }) => name),
  };
  if (hasFixedVisibility(context, entityType))
    return groups.length > 0 ? [group] : [];
  const note = await publicNote(context, access, entityType);
  const writable = canonicalContentVisibilitySchema.options.filter((level) =>
    canWriteVisibility(access.permissionLevel, level),
  );
  const offered = writable.filter(
    (level) =>
      level !== "public" ||
      note === undefined ||
      isPublic ||
      // A Public account has no other level to show.
      writable.length === 1,
  );
  const starts =
    entityType === "note" && defaultNoteVisibility === "shared"
      ? "shared"
      : await defaultVisibility(context, access, entityType);
  const visibility: AccessField = {
    name: "visibility",
    label: "Visibility",
    widget: "select",
    required: true,
    default: offered.includes(starts) ? starts : (offered[0] ?? "public"),
    ...(note !== undefined && { description: note }),
    options: offered,
  };
  return groups.length > 0
    ? [group, { ...visibility, condition: { field: GROUP_FIELD, value: "" } }]
    : [visibility];
}

/**
 * Access fields for each editable note and for other exceptions: a group's
 * entry, which a member leaves with the group or moves out to everyone
 * invited in, and a public one whose editor may not publish its type. A
 * guest, who does not read what those invited in read, moves nothing there.
 */
export async function entryAccessFields(
  context: StudioContext,
  access: StudioRequestAccess,
  { entity, keptFor, viaGroup }: WorkEntity,
  defaultNoteVisibility?: EditorRouteOptions["defaultNoteVisibility"],
): Promise<AccessField[] | undefined> {
  const { entityType } = entity;
  if (!(await canPerformEntityAction(context, entityType, "update", access)))
    return undefined;
  if (!viaGroup && entityType === "note")
    return typeAccessFields(
      context,
      access,
      entityType,
      defaultNoteVisibility,
      entity.visibility === "public",
    );
  // There is no other level to move it to.
  if (viaGroup && hasFixedVisibility(context, entityType)) return [];
  const note = await publicNote(context, access, entityType);
  if (!viaGroup)
    return entity.visibility === "public" && note !== undefined
      ? typeAccessFields(context, access, entityType, undefined, true)
      : undefined;
  const toShared = canWriteVisibility(access.permissionLevel, "shared");
  const levels: Visibility[] = [
    "restricted",
    ...(toShared ? (["shared"] as const) : []),
    ...(note === undefined ? (["public"] as const) : []),
  ];
  return [
    {
      name: "visibility",
      label: "Visibility",
      widget: "select",
      required: true,
      default: "restricted",
      description: [
        ...(toShared
          ? [
              "Shared lets everyone invited in read it. The group keeps working on it, and only an Admin can move it back.",
            ]
          : []),
        ...(note === undefined ? [] : [note]),
      ].join(" "),
      options: levels,
      optionLabels: {
        restricted: `Only ${keptFor.map(({ name }) => name).join(" and ")}`,
      },
    },
  ];
}
