import {
  canonicalContentVisibilitySchema,
  type EntityStarter,
} from "@brains/contracts";
import type { EntityTypeInfo, FieldDescriptor } from "./api";
import { emptyDraft, studioPrincipalId } from "./ui-utils";
import {
  studioCreatePrefillStateSchema,
  type StudioCreatePrefill,
} from "../../src/create-prefill-contract";

/** Browser history can survive a restart. Only a one-use handle may go
 * there for an Inbox capture, even if loading the note schema fails. */
let pending:
  { id: string; owner: string | undefined; value: unknown } | undefined;
export function stageInboxNote(value: unknown): { inboxCapture: string } {
  const id = crypto.randomUUID();
  pending = { id, owner: studioPrincipalId(), value };
  return { inboxCapture: id };
}

export function withoutStudioCreatePrefill(
  state: Record<string, unknown>,
): Record<string, unknown> {
  const {
    studioCreatePrefill: _prefill,
    inboxCapture: _capture,
    ...remaining
  } = state;
  return remaining;
}

/** Consume one destination-validated create handoff from browser history. */
export function consumeStudioCreatePrefill(
  state: unknown,
  entityType: string,
  clear: () => void,
): Omit<StudioCreatePrefill, "version" | "entityType"> | undefined {
  if (state && typeof state === "object" && "inboxCapture" in state) {
    const capture = pending;
    if (
      !capture ||
      capture.id !== state.inboxCapture ||
      capture.owner !== studioPrincipalId()
    )
      return undefined;
    pending = undefined;
    state = capture.value;
  }
  const parsed = studioCreatePrefillStateSchema.safeParse(state);
  if (
    !parsed.success ||
    parsed.data.studioCreatePrefill.entityType !== entityType
  ) {
    return undefined;
  }
  clear();
  const {
    version: _version,
    entityType: _entityType,
    ...prefill
  } = parsed.data.studioCreatePrefill;
  return prefill;
}

export function createPrefilledDraft(
  fields: FieldDescriptor[],
  prefill: Omit<StudioCreatePrefill, "version" | "entityType"> | undefined,
): { draft: Record<string, unknown>; body: string } {
  const draft = emptyDraft(fields);
  if (!prefill) return { draft, body: "" };
  // Without a field for it, an entry is named by the heading it opens with.
  const hasTitleField = fields.some((field) => field.name === "title");
  if (hasTitleField) draft["title"] = prefill.title;
  const readers = fields.find((field) => field.name === "visibility")?.options;
  if (prefill.source.href.startsWith("entity://")) {
    if (!readers?.includes("restricted"))
      throw new Error(
        "This Inbox item needs a Restricted note. Nothing was copied.",
      );
    draft["visibility"] = "restricted";
  } else {
    // A room note for a group has no level that could widen its audience.
    const group = fields
      .find((field) => field.name === "forGroup")
      ?.options?.find(
        (name) => name.toLowerCase() === prefill.forGroup?.toLowerCase(),
      );
    if (group !== undefined) draft["forGroup"] = group;
    else if (prefill.visibility && readers) {
      // Someone who cannot keep a note that private gets the closest they can.
      const { options } = canonicalContentVisibilitySchema;
      const closest = options
        .slice(0, options.indexOf(prefill.visibility) + 1)
        .filter((visibility) => readers.includes(visibility))
        .at(-1);
      if (closest !== undefined) draft["visibility"] = closest;
    }
  }
  const { label, href } = prefill.source;
  const sourceSection = `## Source\n\n[${label}](${href})`;
  return {
    draft,
    body: [
      hasTitleField ? undefined : `# ${prefill.title}`,
      prefill.body,
      sourceSection,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

/** The starter a create route names (`?starter=<id>`), when its type offers it. */
export function routeStarter(
  type: Pick<EntityTypeInfo, "starters"> | undefined,
  routeSearch: string,
): EntityStarter | undefined {
  const id = new URLSearchParams(routeSearch).get("starter");
  return id === null
    ? undefined
    : type?.starters?.find((starter) => starter.id === id);
}

/** A new entry's draft filled from a starter, over the type's defaults. */
export function createStarterDraft(
  fields: FieldDescriptor[],
  starter: EntityStarter,
): { draft: Record<string, unknown>; body: string } {
  return {
    draft: { ...emptyDraft(fields), ...starter.fields },
    body: starter.body ?? "",
  };
}
