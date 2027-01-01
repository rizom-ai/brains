import {
  commentFollowContract,
  recordConflictContract,
} from "@brains/contracts";
import {
  canWriteGroups,
  canWriteVisibility,
  groupsAtVisibility,
  editableFieldsOf,
  generateMarkdownWithFrontmatter,
  isUnreadField,
  makesPublic,
  preserveSourceFrontmatter,
  requiredUpdateActions,
  sameGroups,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { stableJson } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { isRawEntityType } from "./config";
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
import { checkAudience, withSharingWrite } from "./record-sharing";
import {
  editorValidationResponse,
  frontmatterIssueResponse,
  validateAssignments,
} from "./editor-validation";
import { entryBodyFields } from "./section-fields";
import type { StudioContext } from "./studio-context";
import {
  keptHereReview,
  reviewedOptions,
  statedBrains,
  writtenFromPayload,
} from "./other-brains";
import { readEditorEntity } from "./editor-entity-read";
import {
  groupOf,
  ownView,
  readWorkEntity,
  requestedGroup,
} from "./group-notes";

const updateEntityPayloadSchema = z.object({
  audience: z.string().length(64).optional(),
  entityType: z.string(),
  id: z.string(),
  frontmatter: z.record(z.string(), z.unknown()),
  body: z.string().optional(),
  /**
   * Content hash of the version the edit started from. Required: a save
   * over a newer version is kept as a conflict, never written blind.
   */
  baseContentHash: z.string().min(1),
  ...writtenFromPayload,
});

const deleteEntityPayloadSchema = z.object({
  confirmed: z.literal(true),
  /**
   * Content hash of the version the person saw when they chose delete.
   * Required: a delete over a newer version is refused, never done blind.
   */
  baseContentHash: z.string().min(1),
});

/**
 * A save's fields, of the header or of the body, with those the brain owns
 * as the stored record holds them: the fields the schema declares that a
 * caller may not set, which the form shows read-only or leaves out. A value
 * a save carries for one is dropped.
 */
function withStoredBrainOwnedFields(
  schema: z.ZodObject<z.ZodRawShape>,
  stored: Record<string, unknown>,
  saved: Record<string, unknown>,
): Record<string, unknown> {
  const editable = editableFieldsOf(schema).shape;
  const brainOwned = (key: string): boolean =>
    Object.hasOwn(schema.shape, key) && !Object.hasOwn(editable, key);
  return Object.fromEntries([
    ...Object.entries(saved).filter(([key]) => !brainOwned(key)),
    ...Object.entries(stored).filter(([key]) => brainOwned(key)),
  ]);
}

/**
 * The fields of a header a save leaves as its file states them, though the
 * type reads nothing there, such as `status: done` on a note: they stay in
 * the file as written, and are no reason to refuse an edit of the rest.
 */
function unreadFields(
  schema: z.ZodObject<z.ZodRawShape>,
  stored: Record<string, unknown>,
  header: Record<string, unknown>,
): z.ZodObject<z.ZodRawShape> {
  return z.object(
    Object.fromEntries(
      Object.entries(schema.shape).filter(
        ([key]) =>
          Object.hasOwn(stored, key) &&
          Object.hasOwn(header, key) &&
          isUnreadField({ frontmatterSchema: schema }, key, stored[key]) &&
          stableJson(header[key]) === stableJson(stored[key]),
      ),
    ),
  );
}

export async function handleUpdateEntity(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
  confirm?: ConfirmSave,
): Promise<Response> {
  let payload: z.infer<typeof updateEntityPayloadSchema>;
  try {
    payload = updateEntityPayloadSchema.parse(await request.json());
  } catch {
    return jsonResponse({ error: "Invalid update payload" }, 400);
  }

  return withSharingWrite(context, payload, () =>
    saveStudioEntity(context, payload, access, recordAuditEvent, confirm),
  );
}

async function saveStudioEntity(
  context: StudioContext,
  payload: z.infer<typeof updateEntityPayloadSchema>,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
  confirm?: ConfirmSave,
): Promise<Response> {
  const { entityType, id } = payload;
  const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
  if (!schema) {
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  }

  const work = await readWorkEntity(context, access, { entityType, id });
  if (!work) {
    return jsonResponse({ error: `Entity not found: ${id}` }, 404);
  }
  const { entity: existing, viaGroup, keptFor } = work;

  if (existing.frozen) return frozenEntry();
  const bodyError = rejectBodyForBodylessType(
    context,
    entityType,
    payload.body,
  );
  if (bodyError) return bodyError;

  const raw = isRawEntityType(entityType, context.entities);
  const domainFrontmatter = stripStudioPolicyMetadata(payload.frontmatter);
  if (raw && Object.keys(domainFrontmatter).length > 0) {
    return jsonResponse(
      {
        error: `Entity type ${entityType} is raw markdown without frontmatter`,
      },
      400,
    );
  }

  const visibility = resolveStudioVisibility(
    payload.frontmatter,
    existing.visibility,
  );
  if (!visibility.success) return visibility.response;

  // Fields the type keeps in its body arrive beside its header's; each part
  // is checked against its own schema.
  const bodyFields = raw ? undefined : await entryBodyFields(context, existing);
  const bodyKeys = new Set(Object.keys(bodyFields?.schema.shape ?? {}));
  const [headerFrontmatter, bodyFrontmatter] = partitionFields(
    domainFrontmatter,
    bodyKeys,
  );

  const source = splitEntityContent(entityType, existing.content, context);
  // Fields the brain owns, such as a prepared suggestion or where a record
  // came from, are not a save's to set: they keep what the stored record
  // holds.
  const header = raw
    ? {}
    : withStoredBrainOwnedFields(schema, source.frontmatter, headerFrontmatter);

  const unread = unreadFields(schema, source.frontmatter, header);

  // Validate before anything is written — field-level errors go back to
  // the form, the entity service is never called with invalid frontmatter.
  const frontmatter = raw
    ? z.object({}).safeParse({})
    : // `visibility` is a system field in the editor projection. It is
      // resolved above and must not reach a strict domain schema.
      schema.safeParse(
        Object.fromEntries(
          Object.entries(header).filter(
            ([key]) => !Object.hasOwn(unread.shape, key),
          ),
        ),
      );
  if (!frontmatter.success)
    return frontmatterIssueResponse(frontmatter.error, domainFrontmatter);
  // The body fields the brain owns, such as a peer's card, keep what the
  // stored file holds, as the header's do.
  const bodyValues = bodyFields?.schema.safeParse(
    withStoredBrainOwnedFields(
      bodyFields.schema,
      bodyFields.read(existing.content),
      bodyFrontmatter,
    ),
  );
  if (bodyValues && !bodyValues.success)
    return frontmatterIssueResponse(bodyValues.error, domainFrontmatter);

  // The type writes the fields it keeps in its body into the stored file;
  // one a save leaves out goes, as a cleared header field does. A site
  // text's template refuses what it would not read back.
  let written: string | undefined;
  try {
    written = bodyValues
      ? bodyFields?.write(existing.content, bodyValues.data)
      : undefined;
  } catch (error) {
    return jsonResponse({ error: getErrorMessage(error) }, 400);
  }
  const body = bodyValues
    ? splitEntityContent(entityType, written ?? existing.content, context).body
    : (payload.body ?? source.body);
  const claimedFields = Object.fromEntries(
    Object.entries(frontmatter.data).filter(([key]) =>
      Object.hasOwn(schema.shape, key),
    ),
  );
  // The fields name them, or a raw document does in its own header.
  const named = statedGroups(payload.frontmatter, raw ? body : undefined);
  if (named instanceof Response) return named;
  const groups = named.groups ?? existing.groups;
  const serialized = raw
    ? body
    : generateMarkdownWithFrontmatter(
        body,
        withStudioPolicy(claimedFields, visibility.visibility, groups),
      );
  // An unparseable definition document cannot supply unclaimed fields. Its
  // full source was shown for explicit repair; the replacement passed strict
  // validation above and still goes through permissions and stale-write checks.
  const content =
    raw || source.malformed
      ? serialized
      : preserveSourceFrontmatter(
          existing.content,
          serialized,
          schema,
          [],
          [],
          [],
          { frontmatterSchema: unread },
        );

  // Re-derive adapter fields (metadata, visibility, etc.) from the finalized
  // content before applying policy. Incoming form data is never the authority.
  const parsed = deserializeStudioEntity(context, entityType, content);
  if (parsed instanceof Response) return parsed;
  const entity: BaseEntity = {
    ...existing,
    ...parsed,
    id: existing.id,
    entityType: existing.entityType,
    content,
    metadata: stripStudioPolicyMetadata(parsed.metadata ?? existing.metadata),
    visibility: visibility.visibility,
    groups: groupsAtVisibility(groups, visibility.visibility),
  };

  // Every action the save needs: publishing is not permission to edit.
  // Making it public is publishing it, refused in those words.
  const toPublic = makesPublic(
    entityType,
    existing,
    entity,
    context.entityService,
  );
  const deniedAction = async (): Promise<Response | undefined> => {
    const refusals = await Promise.all(
      requiredUpdateActions(
        entityType,
        existing,
        entity,
        context.entityService,
      ).map(async (action) =>
        action === "publish" && toPublic
          ? (await makingPublicDenied(context, entityType, access))?.response
          : requireEntityAction(context, entityType, action, access),
      ),
    );
    return refusals.find((denied) => denied instanceof Response) ?? undefined;
  };
  const actionDenied = await deniedAction();
  if (actionDenied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      id,
      "entity-action-policy",
    );
    return actionDenied;
  }

  // A member may move a group's entry out to a wider level, and nothing
  // else: not to another group, nor off the group while it stays restricted.
  // An editor's save moves nothing into a group either.
  const group = groupOf(work);
  const asked = requestedGroup(payload.frontmatter);
  const movesOut = viaGroup && entity.visibility !== existing.visibility;
  const moved =
    // Naming another group, or dropping one, is an Admin's. A record moved
    // out goes on naming the group it is kept for.
    !canWriteGroups(access.permissionLevel, existing.groups, named.groups) ||
    (asked !== undefined &&
      asked.toLowerCase() !== group?.toLowerCase() &&
      !(asked === "" && movesOut));
  if (moved) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      id,
      "visibility-policy",
    );
    return jsonResponse(
      {
        error: group
          ? `This is kept for ${group}. ${
              canWriteVisibility(access.permissionLevel, "shared")
                ? "You can share it with everyone invited in; only"
                : "Only"
            } an Admin gives it to another group or takes it from this one.`
          : "Keeping an entry for a group is chosen when it is written. Later an Admin changes it.",
      },
      403,
    );
  }
  if (
    (!viaGroup || movesOut) &&
    !canWriteVisibility(access.permissionLevel, entity.visibility)
  ) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      id,
      "visibility-policy",
    );
    return jsonResponse(
      {
        error: movesOut
          ? `This is kept for ${keptFor.map(({ name }) => name).join(" and ")}. Your account does not read what is shared with everyone invited in, so it cannot move this there: ask an Admin.`
          : `Cannot set entity visibility to "${entity.visibility}" at ${access.permissionLevel} permission.`,
      },
      403,
    );
  }

  const assignmentError = await validateAssignments(
    context,
    schema,
    claimedFields,
    source.frontmatter,
  );
  if (assignmentError) return assignmentError;

  // An edit taken back out holds nothing of the answer it came from.
  const brains =
    content === existing.content
      ? []
      : await statedBrains(context, payload.writtenFrom ?? []);
  if (brains.length > 0)
    entity.fromBrains = [...(existing.fromBrains ?? []), ...brains];
  const reviewKeptHere = (): Response | undefined =>
    keptHereReview(access, existing, brains, payload.keepHere === true);

  // Another writer (an agent, a drive, a file import) may have changed this
  // entity since it was opened. The edit is then kept as a conflict before
  // the save is refused: until now it lived only in the browser tab.
  if (payload.baseContentHash !== existing.contentHash) {
    // An edit that changes nothing is a save, whatever version it started
    // from: a second click on Save, or a retry of one that went through.
    if (
      content === existing.content &&
      entity.visibility === existing.visibility &&
      sameGroups(entity.groups, existing.groups)
    ) {
      confirm?.({ entityType, entityId: id, jobId: "", skipped: true });
      return jsonResponse({ entityId: id, jobId: "", skipped: true });
    }
    // Told before the version is kept for later, as before it is saved:
    // applying it is no way round what saving it needs.
    return (
      reviewKeptHere() ??
      staleStudioSave(context, access, {
        existing,
        base: payload.baseContentHash,
        text: content,
        declared: entity.visibility,
        brains,
      })
    );
  }

  const keptHere = reviewKeptHere();
  if (keptHere) return keptHere;

  const disclosure = await checkAudience(
    context,
    access,
    existing,
    entity.visibility,
    payload.audience,
  );
  if (disclosure) return disclosure;

  const persistenceDenied = await deniedAction();
  if (persistenceDenied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      id,
      "entity-action-policy",
    );
    return persistenceDenied;
  }

  let result;
  try {
    result = await context.entityService.updateEntity({
      entity,
      options: reviewedOptions(existing, brains, {
        ...studioMutationOptions(access),
        // The check above and this write are one: a change made between
        // them is not overwritten.
        expectedContentHash: payload.baseContentHash,
        // The editor saves the whole document: its fields above its body.
        contentForm: "document" as const,
      }),
    });
  } catch (error) {
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    throw error;
  }
  if (result.skipReason === "content-conflict") {
    return staleStudioSave(context, access, {
      existing,
      base: payload.baseContentHash,
      text: content,
      declared: entity.visibility,
      brains,
    });
  }
  await recordStudioMutationAudit(
    recordAuditEvent,
    access,
    "update",
    "allowed",
    entityType,
    id,
  );
  // Comments on the entry follow their passages through this edit: a save
  // holds both versions, which a change heard of afterwards does not. A
  // brain that keeps no comments answers nothing, and nothing is lost.
  if (!result.skipped) {
    await context.messaging
      .request(commentFollowContract, {
        entityType,
        entityId: id,
        before: existing.content,
        after: content,
      })
      .catch(() => undefined);
  }
  // skipped: the content was already stored byte-identically — no event is
  // emitted, so nothing flows down the export/commit pipeline.
  const receipt = {
    entityId: result.entityId,
    jobId: result.jobId,
    skipped: result.skipped,
  };
  confirm?.({ entityType, ...receipt });
  return jsonResponse(receipt);
}

/**
 * Refuse a save over a newer version, with its text kept as a conflict
 * first. The 409 names the conflict when one holds the edit; when nothing
 * can hold it, the editor still has it.
 */
async function staleStudioSave(
  context: StudioContext,
  access: StudioRequestAccess,
  lost: {
    existing: BaseEntity;
    base: string;
    text: string;
    declared: BaseEntity["visibility"];
    brains: string[];
  },
): Promise<Response> {
  const { existing, base, text, declared, brains } = lost;
  // The version to replace is read again: the one this request loaded may
  // already be behind the one that overtook it.
  const current =
    (await readEditorEntity(context, {
      entityType: existing.entityType,
      id: existing.id,
      ...(await ownView(context, access)),
    })) ?? existing;
  const kept = await context.messaging.request(recordConflictContract, {
    entityType: current.entityType,
    entityId: current.id,
    origin: "studio",
    actor: access.principal.userId,
    base,
    current: current.contentHash,
    text,
    ...(brains.length > 0 && { fromBrains: brains }),
    targetVisibility: current.visibility,
    ...(declared !== current.visibility && { declaredVisibility: declared }),
  });
  return jsonResponse(
    {
      error:
        kept.status === "answered"
          ? "This entry changed since you opened it. Your version was kept separately. Choose Compare changes to review both."
          : "This entry changed since you opened it. Copy your unsaved edits before leaving this page.",
      currentContentHash: current.contentHash,
      ...(kept.status === "answered" && { conflictId: kept.data.conflictId }),
    },
    409,
  );
}

/**
 * Refuse a delete of a newer version than the one the person saw, as a
 * stale save is refused. Nothing is kept: a delete carries no text.
 */
function staleStudioDelete(current: BaseEntity): Response {
  return jsonResponse(
    {
      error:
        "This entry changed since you opened it. Nothing was deleted. Review the latest version before deleting it.",
      currentContentHash: current.contentHash,
    },
    409,
  );
}

/** A save's fields split in two: those of the header, and those the type
 * keeps in its body. */
export function partitionFields(
  fields: Record<string, unknown>,
  bodyKeys: ReadonlySet<string>,
): [Record<string, unknown>, Record<string, unknown>] {
  const entries = Object.entries(fields);
  return [
    Object.fromEntries(entries.filter(([key]) => !bodyKeys.has(key))),
    Object.fromEntries(entries.filter(([key]) => bodyKeys.has(key))),
  ];
}

export function deserializeStudioEntity(
  context: StudioContext,
  entityType: string,
  content: string,
): Partial<BaseEntity> | Response {
  try {
    return context.entityService.deserializeEntity(content, entityType);
  } catch (error) {
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    throw error;
  }
}

function frozenEntry(): Response {
  return jsonResponse(
    { error: "This entry is frozen. Make a copy to edit it." },
    409,
  );
}

export async function handleDeleteEntity(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  let payload: z.infer<typeof deleteEntityPayloadSchema>;
  try {
    payload = deleteEntityPayloadSchema.parse(await request.json());
  } catch {
    return jsonResponse(
      { error: "Explicit delete confirmation required" },
      400,
    );
  }

  const params = new URL(request.url).searchParams;
  const entityType = params.get("type");
  const id = params.get("id");
  if (!entityType || !id) {
    return jsonResponse(
      { error: "type and id query parameters are required" },
      400,
    );
  }

  const existing = await readEditorEntity(context, {
    entityType,
    id,
    visibilityScope: access.visibilityScope,
  });
  if (!existing) {
    return jsonResponse({ error: `Entity not found: ${id}` }, 404);
  }

  const actionDenied = await requireEntityAction(
    context,
    entityType,
    "delete",
    access,
  );
  if (actionDenied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "delete",
      "denied",
      entityType,
      id,
      "entity-action-policy",
    );
    return actionDenied;
  }

  if (existing.frozen) return frozenEntry();
  // Another writer (an agent, a drive, a file import) may have changed this
  // entity since it was opened: its newer version is not deleted unseen.
  if (payload.baseContentHash !== existing.contentHash) {
    return staleStudioDelete(existing);
  }

  let deleted;
  try {
    deleted = await context.entityService.deleteEntity({
      entityType,
      id,
      options: {
        ...studioMutationOptions(access),
        // The check above and this delete are one: a change made between
        // them is not deleted.
        expectedContentHash: payload.baseContentHash,
      },
    });
  } catch (error) {
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    throw error;
  }
  if (!deleted) {
    // Refused at the write: changed in between, or already gone.
    const current = await readEditorEntity(context, {
      entityType,
      id,
      visibilityScope: access.visibilityScope,
    });
    if (current) return staleStudioDelete(current);
  }
  if (deleted) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "delete",
      "allowed",
      entityType,
      id,
    );
  }
  return jsonResponse({ deleted });
}
