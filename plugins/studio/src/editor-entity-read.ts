import {
  heldFromPublic,
  type BaseEntity,
  type EntityIdPath,
  type GetEntityRequest,
} from "@brains/sdk/internal/entity-runtime";
import { createArtifactResponse } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { isRawEntityType } from "./config";
import { STUDIO_THUMBNAIL_WIDTH } from "./studio-thumbnail";
import { entryAccessFields } from "./access-fields";
import { getTypeCapabilities } from "./editor-access";
import { toStudioWorkspaceActor } from "./editor-access";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { readLibraryView } from "./library-view";
import { splitEntityContent } from "./editor-content";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { projectMembership } from "./project-selection";
import { jsonResponse } from "./editor-response";
import { otherBrainsDisclosure } from "./other-brains";
import { sharingDisclosure } from "./record-sharing";
import {
  containedTypeOf,
  containerPage,
  type HierarchyQueryBase,
} from "./container-hierarchy";
import { titleFolders } from "./folder-titles";
import { entryVersions } from "./editor-translations";
import {
  entryBodyFields,
  pageTextsOf,
  sectionReference,
} from "./section-fields";
import {
  studioCollectionQuerySchema,
  studioCollectionQueryFromParams,
} from "./collection-query";
import { recordMakerDisclosure } from "./record-maker";
import type { StudioContext } from "./studio-context";
import { postSourceId } from "./post-draft";
import { entityDisplayTitle } from "./entity-display-title";
import {
  GROUP_FIELD,
  groupOf,
  keepingGroups,
  ownView,
  readWorkEntity,
} from "./group-notes";

/**
 * Authoring reads preserve source; rendering must never change a save draft.
 * The source is the stored document, frontmatter included, which a declared
 * type's ordinary reads leave out.
 */
export function readEditorEntity(
  context: StudioContext,
  request: GetEntityRequest,
): Promise<BaseEntity | null> {
  return context.entityService.getEntityRaw({ ...request, source: true });
}

const imagePreviewQuerySchema = z.object({
  id: z.string().min(1),
  width: z.literal(String(STUDIO_THUMBNAIL_WIDTH)).optional(),
});

/**
 * A thumbnail-sized WebP of a raster image. A format the resizer cannot read,
 * such as SVG, keeps its original response.
 */
async function thumbnailResponse(response: Response): Promise<Response> {
  if (
    !/^image\/(png|jpeg|webp|gif|avif)$/i.test(
      response.headers.get("Content-Type") ?? "",
    )
  )
    return response;
  const source = new Uint8Array(await response.arrayBuffer());
  try {
    const bytes = await new Bun.Image(source)
      .resize(STUDIO_THUMBNAIL_WIDTH, undefined, { withoutEnlargement: true })
      .webp({ quality: 80 })
      .bytes();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(bytes.byteLength),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    // An image the resizer cannot decode is still shown, at full size.
    return new Response(source, { headers: response.headers });
  }
}

/**
 * Binary images are readable for previews, not editable frontmatter types.
 * The bytes stream from storage for the image read at the caller's scope;
 * the client never sees an asset reference.
 */
export async function handleGetImagePreview(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const query = imagePreviewQuerySchema.safeParse({
    id: params.get("id"),
    width: params.get("width") ?? undefined,
  });
  if (!query.success)
    return jsonResponse(
      {
        error: params.get("id")
          ? `Images are served whole or ${STUDIO_THUMBNAIL_WIDTH}px wide`
          : "Image id is required",
      },
      400,
    );
  const image = context.entityService.getEntityTypes().includes("image")
    ? await context.entityService.getEntityRaw({
        entityType: "image",
        id: query.data.id,
        ...(await ownView(context, access)),
      })
    : null;
  const response =
    image &&
    (await createArtifactResponse(context.entityService, {
      entityType: "image",
      id: image.id,
      entity: image,
      disposition: "inline",
    }));
  if (!response) return jsonResponse({ error: "Image unavailable" }, 404);
  const served = query.data.width
    ? await thumbnailResponse(response)
    : response;
  // Studio API responses are never cached, previews included.
  served.headers.set("Cache-Control", "no-store");
  return served;
}

/** Each listed collection's member count, for a type that collects entries. */
type MemberCounts = (
  entityType: string,
  entities: BaseEntity[],
) => Promise<ReadonlyMap<string, { count: number; label: string }> | null>;

export async function handleGetEntities(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  memberCounts?: MemberCounts,
  defaultNoteVisibility?: EditorRouteOptions["defaultNoteVisibility"],
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const entityType = params.get("type");
  if (!entityType) {
    return jsonResponse({ error: "type query parameter is required" }, 400);
  }
  if (!(await getTypeCapabilities(context, entityType, access))) {
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  }

  const id = params.get("id");
  if (id) {
    const work = await readWorkEntity(context, access, { entityType, id });
    if (!work) {
      return jsonResponse({ error: `Entity not found: ${id}` }, 404);
    }
    const { entity } = work;
    const group = groupOf(work);
    // Note editors briefly reuse their raw document layout, never its access
    // choices. Resolve those with the fresh entry, including group membership.
    const accessFields = await entryAccessFields(
      context,
      access,
      work,
      defaultNoteVisibility,
    );
    const offersGroup =
      work.viaGroup ||
      (accessFields
        ? accessFields.some((field) => field.name === GROUP_FIELD)
        : (await keepingGroups(context, access, entityType)).length > 0);
    const { frontmatter, body } = splitEntityContent(
      entityType,
      entity.content,
      context,
    );
    // Fields the type keeps in its body are edited beside its header.
    const bodyFields = isRawEntityType(entityType, context.entities)
      ? undefined
      : await entryBodyFields(context, entity);
    // A type with translatable texts opens with its language versions. A
    // version is never kept for a group, so a group's entry has none to offer.
    const versions = work.viaGroup
      ? undefined
      : await entryVersions(context, entity, access);
    const sourceNoteId = await postSourceId(context, access, entity);
    const superseded =
      entity.metadata["superseded"] === true ||
      entity.metadata["status"] === "superseded";
    const address = entity.metadata["supersededBy"];
    let replacement: { entityType: string; id: string } | undefined;
    if (superseded && typeof address === "string") {
      // Memory stores a same-type id. A cross-type address splits only once: ids may include folders.
      const separator =
        entity.metadata["status"] === "superseded" ? -1 : address.indexOf("/");
      const type = separator < 0 ? entityType : address.slice(0, separator);
      const id = address.slice(separator + 1);
      if (
        id &&
        (await getTypeCapabilities(context, type, access)) &&
        (await readEditorEntity(context, {
          entityType: type,
          id,
          visibilityScope: access.visibilityScope,
        }))
      ) {
        replacement = { entityType: type, id };
      }
    }
    // A site text in another language opens beside the default language's.
    const reference = await sectionReference(
      context,
      entity,
      await ownView(context, access),
    );
    return jsonResponse({
      entity: {
        id: entity.id,
        entityType: entity.entityType,
        // The editor contract always carries the authoritative system field,
        // even though public and raw entities omit it from stored markdown.
        frontmatter: {
          ...frontmatter,
          ...bodyFields?.read(entity.content),
          visibility: entity.visibility,
          // Only where the editor offers a group; see groupOf.
          ...(offersGroup && group !== undefined && { [GROUP_FIELD]: group }),
        },
        displayTitle: entityDisplayTitle(context, entity),
        ...(accessFields && { accessFields }),
        body,
        contentHash: entity.contentHash,
        created: entity.created,
        updated: entity.updated,
        ...(sourceNoteId && { sourceNoteId }),
        ...(superseded && { superseded, replacement }),
        ...(entity.frozen && { frozen: true }),
        ...(heldFromPublic(
          entity,
          context.entities.getEffectiveFrontmatterSchema(entityType),
        ) && { heldFromPublic: true }),
        ...(versions && { versions }),
        ...(reference && { reference }),
        ...(await sharingDisclosure(context, access, entity)),
        ...otherBrainsDisclosure(access, entity),
        ...(await recordMakerDisclosure(context, entity)),
      },
    });
  }

  const query = studioCollectionQuerySchema.safeParse(
    studioCollectionQueryFromParams(params),
  );
  if (!query.success) {
    return jsonResponse({ error: "Invalid entity page" }, 400);
  }
  if (query.data.projectId !== undefined)
    return jsonResponse(
      { error: "Use the Library for project selections" },
      400,
    );

  const filter = {
    ...(await ownView(context, access)),
    ...(query.data.visibility !== "all"
      ? { visibility: query.data.visibility }
      : {}),
    ...(query.data.q
      ? {
          contentContains: query.data.q,
          currentOnly: query.data.status !== "superseded",
        }
      : {}),
    ...(query.data.status ? { metadata: { status: query.data.status } } : {}),
  };
  const [entities, total] = await Promise.all([
    context.entityService.listEntities({
      entityType,
      options: {
        source: true,
        offset: query.data.offset,
        limit: query.data.limit,
        sortFields: [
          {
            field: query.data.sort.startsWith("created")
              ? "created"
              : "updated",
            direction: query.data.sort.endsWith("asc") ? "asc" : "desc",
          },
        ],
        filter,
      },
    }),
    context.entityService.countEntities({ entityType, options: { filter } }),
  ]);
  const counts = (await memberCounts?.(entityType, entities)) ?? null;
  return jsonResponse({
    total,
    entities: entities.map((entity) => {
      const members = counts?.get(entity.id);
      const { frontmatter } = splitEntityContent(
        entityType,
        entity.content,
        context,
      );
      return {
        id: entity.id,
        entityType: entity.entityType,
        frontmatter: { ...frontmatter, visibility: entity.visibility },
        displayTitle: entityDisplayTitle(context, entity),
        updated: entity.updated,
        ...(members && { members }),
      };
    }),
  });
}

export async function handleGetEntityHierarchy(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  registry?: StudioWorkspaceRegistry,
  memberCounts?: MemberCounts,
  getDefinitions?: EditorRouteOptions["getGroupingDefinitions"],
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const entityType = params.get("type");
  if (!entityType)
    return jsonResponse({ error: "type query parameter is required" }, 400);
  if (!(await getTypeCapabilities(context, entityType, access)))
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  const principal = request.headers.get("X-Studio-Principal");
  if (
    (principal !== null || params.has("projectId")) &&
    principal !== access.principal.userId
  )
    return jsonResponse({ error: "Selection unavailable" }, 404);
  const query = studioCollectionQuerySchema.safeParse(
    studioCollectionQueryFromParams(params),
  );
  if (!query.success)
    return jsonResponse({ error: "Invalid folder query" }, 400);
  const { prefix, scope, q, visibility, status, sort, limit, offset, place } =
    query.data;
  const metadata: Record<string, string> = status ? { status } : {};
  if (place) {
    if (params.getAll("place").length !== 1)
      return jsonResponse({ error: "Invalid place" }, 400);
    const workspaces = await registry?.listDescriptors(
      toStudioWorkspaceActor(access),
    );
    const field = workspaces?.find(
      ({ lifecycle }) =>
        lifecycle?.entityType === entityType && lifecycle.libraryViews?.map,
    )?.lifecycle?.libraryViews?.map?.place;
    if (!field || field === "status")
      return jsonResponse({ error: "Place filter unavailable" }, 404);
    metadata[field] = place;
  }
  const view = await ownView(context, access);
  const base: HierarchyQueryBase = {
    ...view,
    source: true,
    filter: {
      ...(q && { contentContains: q, currentOnly: status !== "superseded" }),
      ...(visibility !== "all" && { visibility }),
      ...((status || place) && { metadata }),
    },
    sortFields: [
      {
        field: sort.startsWith("created") ? "created" : "updated",
        direction: sort.endsWith("asc") ? "asc" : "desc",
      },
    ],
    signal: request.signal,
  };
  const searching = scope === "collection" || Boolean(q);
  // An entry's own type decides how it reads: a container's collection holds
  // its contents too.
  const summaryOf =
    (counts: ReadonlyMap<string, { count: number; label: string }> | null) =>
    ({
      entity,
      path,
    }: {
      entity: BaseEntity;
      path: EntityIdPath;
    }): Record<string, unknown> => {
      const members =
        entity.entityType === entityType ? counts?.get(entity.id) : undefined;
      return {
        id: entity.id,
        entityType: entity.entityType,
        path,
        frontmatter: {
          ...splitEntityContent(entity.entityType, entity.content, context)
            .frontmatter,
          visibility: entity.visibility,
        },
        displayTitle: entityDisplayTitle(context, entity),
        updated: entity.updated,
        ...(members && { members }),
      };
    };
  // A collection's rows say how many entries each holds.
  const countsOf = async (
    entities: Array<{ entity: BaseEntity }>,
  ): Promise<ReadonlyMap<string, { count: number; label: string }> | null> =>
    (await memberCounts?.(
      entityType,
      entities
        .map(({ entity }) => entity)
        .filter((entity) => entity.entityType === entityType),
    )) ?? null;
  try {
    const contained = await containedTypeOf(context, entityType, access);
    let project;
    if (params.has("projectId")) {
      const [id, ...extra] = params.getAll("projectId");
      if (
        !id ||
        extra.length ||
        scope !== "collection" ||
        prefix ||
        contained !== undefined ||
        params.getAll("scope").length !== 1 ||
        params.getAll("type").length !== 1
      )
        return jsonResponse({ error: "Invalid project selection" }, 400);
      const membership = await projectMembership(
        context,
        access,
        getDefinitions,
        view,
        id,
        entityType,
      );
      if (membership instanceof Response) return membership;
      project = { id, ...membership };
      base.membership = {
        grouping: membership.grouping,
        value: membership.value,
      };
    }
    if (params.has("libraryView") || params.has("presentation")) {
      if (contained !== undefined)
        return jsonResponse({ error: "View unavailable" }, 404);
      return await readLibraryView(
        context,
        registry,
        access,
        request,
        entityType,
        base,
        query.data,
      );
    }
    if (contained !== undefined) {
      const page = await containerPage(context, {
        container: entityType,
        contained,
        prefix: scope === "collection" ? null : prefix,
        searching,
        limit,
        offset,
        base,
        titleOf: (entity) => entityDisplayTitle(context, entity),
      });
      const titled = await titleFolders(context, {
        entityType: contained,
        prefix: page.prefix,
        folders: page.folders,
        view,
        signal: request.signal,
      });
      // The container names its own folder; its contents name the rest.
      const trail = titled.trail.map(
        (title, index) => page.trail?.[index] ?? title,
      );
      return jsonResponse({
        prefix: page.prefix,
        folders: titled.folders,
        total: page.total,
        entities: page.entities.map(summaryOf(await countsOf(page.entities))),
        ...(trail.some((title) => title !== null) && { trail }),
      });
    }
    const page = await context.entityService.queryEntityHierarchy({
      ...base,
      entityType,
      prefix: scope === "collection" ? null : prefix,
      limit,
      offset,
      includeDescendants: searching,
    });
    const titled = await titleFolders(context, {
      entityType,
      prefix: page.prefix,
      folders: page.folders,
      view,
      signal: request.signal,
    });
    // A page of site texts in another language says which it still lacks.
    const pageTexts = searching
      ? undefined
      : await pageTextsOf(context, entityType, page.prefix, view);
    return jsonResponse({
      prefix: page.prefix,
      folders: titled.folders,
      total: page.totalEntities,
      ...(project && { project }),
      entities: page.entities.map(summaryOf(await countsOf(page.entities))),
      ...(titled.trail.some((title) => title !== null) && {
        trail: titled.trail,
      }),
      ...(pageTexts && { pageTexts }),
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return jsonResponse({ error: "Invalid folder prefix" }, 400);
    throw error;
  }
}
