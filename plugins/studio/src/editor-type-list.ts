import { definedFields } from "@brains/utils/strip-undefined";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { entityTypeClassificationSchema } from "@brains/sdk/internal/entity-runtime";
import {
  listBuiltInStudioWorkspaces,
  studioConnections,
  studioCapabilities,
} from "./account-workspace";
import {
  listBuiltInStudioChatWorkspaces,
  resolveStudioChatApiPath,
} from "./chat-workspace";
import { collectionTypes } from "./collections";
import { configuredProjectGrouping } from "./project-binding";
import {
  entityTypeLabels,
  studioTypeHierarchy,
  TRANSLATION_TYPE,
  type StudioEntityDisplayMap,
} from "./config";
import {
  deriveTypeCapabilities,
  toStudioWorkspaceActor,
} from "./editor-access";
import type {
  EditorRouteOptions,
  StudioEntityTypeInfo,
  StudioMediaCounts,
  StudioRequestAccess,
} from "./editor-contracts";
import { studioGroupDescriptors } from "./editor-groupings";
import { refineTargetOf } from "./editor-refine";
import { hasBodyText } from "./editor-content";
import { jsonResponse } from "./editor-response";
import { entityStarters } from "./editor-schema";
import { postDraftAudiences } from "./post-draft";
import { publishedShelves } from "./published-library";
import { SITE_TEXT_TYPE } from "./section-fields";
import {
  isGroupingContributorType,
  type StudioContext,
} from "./studio-context";

/** The entry types, workspaces and groupings a session's Studio offers. */
export async function handleListTypes(
  context: StudioContext,
  entityDisplay: StudioEntityDisplayMap | undefined,
  workspaceRegistry: StudioWorkspaceRegistry,
  access: StudioRequestAccess,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
): Promise<Response> {
  const types: StudioEntityTypeInfo[] = [];
  const mediaCounts: StudioMediaCounts = {};
  if (access.permissionLevel !== "public") {
    await context.entities.ensureGroupingsCurrent();
    const counts = new Map(
      (await context.entityService.getEntityCounts(access.visibilityScope)).map(
        (entry) => [entry.entityType, entry.count],
      ),
    );
    const registered = context.entityService.getEntityTypes();
    const collections = await collectionTypes(context);
    const containers = new Set(
      registered.flatMap((type) => {
        const container =
          context.entityService.getEntityTypeConfig(type).containedIn;
        return container === undefined ? [] : [container];
      }),
    );
    for (const entityType of registered) {
      // Language versions are reached from the entry they translate.
      if (entityType === TRANSLATION_TYPE) continue;
      // Stored files have dedicated pages even without editable frontmatter.
      const media = entityType === "image" || entityType === "document";
      const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
      if (!schema && !media) continue;
      const count = counts.get(entityType) ?? 0;
      const capabilities = deriveTypeCapabilities(
        context,
        entityType,
        count,
        access,
      );
      if (!capabilities) continue;
      if (entityType === "image") mediaCounts.images = count;
      if (entityType === "document") mediaCounts.documents = count;
      if (!schema) continue;
      const { containedIn, publish } =
        context.entityService.getEntityTypeConfig(entityType);
      const labels = entityTypeLabels(entityType, entityDisplay?.[entityType]);
      const starters = capabilities.canCreate
        ? await entityStarters(context, entityType)
        : [];
      types.push({
        entityType,
        classification: entityTypeClassificationSchema.parse(
          context.entityService.getEntityTypeConfig(entityType).classification,
        ),
        label: labels.pluralLabel,
        singularLabel: labels.label,
        isSingleton: context.shapes.isSingleton(entityType),
        hasBody: hasBodyText(context, entityType),
        count,
        capabilities,
        collection: collections.has(entityType),
        ...definedFields({
          publishRequires: publish ? (publish.requiredFields ?? []) : undefined,
        }),
        // A container's ids are flat; its folders hold its contents.
        hierarchy: containers.has(entityType)
          ? { ...studioTypeHierarchy(entityType), nested: false }
          : studioTypeHierarchy(entityType),
        ...(entityType === SITE_TEXT_TYPE && { fieldsPerEntry: true }),
        ...(containedIn !== undefined && { containedIn }),
        ...definedFields({
          refinesInto: refineTargetOf(
            context,
            entityType,
            access,
            entityDisplay,
          ),
        }),
        ...(starters.length > 0 && { starters }),
      });
    }
  }

  const workspaces = [
    ...listBuiltInStudioChatWorkspaces(
      access.permissionLevel,
      resolveStudioChatApiPath(context),
    ),
    ...listBuiltInStudioWorkspaces(
      access.permissionLevel,
      studioConnections(context),
      studioCapabilities(context),
      context.ownerSurfaces().some((surface) => surface.kind === "models"),
      Boolean(context.routeByRole("dashboard")),
    ),
    ...(await workspaceRegistry.listDescriptors(
      toStudioWorkspaceActor(access),
    )),
    // A Public reader's Library: what a production site build may read.
    ...(access.permissionLevel === "public"
      ? await publishedShelves(context)
      : []),
  ].sort(
    (left, right) =>
      left.priority - right.priority || left.id.localeCompare(right.id),
  );

  const post = types.find((type) => type.entityType === "post");
  if (post) {
    const audiences = postDraftAudiences(
      context,
      access,
      post.capabilities,
      workspaces,
    );
    if (audiences) post.noteDraftAudiences = audiences;
  }
  const groupings = studioGroupDescriptors(
    getDefinitions?.().groupings ?? {},
    new Set(
      types
        .map((type) => type.entityType)
        .filter((type) => isGroupingContributorType(context, type)),
    ),
  );
  const key = types.some((type) => type.entityType === "project")
    ? await configuredProjectGrouping(context)
    : null;
  const projectGrouping = groupings.find((group) => group.key === key)?.key;
  const definitions = types.find(
    (type) => type.entityType === "grouping-definitions",
  );
  // Only offer first-time setup. Never replace a document, even an invalid one.
  const projectSetup =
    !projectGrouping &&
    key &&
    access.permissionLevel === "admin" &&
    definitions?.count === 0 &&
    definitions.capabilities.canCreate
      ? key
      : undefined;
  return jsonResponse({
    types,
    workspaces,
    groupings,
    mediaCounts,
    projectGrouping,
    projectSetup,
  });
}
