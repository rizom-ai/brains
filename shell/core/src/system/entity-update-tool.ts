import {
  canWriteVisibility,
  makesPublic,
  permissionToVisibilityScope,
  resolveEntityOrError,
} from "@brains/entity-service";
import type { BaseEntity, EntityContentForm } from "@brains/entity-service";
import {
  actingPermissionLevel,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import { peerContentRead } from "@brains/operation-context";
import { z } from "@brains/utils/zod";
import { getErrorMessage } from "@brains/utils/error";
import {
  agreedOptions,
  consentMissing,
  noteWrittenFrom,
  peerContentConsent,
  statedOnPublicRefusal,
  withConsentAsked,
  writeAgreed,
  type PeerContentConsent,
} from "./peer-content-consent";
import { setsFlagsOnly } from "./flag-fields";
import { updateInputSchema, exactlyOneUpdateOperation } from "./schemas";
import { uneditableFieldsError, updateModelInput } from "./field-changes";
import { applyContentEdits } from "./content-edits";
import {
  entityActionRefusal,
  systemToolsNeverWrite,
} from "./entity-action-policy";
import {
  applyUpdateOperation,
  brainOwnedChangeError,
  buildUpdateDiff,
  describeStoredChange,
  editStoredDocument,
  hasBrainOwnedFields,
  requiredUpdateActionsOf,
  resolveReplacementContent,
  sourceFieldKeys,
  readersAfter,
  validateUpdateOperation,
  withStoredSourceFields,
  type UpdateOperation,
} from "./entity-update-operation";
import {
  freezeUserMessageSource,
  resolveConversationMessageContent,
  type UserMessageSource,
} from "./conversation-message-source";
import type { SystemServices } from "./types";
import { keptReach, type KeptReach } from "./kept-records";
import {
  buildEntityMutationEventContext,
  createConfirmationGate,
  createSystemTool,
  getEntityDisplayLabel,
  groupsRefusal,
  humanizeEntityType,
  notFoundHere,
} from "./tool-helpers";

type UpdateInput = z.output<typeof updateInputSchema>;
interface ToolFailure {
  success: false;
  error: string;
}

function failure(error: string): ToolFailure {
  return { success: false, error };
}

/** What the caller may read here: every read of the record goes by it. */
type UpdateScope = KeptReach["read"] & {
  visibilityScope: ReturnType<typeof permissionToVisibilityScope>;
};

interface NormalizedOperation {
  operation: UpdateOperation;
  /** A user-message source pinned to the text it resolved to. */
  source?: UserMessageSource;
  /** The stored document an edit of the header changes, for the preview. */
  editedDocument?: string;
}

/**
 * Turns the requested operation into fields or replacement content: edits
 * applied to the current content, or replacement text written by the caller
 * or read verbatim from a user message.
 */
async function normalizeOperation(
  services: SystemServices,
  input: UpdateInput,
  entity: BaseEntity,
  context: ToolContext,
  scope: UpdateScope,
): Promise<NormalizedOperation | ToolFailure> {
  if (
    input.contentHash !== undefined &&
    entity.contentHash !== input.contentHash
  )
    return failure(
      input.confirmed
        ? "Entity was modified since you reviewed the changes. Please try again."
        : "Entity was modified since you read it. Read it again before requesting an update.",
    );

  const requested = input.operation;
  if (requested.fields !== undefined)
    return { operation: { kind: "fields", fields: requested.fields } };
  // Edits quote the stored document, as system_get shows it.
  if (requested.edits !== undefined) {
    if (
      services.entityService.getEntityReadForm(entity.entityType) === "document"
    )
      return {
        operation: {
          kind: "content",
          content: applyContentEdits(entity.content, requested.edits),
          form: "document",
        },
      };
    const stored = await services.entityService.getEntity({
      entityType: entity.entityType,
      id: entity.id,
      ...scope,
      source: true,
    });
    if (stored?.contentHash !== entity.contentHash)
      return failure(
        "Entity was modified while the edits were read. Read it again before requesting an update.",
      );
    const operation = editStoredDocument(stored.content, requested.edits);
    return {
      operation,
      ...(operation.form === "document" && { editedDocument: stored.content }),
    };
  }
  if (requested.content !== undefined)
    return withReplacementContent(services, entity, requested.content, "body");
  if (requested.document !== undefined)
    return withReplacementContent(
      services,
      entity,
      requested.document,
      "document",
    );
  if (requested.source === undefined) return failure(exactlyOneUpdateOperation);
  const resolved = await resolveConversationMessageContent(
    services,
    requested.source,
    context,
    { confirmed: input.confirmed === true },
  );
  if (!resolved.success) return resolved;
  const source = freezeUserMessageSource(requested.source, resolved);
  // Text selected from its opening --- fence is a whole document; any other
  // selection is a body.
  return withReplacementContent(
    services,
    entity,
    resolved.content,
    source.boundaryMode === "frontmatter" ? "document" : "body",
    source,
  );
}

function withReplacementContent(
  services: SystemServices,
  entity: BaseEntity,
  text: string,
  form: EntityContentForm,
  source?: UserMessageSource,
): NormalizedOperation | ToolFailure {
  const operation = resolveReplacementContent(entity, text, form, services);
  if ("success" in operation) return operation;
  return { operation, ...(source ? { source } : {}) };
}

/** The entity an operation applies to, and what its content holds. */
interface UpdateTarget {
  entity: BaseEntity;
  form: EntityContentForm;
}

/** An operation, and what the person was told of the words it is made from. */
interface AgreedUpdate {
  operation: UpdateOperation;
  /** It sets flags and links alone, so nothing that was read is in it. */
  flagsOnly: boolean;
  consent: PeerContentConsent;
}

export function createEntityUpdateTool(services: SystemServices): Tool {
  const { entityService, logger, entityRegistry } = services;
  const confirmationGate = createConfirmationGate({
    label: "update",
    requestNoun: "the update",
  });

  const commitUpdate = async (
    input: UpdateInput,
    { entity, form }: UpdateTarget,
    { operation, flagsOnly, consent }: AgreedUpdate,
    context: ToolContext,
    scope: UpdateScope,
  ): Promise<ToolResponse> => {
    const gateError = confirmationGate.validateConfirmed(
      input.confirmationToken,
      input,
    );
    if (gateError) return gateError;
    const updated = applyUpdateOperation(
      entity,
      operation,
      entityRegistry,
      form,
    );
    const acting = actingPermissionLevel(context);
    if (
      updated.visibility !== entity.visibility &&
      !canWriteVisibility(acting, updated.visibility)
    )
      return failure(
        `Cannot set entity visibility to "${updated.visibility}" — caller permission "${acting}" is not allowed to write at that level.`,
      );

    try {
      const eventContext = buildEntityMutationEventContext(context);
      const result = await entityService.updateEntity({
        entity: updated,
        options: agreedOptions(consent, input, entity, {
          expectedContentHash: entity.contentHash,
          readAudience: entity,
          contentForm: operation.kind === "content" ? operation.form : form,
          ...(flagsOnly && { carriesNoReadContent: true }),
          ...(eventContext ? { eventContext } : {}),
        }),
      });
      if (result.skipReason === "content-conflict")
        return failure(
          "Entity was modified before the update could be saved. Please request and confirm the update again.",
        );
    } catch (error) {
      return failure(getErrorMessage(error, "Failed to update entity"));
    }
    // Read the entity back, so the confirmation shows what storage holds:
    // binary content as its reference, as the entity was read to update it.
    const stored = await entityService.getEntity({
      entityType: entity.entityType,
      id: entity.id,
      ...scope,
    });
    const completionDetail = stored
      ? describeStoredChange(entity, stored)
      : undefined;
    return {
      success: true,
      data: { updated: entity.id },
      ...(completionDetail !== undefined && { completionDetail }),
    };
  };

  /**
   * A field update to a declared type's grouping or other frontmatter
   * extension reads the stored document those fields live in.
   */
  const withSourceFieldsRead = async (
    entity: BaseEntity,
    operation: UpdateOperation,
    scope: UpdateScope,
  ): Promise<UpdateTarget> => {
    const form = entityService.getEntityReadForm(entity.entityType);
    if (operation.kind !== "fields") return { entity, form };
    if (
      entityRegistry.getAdapter(entity.entityType).metadataFromFrontmatter !==
      true
    ) {
      return { entity, form };
    }
    const sourceFields = sourceFieldKeys(entity.entityType, entityRegistry);
    if (!Object.keys(operation.fields).some((key) => sourceFields.has(key))) {
      return { entity, form };
    }
    const stored = await entityService.getEntity({
      entityType: entity.entityType,
      id: entity.id,
      ...scope,
      source: true,
    });
    return stored
      ? {
          entity: withStoredSourceFields(entity, stored.content, form),
          form: "document",
        }
      : { entity, form };
  };

  /**
   * Why a replacement would change a field the brain owns, if it would. A
   * type read as its body alone is compared as the file storage holds.
   */
  const brainOwnedChange = async (
    { entity, form }: UpdateTarget,
    operation: UpdateOperation,
    scope: UpdateScope,
  ): Promise<ToolFailure | undefined> => {
    if (
      operation.kind !== "content" ||
      !hasBrainOwnedFields(entity.entityType, entityRegistry)
    )
      return undefined;
    const stored =
      form === "body" && operation.form === "document"
        ? await entityService.getEntity({
            entityType: entity.entityType,
            id: entity.id,
            ...scope,
            source: true,
          })
        : undefined;
    return brainOwnedChangeError(
      entity,
      operation,
      entityRegistry,
      form,
      stored?.content,
    );
  };

  const proposeUpdate = (
    input: UpdateInput,
    entity: BaseEntity,
    { operation, source, editedDocument }: NormalizedOperation,
    consent: PeerContentConsent,
  ): ToolResponse => {
    const asked = withConsentAsked(consent, input, {
      summary: `Update "${getEntityDisplayLabel(entity)}"?`,
      completionSummary: `Updated ${humanizeEntityType(entity.entityType)}.`,
      preview: buildUpdateDiff(
        editedDocument === undefined
          ? entity
          : { ...entity, content: editedDocument },
        operation,
        entityRegistry,
      ),
      args: {},
    });
    // Approval replays the exact typed operation. Edits stay compact and are
    // reapplied against the reviewed content hash; a user-message source
    // replays as its pinned reference, so approval re-reads the same text.
    return {
      needsConfirmation: true,
      toolName: "system_update",
      summary: asked.summary,
      completionSummary: asked.completionSummary,
      preview: asked.preview,
      args: confirmationGate.buildArgs((confirmationToken) => ({
        ...input,
        ...asked.args,
        ...(consent.brains && { keptHereFor: [...consent.brains] }),
        ...(source ? { operation: { source } } : {}),
        id: entity.id,
        confirmed: true,
        confirmationToken,
        contentHash: entity.contentHash,
      })),
    };
  };

  const tool = createSystemTool(
    "update",
    "Update an entity with exactly one typed operation: fields for partial frontmatter/metadata changes, content for a full replacement body you wrote, document for a whole replacement document (frontmatter and body) you wrote, edits for exact text patches, or source for replacement text the user supplied. Content is always a body: it is stored under the kept frontmatter and never read for frontmatter, so send frontmatter only in document or fields. For a fields change to an entity the user names, call this tool directly without reading the entity first. For small content changes, fetch the entity (an upload ref marked saved already holds its text, so edit that note without fetching it) and use the edits operation with exact oldText/newText pairs, several non-overlapping edits in one call, instead of regenerating the whole text. Never replace unchanged content with placeholders or ellipses. For a large rewrite whose text the user supplied, use the source operation with exact user-message boundaries instead of copying it into content. Requires confirmation; call this tool without confirmed to request that confirmation instead of asking for plain-text approval. For direct requests that provide exact IDs to set an existing image as an entity cover, call this tool on the target entity with the fields operation setting coverImageId to the image ID, even when ogImageId already points at that image; do not stop after lookup. Cover images use coverImageId and OG/social previews ogImageId; they are not interchangeable. To generate a new cover, use system_generate cover-image. For explicit publish requests, use the publishing tool if available instead of changing status here; a follow-up like 'publish it' targets the entity just read or updated.",
    updateInputSchema,
    async (input, context) => {
      const read = peerContentRead();
      const unknown = await noteWrittenFrom(services, input);
      if (unknown) return unknown;
      // Grouping fields come from a definitions entity, read when first
      // needed: read them before checking which fields a caller may set.
      await entityRegistry.ensureGroupingsCurrent(input.entityType);
      // Visibility is not frontmatter, and image references have setters
      // and checks of their own: a fields change is how update sets them.
      const uneditable = uneditableFieldsError(
        entityRegistry,
        input.entityType,
        input.operation.fields,
        {
          on: "update",
          allow: ["visibility", "groups", "coverImageId", "ogImageId"],
        },
      );
      if (uneditable) return failure(uneditable);
      const reach = await keptReach(services, context);
      const scope: UpdateScope = {
        visibilityScope: permissionToVisibilityScope(
          context.userPermissionLevel,
        ),
        ...reach.read,
      };
      const resolved = await resolveEntityOrError(
        entityService,
        { entityType: input.entityType, identifier: input.id },
        { ...scope, logger },
      );
      if (!resolved.ok) return failure(notFoundHere(resolved.error, context));
      const keptFor = reach.keptFor(resolved.entity);

      const normalized = await normalizeOperation(
        services,
        input,
        resolved.entity,
        context,
        scope,
      );
      if ("success" in normalized) return normalized;
      const { operation } = normalized;
      const target = await withSourceFieldsRead(
        resolved.entity,
        operation,
        scope,
      );

      const { entity, form } = target;
      const invalid = validateUpdateOperation(
        entity,
        operation,
        entityRegistry,
        entityService,
        form,
      );
      if (invalid) return invalid;
      let next: ReturnType<typeof readersAfter>;
      try {
        next = readersAfter(entity, operation);
      } catch (error) {
        return failure(getErrorMessage(error, "Invalid update"));
      }
      const groupsError = groupsRefusal(
        actingPermissionLevel(context),
        entity.groups,
        next,
      );
      if (groupsError) return failure(groupsError);
      // Membership lets someone work on the record, not decide who reads it.
      if (keptFor.length > 0 && next.visibility !== entity.visibility)
        return failure(
          `This record is kept for ${keptFor.join(", ")}. Its visibility cannot be changed here; an Admin decides who else reads it.`,
        );

      // Every action the write needs: publishing is not permission to edit,
      // and making the record public is publishing it.
      const toPublic = makesPublic(
        entity.entityType,
        entity,
        next,
        entityRegistry,
      );
      const refusals = await Promise.all(
        requiredUpdateActionsOf(
          entity,
          operation,
          entityRegistry,
          form,
          toPublic,
        ).map((action) =>
          entityActionRefusal(
            services,
            input.entityType,
            action,
            context,
            toPublic,
          ),
        ),
      );
      const policyError = refusals.find((refusal) => refusal !== undefined);
      if (policyError) return policyError;

      // A replacement leaves the fields the brain owns as stored.
      const brainOwned = await brainOwnedChange(target, operation, scope);
      if (brainOwned) return brainOwned;

      const flagsOnly = await setsFlagsOnly(services, entity, operation);
      const stated = flagsOnly
        ? undefined
        : statedOnPublicRefusal(
            entity,
            input,
            actingPermissionLevel(context),
            read,
          );
      if (stated) return stated;
      const consent = flagsOnly
        ? {}
        : peerContentConsent(
            services,
            { entityType: entity.entityType, visibility: next.visibility },
            entity,
          );
      const missing = consentMissing(consent, input);
      if (missing) return missing;
      return input.confirmed
        ? writeAgreed(() =>
            commitUpdate(
              input,
              target,
              { operation, flagsOnly, consent },
              context,
              scope,
            ),
          )
        : proposeUpdate(input, entity, normalized, consent);
    },
    {
      visibility: "trusted",
      sideEffects: "writes",
      keepsToPlace: true,
      localDescription: `One operation only: fields for metadata, content for your full replacement body (keeps frontmatter), document for your whole replacement with frontmatter, edits for exact patches, source for user-supplied replacement with exact user-message boundaries. Request confirmation by calling without confirmed, not in prose. Apply named fields directly. Before editing text, read the current content unless already supplied by a saved upload. Use non-overlapping oldText/newText edits together; never abbreviate unchanged content. Set an existing image as cover via fields coverImageId (not ogImageId), without lookup for explicit IDs. New cover: system_generate cover-image. Use a publishing tool if available for explicit publish requests; 'it' is the last read or edited entity.`,
      outputSchema: z.object({ updated: z.string() }),
    },
  );
  // The model writes field changes as a list, which strict mode can hold.
  return {
    ...tool,
    modelInput: updateModelInput(
      services.entityRegistry,
      systemToolsNeverWrite(services.permissionService),
    ),
  };
}
