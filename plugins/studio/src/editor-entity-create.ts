import {
  encodeEntityIdPath,
  canWriteGroups,
  canWriteVisibility,
  generateMarkdownWithFrontmatter,
  makesPublic,
  entityIdPathSchema,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  directorySyncPathContract,
  type directorySyncPathResponseSchema,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { isRawEntityType } from "./config";
import { projectFields, projectId } from "./entity/project";
import { configuredProjectGrouping } from "./project-binding";
import { admittedGroupDescriptor } from "./editor-groupings";
import {
  studioMutationOptions,
  recordStudioMutationAudit,
  makingPublicDenied,
  requireEntityAction,
} from "./editor-access";
import {
  rejectBodyForBodylessType,
  resolveStudioVisibility,
  splitEntityContent,
  stripStudioPolicyMetadata,
  statedGroups,
  withStudioPolicy,
} from "./editor-content";
import {
  type StudioRequestAccess,
  type EditorRouteOptions,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ConfirmSave } from "./save-receipts";
import {
  editorValidationResponse,
  frontmatterIssueResponse,
  validateAssignments,
} from "./editor-validation";
import type { StudioContext } from "./studio-context";
import { GROUP_FIELD, keepingGroups, requestedGroup } from "./group-notes";
import {
  prepareNoteDraft,
  readDraftSource,
  recordPostOrigin,
} from "./post-draft";
import { sourceNoteSchema } from "./note-draft-contract";
import {
  partitionFields,
  deserializeStudioEntity,
} from "./editor-entity-update";

const createEntityPayloadSchema = z.object({
  fromNote: sourceNoteSchema.optional(),
  entityType: z.string(),
  idPath: entityIdPathSchema.optional(),
  frontmatter: z.record(z.string(), z.unknown()),
  body: z.string().optional(),
});

const destinationPayloadSchema = createEntityPayloadSchema.extend({
  idPath: entityIdPathSchema,
});

function invalidCreatePayload(error: unknown, input: unknown): Response {
  const candidate =
    typeof input === "object" && input !== null && "idPath" in input
      ? input.idPath
      : null;
  const leafIndex = Array.isArray(candidate) ? candidate.length - 1 : 0;
  return jsonResponse(
    {
      error: "Invalid destination or entry fields",
      ...(error instanceof z.ZodError && {
        issues: error.issues.map((issue) => ({
          ...issue,
          path:
            issue.path[0] === "idPath"
              ? [
                  issue.path.length < 2 || issue.path[1] === leafIndex
                    ? "segment"
                    : "prefix",
                ]
              : issue.path,
        })),
      }),
    },
    400,
  );
}

type CreatePayload = z.infer<typeof createEntityPayloadSchema>;
type KeepingGroup = Awaited<ReturnType<typeof keepingGroups>>[number];

/**
 * A new entry written for a group: restricted, whatever else was sent, and
 * kept for that group once it is saved. Only one of the writer's own groups.
 */
async function forOwnGroup<Payload extends CreatePayload>(
  context: StudioContext,
  access: StudioRequestAccess,
  payload: Payload,
): Promise<{ payload: Payload; group?: KeepingGroup } | Response> {
  const name = requestedGroup(payload.frontmatter);
  if (!name) return { payload };
  const group = (await keepingGroups(context, access, payload.entityType)).find(
    (one) => one.name.toLowerCase() === name.toLowerCase(),
  );
  if (!group) {
    const message = "Choose one of your own groups.";
    return jsonResponse(
      { error: message, issues: [{ path: [GROUP_FIELD], message }] },
      400,
    );
  }
  return {
    payload: {
      ...payload,
      frontmatter: { ...payload.frontmatter, visibility: "restricted" },
    },
    group,
  };
}

/** Directory-sync is optional; only an explicit placement denial blocks creation. */
async function resolvePlacement(
  context: StudioContext,
  entityType: string,
  entityId: string,
  entity: Pick<BaseEntity, "metadata" | "content">,
): Promise<z.output<typeof directorySyncPathResponseSchema> | null> {
  const placement = await context.messaging.request(directorySyncPathContract, {
    entityType,
    entityId,
    metadata: entity.metadata,
    content: entity.content,
  });
  return placement.status === "answered" ? placement.data : null;
}

export async function handlePreviewDestination(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  let input: unknown;
  let payload: z.infer<typeof destinationPayloadSchema>;
  try {
    input = await request.json();
    payload = destinationPayloadSchema.parse(input);
  } catch (error) {
    return invalidCreatePayload(error, input);
  }
  if (!context.entities.getEffectiveFrontmatterSchema(payload.entityType))
    return jsonResponse({ error: "Unknown entity type" }, 404);
  const denied = await requireEntityAction(
    context,
    payload.entityType,
    "create",
    access,
  );
  if (denied) return denied;
  await context.entities.ensureGroupingsCurrent();
  const placed = await forOwnGroup(context, access, payload);
  if (placed instanceof Response) return placed;
  const entity = prepareStudioCreation(
    context,
    placed.payload,
    await defaultVisibility(context, access, payload.entityType),
  );
  if (entity instanceof Response) return entity;
  if (
    !placed.group &&
    !canWriteVisibility(access.permissionLevel, entity.visibility)
  )
    return jsonResponse({ error: "Cannot create at this visibility" }, 403);
  const publicDenied = await publishDenied(context, access, entity);
  if (publicDenied) return publicDenied;
  const entityId = encodeEntityIdPath(payload.idPath);
  const placement = await resolvePlacement(
    context,
    payload.entityType,
    entityId,
    entity,
  );
  const [first, ...rest] = payload.idPath;
  const encodedLeaf = encodeEntityIdPath([rest.at(-1) ?? first]);
  return jsonResponse({
    idPath: payload.idPath,
    entityId,
    entityLeaf: {
      start: entityId.length - encodedLeaf.length,
      end: entityId.length,
    },
    filePath: placement?.relativePath ?? null,
    fileLeaf: placement?.leaf ?? null,
    fileWritable: placement?.writable ?? null,
    fileOwner: placement?.owner ?? null,
  });
}

/**
 * Who reads a new entry that names no level: everyone, from someone who may
 * publish its type, and otherwise everyone invited in.
 */
export async function defaultVisibility(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
): Promise<BaseEntity["visibility"]> {
  return makesPublic(entityType, undefined, {}, context.entityService) &&
    canWriteVisibility(access.permissionLevel, "shared") &&
    (await makingPublicDenied(context, entityType, access))
    ? "shared"
    : "public";
}

/** The refusal of a new entry that would be public without the right to. */
async function publishDenied(
  context: StudioContext,
  access: StudioRequestAccess,
  entity: Pick<BaseEntity, "entityType" | "visibility">,
): Promise<Response | undefined> {
  return makesPublic(
    entity.entityType,
    undefined,
    entity,
    context.entityService,
  )
    ? (await makingPublicDenied(context, entity.entityType, access))?.response
    : undefined;
}

function prepareStudioCreation(
  context: StudioContext,
  payload: z.infer<typeof createEntityPayloadSchema>,
  fallback: BaseEntity["visibility"],
):
  | (Partial<BaseEntity> &
      Pick<BaseEntity, "entityType" | "content" | "metadata" | "visibility"> & {
        /** The groups the request names, for its writer's level to allow. */
        groups?: string[];
      })
  | Response {
  const { entityType } = payload;
  const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
  if (!schema)
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  const bodyError = rejectBodyForBodylessType(
    context,
    entityType,
    payload.body,
  );
  if (bodyError) return bodyError;
  const raw = isRawEntityType(entityType, context.entities);
  const domainFrontmatter = stripStudioPolicyMetadata(payload.frontmatter);
  if (raw && Object.keys(domainFrontmatter).length > 0)
    return jsonResponse(
      {
        error: `Entity type ${entityType} is raw markdown without frontmatter`,
      },
      400,
    );
  const visibility = resolveStudioVisibility(
    payload.frontmatter,
    context.entityService.getEntityTypeConfig(entityType).fixedVisibility ??
      fallback,
  );
  if (!visibility.success) return visibility.response;
  const bodyFields = raw ? undefined : context.shapes.bodyFields(entityType);
  const [headerFrontmatter, bodyFrontmatter] = partitionFields(
    domainFrontmatter,
    new Set(Object.keys(bodyFields?.schema.shape ?? {})),
  );
  // System visibility is validated separately, never by a strict domain schema.
  const frontmatter = raw
    ? z.object({}).safeParse({})
    : schema.safeParse(headerFrontmatter);
  if (!frontmatter.success)
    return frontmatterIssueResponse(frontmatter.error, domainFrontmatter);
  const bodyValues = bodyFields?.schema.safeParse(bodyFrontmatter);
  if (bodyValues && !bodyValues.success)
    return frontmatterIssueResponse(bodyValues.error, domainFrontmatter);
  const header = Object.fromEntries(
    Object.entries(frontmatter.data).filter(([key]) =>
      Object.hasOwn(schema.shape, key),
    ),
  );
  // The type writes the fields it keeps in its body into the new file.
  const body =
    bodyFields && bodyValues && Object.keys(bodyValues.data).length > 0
      ? splitEntityContent(
          entityType,
          bodyFields.write(
            generateMarkdownWithFrontmatter(payload.body ?? "", header),
            bodyValues.data,
          ),
          context,
        ).body
      : (payload.body ?? "");
  const named = statedGroups(
    payload.frontmatter,
    raw ? payload.body : undefined,
  );
  if (named instanceof Response) return named;
  const content = raw
    ? (payload.body ?? "")
    : generateMarkdownWithFrontmatter(
        body,
        withStudioPolicy(header, visibility.visibility, named.groups),
      );
  const parsed = deserializeStudioEntity(context, entityType, content);
  if (parsed instanceof Response) return parsed;
  return {
    ...parsed,
    ...(payload.idPath && { id: encodeEntityIdPath(payload.idPath) }),
    entityType,
    content,
    metadata: stripStudioPolicyMetadata(parsed.metadata ?? {}),
    visibility: visibility.visibility,
    ...named,
  };
}

export async function handleCreateEntity(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
  workspaceRegistry: EditorRouteOptions["workspaceRegistry"],
  getDefinitions?: EditorRouteOptions["getGroupingDefinitions"],
  confirm?: ConfirmSave,
): Promise<Response> {
  let payload: z.infer<typeof createEntityPayloadSchema>;
  let input: unknown;
  try {
    input = await request.json();
    payload = createEntityPayloadSchema.parse(input);
  } catch (error) {
    return invalidCreatePayload(error, input);
  }

  const { entityType } = payload;
  const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
  if (!schema) {
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  }

  const actionDenied = await requireEntityAction(
    context,
    entityType,
    "create",
    access,
  );
  if (actionDenied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "create",
      "denied",
      entityType,
      undefined,
      "entity-action-policy",
    );
    return actionDenied;
  }

  await context.entities.ensureGroupingsCurrent();
  if (entityType === "project") {
    const parsed = projectFields.safeParse(payload.frontmatter);
    if (!parsed.success) return invalidCreatePayload(parsed.error, payload);
    // A member asks to carry; only an admin names a carrier outright.
    const carrier = parsed.data.carrier?.[0];
    if (carrier && access.permissionLevel !== "admin")
      return jsonResponse(
        { error: "Only an admin decides who carries a project." },
        403,
      );
    if (
      carrier &&
      !(await context.assignableMembers()).some(
        (member) => `user:${member.id}` === carrier,
      )
    )
      return jsonResponse(
        {
          error: "Choose an assignable member.",
          issues: [
            { path: ["carrier"], message: "Choose an assignable member." },
          ],
        },
        400,
      );
    const key = await configuredProjectGrouping(context);
    const descriptor =
      key === parsed.data.grouping
        ? await admittedGroupDescriptor(context, access, key, getDefinitions)
        : undefined;
    if (!descriptor)
      return jsonResponse(
        { error: "The project grouping is not configured." },
        400,
      );
    if (
      descriptor.rules?.values &&
      !descriptor.rules.values.includes(parsed.data.value)
    )
      return jsonResponse(
        { error: "Choose a value from the project grouping." },
        400,
      );
    const id = projectId(parsed.data);
    if (payload.idPath && encodeEntityIdPath(payload.idPath) !== id)
      return jsonResponse(
        { error: "Project addresses are determined by their grouping value." },
        400,
      );
    payload.idPath = [id];
  }
  let source: BaseEntity | undefined;
  if (payload.fromNote) {
    const draft = await prepareNoteDraft(context, access, workspaceRegistry, {
      ...payload,
      fromNote: payload.fromNote,
    });
    if (draft instanceof Response) return draft;
    source = draft.source;
    payload = { ...payload, body: draft.body, frontmatter: draft.frontmatter };
  }
  const placed = await forOwnGroup(context, access, payload);
  if (placed instanceof Response) return placed;
  payload = placed.payload;
  const { group } = placed;
  const entity = prepareStudioCreation(
    context,
    payload,
    await defaultVisibility(context, access, entityType),
  );
  if (entity instanceof Response) return entity;
  // Another group's entry is an Admin's to write; one's own is chosen above.
  if (
    !canWriteGroups(
      access.permissionLevel,
      group && [group.name],
      entity.groups,
    )
  ) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "create",
      "denied",
      entityType,
      undefined,
      "visibility-policy",
    );
    return jsonResponse(
      { error: "Only an Admin can keep an entry for another group." },
      403,
    );
  }
  // Written with its group, so it is never saved as one nobody was given.
  if (group) entity.groups = [...(entity.groups ?? []), group.name];
  // A member writes for their own group what their role alone may not.
  if (
    !group &&
    !canWriteVisibility(access.permissionLevel, entity.visibility)
  ) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "create",
      "denied",
      entityType,
      undefined,
      "visibility-policy",
    );
    return jsonResponse(
      {
        error: `Cannot set entity visibility to "${entity.visibility}" at ${access.permissionLevel} permission.`,
      },
      403,
    );
  }

  const assignmentError = await validateAssignments(
    context,
    schema,
    payload.frontmatter,
  );
  if (assignmentError) return assignmentError;

  // Recheck at the persistence boundary after adapter-derived policy fields.
  const persistenceDenied =
    (await requireEntityAction(context, entityType, "create", access)) ??
    (await publishDenied(context, access, entity));
  if (persistenceDenied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "create",
      "denied",
      entityType,
      undefined,
      "entity-action-policy",
    );
    return persistenceDenied;
  }

  if (payload.idPath) {
    const placement = await resolvePlacement(
      context,
      entityType,
      encodeEntityIdPath(payload.idPath),
      entity,
    );
    if (placement?.writable === false) {
      await recordStudioMutationAudit(
        recordAuditEvent,
        access,
        "create",
        "denied",
        entityType,
        undefined,
        "invalid-placement",
      );
      if (placement.nameTooLong)
        return jsonResponse(
          {
            error: "This name is too long for a file.",
            issues: [{ path: ["segment"], message: "Choose a shorter name." }],
          },
          400,
        );
      const nested = payload.idPath.length > 1;
      const reason = placement.owner
        ? `reads as ${placement.owner.entityType}/${placement.owner.id}`
        : "was refused by directory-sync";
      return jsonResponse(
        {
          error: `This destination cannot be exported: ${placement.relativePath} ${reason}.`,
          issues: [
            {
              path: [nested ? "prefix" : "segment"],
              message: nested
                ? "Choose a different folder for this entry."
                : "Choose a different segment.",
            },
          ],
        },
        400,
      );
    }
  }

  if (source) {
    // Placement may have waited on another plugin. Recheck before writing.
    const current = await readDraftSource(context, access, source);
    if (current instanceof Response) return current;
    entity.created = new Date().toISOString();
    // The draft is the note's own text: what another brain shared, it is too.
    if (source.fromBrains) entity.fromBrains = source.fromBrains;
  }
  // Explicit paths are create-if-absent; other creation flows retain server-derived IDs.
  let result;
  try {
    result = await context.entityService.createEntity({
      entity,
      options: {
        ...studioMutationOptions(access),
        ...(payload.idPath && { conditionalWrite: { expectedRevision: null } }),
        // The editor saves the whole document: its fields above its body.
        contentForm: "document",
        // Settled above: an admin named an assignable carrier, or nobody did.
        ...(entityType === "project" &&
          access.permissionLevel === "admin" && {
            guardedFields: ["carrier"],
          }),
      },
    });
  } catch (error) {
    const invalid = editorValidationResponse(
      error,
      payload.idPath && "segment",
    );
    if (invalid) return invalid;
    // The packed plugin and source runtime can carry separate class copies.
    // Match the entity-service error's stable name, not constructor identity.
    if (error instanceof Error && error.name === "EntityWriteConflictError")
      return entityType === "project"
        ? jsonResponse(
            {
              error: "A project for this value already exists.",
              issues: [
                {
                  path: ["value"],
                  message: "A project for this value already exists.",
                },
              ],
            },
            409,
          )
        : jsonResponse(
            {
              error: "An entry already exists at this destination.",
              issues: [
                { path: ["segment"], message: "Choose a different segment." },
              ],
            },
            409,
          );
    throw error;
  }
  if (group) {
    const address = { entityType, id: result.entityId };
    try {
      await context
        .entitySharing()
        .keep(access.principal, address, group.groupId);
    } catch {
      // Unkept it would be an Admin's alone, and lost to its writer.
      await context.entityService.deleteEntity({
        ...address,
        options: studioMutationOptions(access),
      });
      await recordStudioMutationAudit(
        recordAuditEvent,
        access,
        "create",
        "denied",
        entityType,
        undefined,
        "visibility-policy",
      );
      return jsonResponse(
        {
          error: `Could not keep this for ${group.name}. Nothing was saved. Try again.`,
        },
        409,
      );
    }
  }
  await recordStudioMutationAudit(
    recordAuditEvent,
    access,
    "create",
    "allowed",
    entityType,
    result.entityId,
  );

  if (
    source &&
    entity.created &&
    !(await recordPostOrigin(context, result.entityId, entity.created, source))
  )
    // The post is already saved. Do not invite a second create.
    return jsonResponse(
      {
        entityId: result.entityId,
        jobId: result.jobId,
        sourceLinkFailed: true,
      },
      201,
    );
  const receipt = { entityId: result.entityId, jobId: result.jobId };
  confirm?.({ entityType, ...receipt });
  return jsonResponse(receipt, 201);
}
