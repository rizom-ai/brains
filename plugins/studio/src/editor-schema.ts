import {
  canonicalContentVisibilitySchema,
  entityStartersContract,
  type EntityStarter,
} from "@brains/contracts";
import { canWriteVisibility } from "@brains/sdk/internal/entity-runtime";
import { GROUP_FIELD, keepingGroups, readWorkEntity } from "./group-notes";
import {
  entityTypeLabels,
  isRawEntityType,
  zodFieldToStudioWidget,
} from "./config";
import { getTypeCapabilities } from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { hasBodyText } from "./editor-content";
import { jsonResponse } from "./editor-response";
import { GROUPING_DEFINITIONS_TYPE } from "./grouping-definitions-contract";
import { sectionFields } from "./section-fields";
import {
  isGroupingContributorType,
  type StudioContext,
} from "./studio-context";

/** The fields Studio's editor shows for one entry type. */
export async function handleGetSchema(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  options: EditorRouteOptions,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const entityType = params.get("type");
  if (!entityType) {
    return jsonResponse({ error: "type query parameter is required" }, 400);
  }

  await context.entities.ensureGroupingsCurrent();
  const capabilities = await getTypeCapabilities(context, entityType, access);
  const schema = capabilities
    ? context.entities.getEffectiveFrontmatterSchema(entityType)
    : undefined;
  if (!schema) {
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  }

  const raw = isRawEntityType(entityType, context.entities);
  // A site text named by its id is edited as its section's fields.
  const id = params.get("id");
  const work = id
    ? await readWorkEntity(context, access, { entityType, id })
    : null;
  const entry = work?.entity ?? null;
  const section = entry ? await sectionFields(context, entry) : undefined;
  // Fields the type keeps in its body are edited after its header's.
  const bodyShape = raw
    ? {}
    : ((section ?? context.shapes.bodyFields(entityType))?.schema.shape ?? {});
  const presented = { ...bodyShape, ...schema.shape };
  // Raw types edit the whole document as body; their domain frontmatter
  // bookkeeping must not surface. Visibility is system-owned and applies to
  // every entity type independently of its markdown representation.
  const definitions = options.getGroupingDefinitions?.();
  const labels = new Map(
    Object.entries(definitions?.groupings ?? {})
      .filter(
        ([, definition]) =>
          isGroupingContributorType(context, entityType) &&
          !definition.excludeTypes?.includes(entityType),
      )
      .map(([key, definition]) => [key, definition.label]),
  );
  // A type with covers keeps its cover in coverImageId; its rows show it.
  const covered = context.shapes.hasCoverImage(entityType);
  const domainFields = raw
    ? []
    : [...Object.keys(schema.shape), ...Object.keys(bodyShape)]
        .filter((name, index, names) => names.indexOf(name) === index)
        .flatMap((name) => {
          const field = zodFieldToStudioWidget(name, presented[name], {
            // A site text's section fields may be empty where they allow it.
            emptyTexts: section !== undefined,
          });
          if (field.widget === "hidden") return [];
          const label = labels.get(name);
          const named = label === undefined ? field : { ...field, label };
          return [
            covered && name === "coverImageId"
              ? { ...named, column: "cover" as const }
              : named,
          ];
        });
  // A publishable type starts as a draft, and what it needs to publish waits
  // until then: the publishing plugin refuses to queue it while it is empty.
  const typeConfig = context.entityService.getEntityTypeConfig(entityType);
  const publish = typeConfig.publish;
  const neededToPublish = new Set(publish?.requiredFields ?? []);
  const draftedFields = publish
    ? domainFields.map((field) =>
        field.name === "status" &&
        field.default === undefined &&
        field.options?.includes("draft")
          ? { ...field, default: "draft" }
          : neededToPublish.has(field.name)
            ? { ...field, required: false, default: field.default ?? "" }
            : field,
      )
    : domainFields;
  const visibilityField = {
    name: "visibility",
    label: "Visibility",
    widget: "select",
    required: true,
    default:
      entityType === "note" &&
      options.defaultNoteVisibility === "shared" &&
      canWriteVisibility(access.permissionLevel, "shared")
        ? "shared"
        : "public",
    options: canonicalContentVisibilitySchema.options.filter((visibility) =>
      canWriteVisibility(access.permissionLevel, visibility),
    ),
  };
  // Who reads it is one question: one of the person's own groups, or else a
  // level. The editor asks for these fields by type, so they are the same for
  // a new entry and an existing one; the entry says which group it is kept
  // for, and a save cannot change that.
  const groups = await keepingGroups(context, access, entityType);
  const accessFields =
    groups.length > 0
      ? [
          {
            name: GROUP_FIELD,
            label: "Group",
            widget: "select",
            required: false,
            default: "",
            description: "Only the people in this group read and edit it.",
            options: groups.map(({ name }) => name),
          },
          { ...visibilityField, condition: { field: GROUP_FIELD, value: "" } },
        ]
      : [visibilityField];
  // A type with a fixed visibility has exactly one workable value. Offering
  // a choice invites saves that are refused for a reason nobody can see.
  const fields =
    typeConfig.fixedVisibility === undefined
      ? [...draftedFields, ...accessFields]
      : draftedFields;

  const contributorTypes: Array<{ entityType: string; label: string }> = [];
  // Preserve authored exclusions, but never render registered system types as
  // selectable "unavailable" choices. Only echo names already in this document.
  const systemTypes = (definitions?.excludedTypes ?? []).filter(
    (type) =>
      context.entityService.getEntityTypeConfig(type).classification ===
      "system",
  );
  if (entityType === GROUPING_DEFINITIONS_TYPE) {
    const display = options.getEntityDisplay();
    for (const type of context.entityService.getEntityTypes()) {
      if (
        isGroupingContributorType(context, type) &&
        (await getTypeCapabilities(context, type, access))
      ) {
        contributorTypes.push({
          entityType: type,
          label: entityTypeLabels(type, display?.[type]).pluralLabel,
        });
      }
    }
  }
  return jsonResponse({
    ...(entityType === GROUPING_DEFINITIONS_TYPE && {
      groupingDefinitions: {
        contributorTypes,
        systemTypes,
        issues: definitions?.issues ?? [],
      },
    }),
    entityType,
    format: raw ? "raw" : "frontmatter",
    isSingleton: context.shapes.isSingleton(entityType),
    hasBody: raw || (!section && hasBodyText(context, entityType)),
    fields,
  });
}

/**
 * What a new entry of a type can start from: the starters every installed
 * package offers for it, the first under each id. A package that fails to
 * answer offers none.
 */
export async function entityStarters(
  context: StudioContext,
  entityType: string,
): Promise<EntityStarter[]> {
  const gathered = await context.messaging.gather(entityStartersContract, {
    entityType,
  });
  if (gathered.status !== "answered") return [];
  const seen = new Set<string>();
  return gathered.answers.flat().filter((starter) => {
    if (seen.has(starter.id)) return false;
    seen.add(starter.id);
    return true;
  });
}
