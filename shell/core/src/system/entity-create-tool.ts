import {
  isVisibleWithinScope,
  type ContentVisibility,
} from "@brains/contracts";
import {
  canWriteVisibility,
  extractGroupsFromMarkdown,
  extractVisibilityFromMarkdown,
  startingVisibilityFrom,
  type CreateCheckResult,
  type CreateInput,
  type EntityContentForm,
} from "@brains/entity-service";
import {
  actingPermissionLevel,
  type Tool,
  type ToolResponse,
} from "@brains/mcp-service";
import { slugify } from "@brains/utils/string-utils";
import { noteWrittenFrom, peerContentConsent } from "./peer-content-consent";
import { createInputSchema, createOutputSchema } from "./schemas";
import { createModelInput, uneditableFieldsError } from "./field-changes";
import { systemToolsNeverWrite } from "./entity-action-policy";
import {
  admitCreate,
  atAllowedVisibility,
  confirmOrRun,
  runCreate,
  type CreateConfirmationRequest,
} from "./entity-create-pipeline";
import type { SystemServices } from "./types";
import {
  PendingCreateTexts,
  pendingCreateKey,
  retrySourceHint,
} from "./pending-create-text";
import {
  buildEntityMutationEventContext,
  createConfirmationGate,
  createExecutionContextFrom,
  createSystemTool,
  entityTypeRefusal,
  groupsRefusal,
  guardError,
  guardRefusal,
  normalizeOptionalString,
  resolveCreateTarget,
  type FailedCreateTarget,
  type Guarded,
} from "./tool-helpers";
import { getErrorMessage } from "@brains/utils/error";
import { isPlainRecord } from "@brains/utils/predicates";
import { repeatsUploadFileName } from "@brains/plugins";
import {
  createFromUploads,
  type PreparedUploadResult,
  type UploadItemRequest,
} from "./entity-create-uploads";
import type {
  CreateToolContext,
  CreateToolInput,
  PreferredCreateSource,
  PreparedCreate,
} from "./entity-create-tool-types";
import {
  freezeConfirmationSource,
  resolveCreateContent,
  resolveSourceWithRetry,
  sourceContentForm,
  type CreateContent,
  type ResolvedCreateSource,
} from "./entity-create-sources";
import {
  executeDirectCreate,
  executeUploadPreserve,
} from "./entity-create-persist";

function buildUploadPreserveConfirmation(input: {
  title?: string;
  filename: string;
  mediaType: string;
  entityType: string;
  visibility: CreateInput["visibility"];
}): { summary: string; preview: string } {
  const label = input.title ? ` as "${input.title}"` : "";
  return {
    summary: `Save uploaded file${label}?`,
    preview: [
      `Filename: ${input.filename}`,
      `Media type: ${input.mediaType}`,
      `Entity type: ${input.entityType}`,
      `Visibility: ${input.visibility ?? "public"}`,
      ...(input.title ? [`Title: ${input.title}`] : []),
    ].join("\n"),
  };
}

/**
 * Reads entirely from the canonical createInput: `from` holds the upload ref,
 * and `content` the resolved text or conversation-message content.
 */
function buildCreateConfirmation(createInput: CreateInput): {
  summary: string;
  preview: string;
} {
  const { entityType, title, visibility, content, url, from, fields } =
    createInput;
  const label = title ? ` "${title}"` : ` ${entityType}`;
  const summary = `Create${label}?`;
  const previewParts = [
    `Entity type: ${entityType}`,
    `Visibility: ${visibility ?? "public"}`,
    ...(title ? [`Title: ${title}`] : []),
    ...(url ? [`URL: ${url}`] : []),
    ...(from?.kind === "upload" ? ["Upload: uploaded file"] : []),
    ...Object.entries(fields ?? {}).map(
      ([field, value]) =>
        `${field}: ${typeof value === "string" ? value : JSON.stringify(value)}`,
    ),
    ...(content ? [`Content preview: ${content.slice(0, 500)}`] : []),
  ];

  return { summary, preview: previewParts.join("\n") };
}

/** What a confirmed create reports it did: it saved, it did not generate. */
function buildCreateCompletionSummary(createInput: CreateInput): string {
  const label = createInput.title ? ` "${createInput.title}"` : "";
  return `Saved ${createInput.entityType}${label}.`;
}

/**
 * Reconcile the requested visibility with any frontmatter declaration, then
 * check the caller may write at the effective level.
 */
function resolveCreateVisibility(
  requested: CreateToolInput["visibility"],
  document: string | undefined,
  /** Who reads the entry when neither names a visibility. */
  starts: ContentVisibility,
  toolContext: CreateToolContext,
): Guarded<CreateInput["visibility"] | undefined> {
  const fromSource = document
    ? extractVisibilityFromMarkdown(document)
    : undefined;
  if (
    requested !== undefined &&
    fromSource !== undefined &&
    requested !== fromSource
  ) {
    return guardError(
      `Conflicting entity visibility: system_create requested "${requested}" but the source frontmatter declares "${fromSource}".`,
    );
  }

  const declared = requested ?? fromSource;
  const effective = declared ?? starts;
  const acting = actingPermissionLevel(toolContext);
  if (!canWriteVisibility(acting, effective)) {
    return guardError(
      `Cannot create entity with visibility "${effective}" — caller permission "${acting}" is not allowed to write at that level.`,
    );
  }
  const groupsError = groupsRefusal(acting, undefined, {
    visibility: effective,
    groups: document ? (extractGroupsFromMarkdown(document) ?? []) : [],
  });
  if (groupsError) return guardError(groupsError);
  return { kind: "ok", value: declared };
}

/**
 * Boundary: system_create makes NEW entities. If the derived id already
 * resolves to an existing entity, the caller almost certainly wants to
 * change that entity (status/title/fields) and misrouted to create.
 * Refuse with a self-documenting error pointing to system_update rather
 * than silently minting a deduplicated copy. `replace: true` is the
 * explicit opt-in for intentionally creating a new copy. This holds for
 * interceptor-backed types too: a note import or a portfolio project takes
 * its id from the title just like a direct create. A failed placeholder is
 * replaced instead (see resolveCreateTarget).
 */
function resolveCreateToolTarget(
  services: SystemServices,
  createInput: CreateInput,
  toolContext: CreateToolContext,
): Promise<Guarded<FailedCreateTarget | undefined>> {
  return resolveCreateTarget(
    services,
    {
      entityType: createInput.entityType,
      candidateId: createInput.title ? slugify(createInput.title) : undefined,
      replace: createInput.replace === true,
      copyHint: "create a new copy intentionally",
    },
    toolContext,
  );
}

/**
 * Run the type's check of a create before the user is asked to confirm it.
 * A check that fails is a refusal like any other guard's.
 */
async function runCreateCheck(
  services: SystemServices,
  createInput: CreateInput,
  toolContext: CreateToolContext,
): Promise<CreateCheckResult> {
  const check = services.entityRegistry.getCreateCheck(createInput.entityType);
  if (!check) return { kind: "ready" };
  try {
    return await check(createInput, createExecutionContextFrom(toolContext));
  } catch (error) {
    return {
      kind: "error",
      error: getErrorMessage(
        error,
        `Could not check the ${createInput.entityType}`,
      ),
    };
  }
}

/**
 * What the agent is told when the type needs an answer before the save can
 * be confirmed: the question to put to the user, as written, and how to
 * save the same text once they answer. The guidance is for the agent only.
 */
function askUserFirst(
  question: Extract<CreateCheckResult, { kind: "question" }>,
  source: PreferredCreateSource,
  several: SeveralUploads | undefined,
): string {
  return [
    "Nothing was saved and no approval was requested.",
    `Ask the user this question in your reply, as written, without mentioning tools or fields: "${question.question}"`,
    several
      ? `When they answer, call system_create again; to save the same files, pass source ${JSON.stringify(several.source)}, with the answer about this file in its item.`
      : `When they answer, call system_create again; to save the same text, pass source ${JSON.stringify(retrySourceHint(source))}.`,
    question.answerWith,
  ].join(" ");
}

/** The several-upload save a create is one file of. */
interface SeveralUploads {
  source: PreferredCreateSource;
}

/**
 * The create with what the type's check filled in: the title and fields
 * the confirmation shows. What the caller stated wins.
 */
function withCheckCompletions(
  createInput: CreateInput,
  ready: Extract<CreateCheckResult, { kind: "ready" }>,
): CreateInput {
  const fields = {
    ...Object.fromEntries(
      Object.entries(ready.fields ?? {}).filter(
        ([, value]) => value !== undefined,
      ),
    ),
    ...createInput.fields,
  };
  const title = createInput.title ?? ready.title;
  return {
    ...createInput,
    ...(title && { title }),
    ...(Object.keys(fields).length > 0 && { fields }),
  };
}

/**
 * The refusal of a create with no text that neither the type's interceptor
 * nor an upload saver handles.
 */
const UNHANDLED_SOURCE_ERROR =
  'URL or upload source creation is supported only for entity types that explicitly handle it. Provide source kind "text" for this entity type, or use system_generate for generated content/artifacts.';

/**
 * The create as the caller states it: at a visibility they may write, with
 * their fields, and titled as they say or as the source names itself.
 */
function stateCreateInput(
  services: SystemServices,
  input: CreateToolInput,
  { url, entitySource }: ResolvedCreateSource,
  { entityType, content, from, transform, upload }: CreateContent,
  contentForm: EntityContentForm,
  toolContext: CreateToolContext,
): Guarded<CreateInput> {
  // Text taken from a non-public entity stays as private as its source
  // unless the caller asks for another level.
  const inheritedVisibility =
    entitySource && entitySource.visibility !== "public"
      ? entitySource.visibility
      : undefined;
  const starts = startingVisibilityFrom(
    actingPermissionLevel(toolContext),
    entityType,
    services.entityRegistry,
  );
  const resolved = resolveCreateVisibility(
    input.visibility ?? inheritedVisibility,
    contentForm === "document" ? content : undefined,
    starts,
    toolContext,
  );
  if (resolved.kind === "error") return resolved;
  // A shared source does not open a type that starts narrower.
  const visibility =
    input.visibility === undefined &&
    inheritedVisibility &&
    isVisibleWithinScope(inheritedVisibility, starts)
      ? starts
      : resolved.value;

  if (input.fields && "visibility" in input.fields) {
    return guardError(
      "Set visibility with the typed `visibility` input, not in `fields`.",
    );
  }
  const fields =
    input.fields && Object.keys(input.fields).length > 0
      ? input.fields
      : undefined;

  // A title that only repeats an upload's file name is the agent's echo of
  // the file, not one the user stated: the upload is named by its heading.
  const statedTitle = normalizeOptionalString(input.title);
  const title =
    (upload && repeatsUploadFileName(statedTitle, upload.filename)
      ? undefined
      : statedTitle) ??
    entitySource?.title ??
    upload?.title;
  const replace = input.replace === true;
  return {
    kind: "ok",
    value: {
      entityType,
      ...(title && { title }),
      ...(visibility !== undefined ? { visibility } : {}),
      ...(content && { content }),
      ...(content && contentForm === "document" && { contentForm }),
      ...(url && { url }),
      ...(from && { from }),
      ...(transform && { transform }),
      ...(fields && { fields }),
      ...(replace && { replace }),
    },
  };
}

/**
 * Ask for what the type still needs before the confirmation, so the user
 * approves once, the complete save. A question goes back to the agent with
 * the text pinned, so the save after the answer keeps it unchanged whatever
 * the model resends.
 */
async function checkOrAsk(
  services: SystemServices,
  statedInput: CreateInput,
  toolContext: CreateToolContext,
  ask: {
    /** The source the retry passes to save the same text. */
    source: PreferredCreateSource;
    several: SeveralUploads | undefined;
    /** The text to pin; an upload is read again from its ref instead. */
    pinnable: string | undefined;
    pending: PendingCreateTexts;
    pendingKey: string | undefined;
  },
): Promise<Guarded<CreateInput>> {
  const checked = await runCreateCheck(services, statedInput, toolContext);
  if (checked.kind === "error") return guardError(checked.error);
  if (checked.kind === "question") {
    if (ask.pendingKey && ask.pinnable !== undefined) {
      ask.pending.pin(ask.pendingKey, {
        source: ask.source,
        content: ask.pinnable,
        question: checked.asks,
        ...(statedInput.title && { title: statedInput.title }),
      });
    }
    return guardError(askUserFirst(checked, ask.source, ask.several));
  }
  return { kind: "ok", value: withCheckCompletions(statedInput, checked) };
}

/**
 * Resolve the source, run every input/policy guard, and build the canonical
 * `createInput`. Returns a structured error response on any guard failure, or
 * the prepared create with what the confirmation and execution still need.
 */
async function prepareCreate(
  services: SystemServices,
  input: CreateToolInput,
  toolContext: CreateToolContext,
  pending: PendingCreateTexts,
  several?: SeveralUploads,
): Promise<Guarded<PreparedCreate>> {
  // A kept upload's type is its saver's, known once the upload is read.
  const isUploadPreserve =
    input.source.kind === "upload" && input.source.transform === "preserve";
  if (!isUploadPreserve) {
    const unregistered = entityTypeRefusal(services, input.entityType);
    if (unregistered) return guardRefusal(unregistered);
  }

  // Approval replays must resolve only their frozen source. Another question
  // can have pinned different text since the user saw the preview.
  const pendingKey = input.confirmed
    ? undefined
    : pendingCreateKey(toolContext, input.entityType);
  const sourced = await resolveSourceWithRetry(
    services,
    input,
    toolContext,
    pending,
    pendingKey,
  );
  if (sourced.kind === "error") return sourced;
  const { source } = sourced.value;
  const resolved = await resolveCreateContent(
    services,
    input,
    sourced.value,
    toolContext,
  );
  if (resolved.kind === "error") return resolved;
  const { content, upload } = resolved.value;
  const uploadPreserve = upload?.uploadPreserve;
  const confirmationSource = freezeConfirmationSource(
    input.source,
    sourced.value,
    content,
  );
  // A section inferred from the pasted page isn't a choice by its author.
  // Let the type's normal check supply its only section or ask which one.
  // A retry using pinned text carries a separate answer, not a new page.
  const fields = { ...input.fields };
  if (source.unstatedSection && sourced.value.retry.kind !== "pinned") {
    delete fields["section"];
  }
  const stated = stateCreateInput(
    services,
    { ...input, fields },
    source,
    resolved.value,
    sourceContentForm(confirmationSource),
    toolContext,
  );
  if (stated.kind === "error") return stated;
  const namedInput =
    !stated.value.title && sourced.value.retry.title
      ? { ...stated.value, title: sourced.value.retry.title }
      : stated.value;

  const admitted = await admitCreate(
    services,
    namedInput.entityType,
    toolContext,
  );
  if (admitted.kind === "error") return admitted;
  const { interceptor } = admitted.value;
  const levelled = await atAllowedVisibility(services, namedInput, toolContext);
  if (levelled.kind === "error") return levelled;
  const statedInput = levelled.value;
  if (!statedInput.content && !interceptor && !uploadPreserve) {
    return guardError(UNHANDLED_SOURCE_ERROR);
  }

  // The approved call was checked already; a kept upload has no check.
  const checked =
    input.confirmed || uploadPreserve
      ? { kind: "ok" as const, value: statedInput }
      : await checkOrAsk(services, statedInput, toolContext, {
          source: confirmationSource,
          several,
          pinnable: source.uploadRef ? undefined : content,
          pending,
          pendingKey,
        });
  if (checked.kind === "error") return checked;
  const createInput = checked.value;

  const target = await resolveCreateToolTarget(
    services,
    createInput,
    toolContext,
  );
  if (target.kind === "error") return target;

  return {
    kind: "ok",
    value: {
      createInput,
      confirmationSource,
      interceptor,
      eventContext: buildEntityMutationEventContext(toolContext),
      ...(upload && { uploadFilename: upload.filename }),
      ...(source.uploadRef && { uploadId: source.uploadRef.id }),
      ...(target.value && { replacesFailed: target.value }),
      ...(uploadPreserve && { uploadPreserve }),
    },
  };
}

/**
 * Run a prepared create once it is confirmed. A saved upload's result names
 * the upload and the entity it became, so a later turn knows the file is kept.
 */
async function executePreparedCreate(
  services: SystemServices,
  prepared: PreparedCreate,
  toolContext: CreateToolContext,
  pending: PendingCreateTexts,
): Promise<ToolResponse> {
  const result = await runPreparedCreate(
    services,
    prepared,
    toolContext,
    pending,
  );
  const { uploadId } = prepared;
  if (uploadId === undefined || !("success" in result) || !result.success)
    return result;
  if (!isPlainRecord(result.data)) return result;
  return {
    ...result,
    data: {
      entityType: prepared.createInput.entityType,
      ...result.data,
      uploadId,
    },
  };
}

async function runPreparedCreate(
  services: SystemServices,
  prepared: PreparedCreate,
  toolContext: CreateToolContext,
  pending: PendingCreateTexts,
): Promise<ToolResponse> {
  const { createInput, eventContext, uploadPreserve, replacesFailed } =
    prepared;
  if (uploadPreserve) {
    // A kept upload goes to its saver, not through the type's interceptor.
    return runCreate(services, toolContext, {
      createInput,
      interceptor: undefined,
      replacesFailed,
      persist: () =>
        executeUploadPreserve(
          {
            upload: uploadPreserve.upload,
            ...(createInput.title && { title: createInput.title }),
            ...(createInput.visibility !== undefined
              ? { visibility: createInput.visibility }
              : {}),
            handler: uploadPreserve.handler,
          },
          toolContext,
        ),
    });
  }

  const result = await runCreate(services, toolContext, {
    createInput,
    interceptor: prepared.interceptor,
    replacesFailed,
    persist: async (input) =>
      input.content
        ? executeDirectCreate(services, input, eventContext)
        : { success: false, error: UNHANDLED_SOURCE_ERROR },
  });
  // A saved create ends the question its text was pinned for.
  const pendingKey = pendingCreateKey(toolContext, createInput.entityType);
  if (pendingKey && "success" in result && result.success) {
    pending.clearSaved(pendingKey, createInput.content);
  }
  return result;
}

/** Prepare one file of a several-upload save exactly as a single upload. */
async function prepareUploadItem(
  services: SystemServices,
  input: CreateToolInput,
  item: UploadItemRequest,
  toolContext: CreateToolContext,
  pending: PendingCreateTexts,
): Promise<PreparedUploadResult> {
  const fields = { ...input.fields, ...item.fields };
  const prep = await prepareCreate(
    services,
    {
      entityType: input.entityType,
      ...(item.title !== undefined ? { title: item.title } : {}),
      ...(input.visibility !== undefined
        ? { visibility: input.visibility }
        : {}),
      source: {
        kind: "upload",
        id: item.id,
        transform: item.transform,
      },
      ...(Object.keys(fields).length > 0 && { fields }),
      ...(input.replace !== undefined ? { replace: input.replace } : {}),
      ...(input.confirmed && { confirmed: input.confirmed }),
    },
    toolContext,
    pending,
    { source: input.source },
  );
  if (prep.kind === "error") return prep;
  const prepared = prep.value;
  return {
    kind: "ok",
    value: {
      filename: prepared.uploadFilename ?? item.id,
      entityType: prepared.createInput.entityType,
      title: prepared.createInput.title ?? prepared.uploadFilename ?? "",
      visibility: prepared.createInput.visibility ?? "public",
      ...(prepared.createInput.fields && {
        fields: prepared.createInput.fields,
      }),
      ...(prepared.replacesFailed && {
        replacesFailed: `${prepared.replacesFailed.entityType} "${prepared.replacesFailed.id}"`,
      }),
      save: () =>
        executePreparedCreate(services, prepared, toolContext, pending),
    },
  };
}

/** The confirmation a prepared create asks for, and the call it replays. */
function createConfirmationRequest(
  prepared: PreparedCreate,
): CreateConfirmationRequest {
  const { createInput, uploadPreserve } = prepared;
  const { summary, preview } = uploadPreserve
    ? buildUploadPreserveConfirmation({
        ...(createInput.title && { title: createInput.title }),
        filename: uploadPreserve.filename,
        mediaType: uploadPreserve.mediaType,
        entityType: createInput.entityType,
        visibility: createInput.visibility,
      })
    : buildCreateConfirmation(createInput);
  return {
    toolName: "system_create",
    summary,
    completionSummary: buildCreateCompletionSummary(createInput),
    preview,
    args: {
      entityType: createInput.entityType,
      ...(createInput.title && { title: createInput.title }),
      ...(createInput.visibility !== undefined
        ? { visibility: createInput.visibility }
        : {}),
      source: prepared.confirmationSource,
      ...(createInput.fields && { fields: createInput.fields }),
      ...(createInput.replace && { replace: createInput.replace }),
    },
  };
}

export function createEntityCreateTool(services: SystemServices): Tool {
  const confirmationGate = createConfirmationGate({
    label: "create",
    requestNoun: "creation",
  });
  const pending = new PendingCreateTexts();

  const tool = createSystemTool(
    "create",
    "Create a new entity from existing material. Never create a duplicate to save edits: use system_update for entities already created or imported in this conversation, even while an upload import is generating. Requires confirmation; call this tool without confirmed to request that confirmation instead of asking for plain-text approval. Use visibility shared for team/collaborator content such as a team note, restricted for private/admin-only content, and public only when the user asks for it; omit it otherwise, and what is saved is public only when the caller may publish that type, shared when not. Keep visibility separate from exact source text. Public callers may write only public content, Trusted callers shared, and public with the right to publish the type, and Admin callers all three. If the user only says 'not public' without saying team/shared or private/admin-only, ask which scope they mean. Entity-specific instructions may direct proactive capture of the user's request itself; in that case the request is concrete text and no separate save verb is required. Use system_generate for AI generation, generated images, cover images, and source-derived artifacts such as carousel/printable PDFs or OG images. If the user includes content in the same direct save request, use source.kind user-message, omitting messageId for the latest user message; that content is sufficient even when it is a short sentence or fragment after a colon or embedded in the request phrase (for example, 'Save this memo about the launch timeline'), so never ask the user to paste it again. For standalone delimiter lines, use boundaryMode lines with startAfter/endBefore set to the exact marker line text WITHOUT newline characters; the server preserves all intervening bytes, including final newlines. To save a pasted document that opens with --- frontmatter, use boundaryMode frontmatter without startAfter or endBefore: the server selects it from its opening fence, and the fences are content, never boundaries. For inline text after an instruction, use only startAfter with the exact prefix (e.g. 'Save this as a note: '); keep the final punctuation. Use endBefore only for a unique suffix to exclude. Omit both for a whole message. Preserve pasted text verbatim without delimiters; never retype it or ask for a shorter copy. Clarify ambiguous boundaries. If the user says save it/that/this after your immediately preceding upload summary/answer, use entityType note with source.kind prior-response unless they explicitly ask to save the uploaded file/document itself; do this even when the prior answer says there was limited readable content, and do not ask whether they meant the summary or the file after you just summarized/answered about the upload. A bare upload receipt like 'I got filename. What would you like me to do?' is not a summary/answer: for a following 'save it', preserve the latest uploaded file itself with upload transform preserve (image uploads as entityType image). Only use source.kind upload when the runtime supplies an actual upload reference/attachment, and then use it even though the file text also appears in the message; only a pasted uploaded-file transcript (for example, User uploaded a file \"name.md\": ...) with no listed upload ref is saved with source.kind user-message boundaries.",
    createInputSchema,
    async (input, toolContext) => {
      const unknown = await noteWrittenFrom(services, input);
      if (unknown) return unknown;
      // Grouping fields come from a definitions entity, read when first
      // needed: read them before checking which fields a caller may set.
      await services.entityRegistry.ensureGroupingsCurrent(input.entityType);
      // Visibility has its own parameter and its own refusal below.
      const uneditable = [
        input.fields,
        ...(input.source.kind === "uploads"
          ? input.source.items.map((item) => item.fields)
          : []),
      ]
        .map((fields) =>
          uneditableFieldsError(
            services.entityRegistry,
            input.entityType,
            fields,
            { on: "create", allow: ["visibility"] },
          ),
        )
        .find((error) => error !== undefined);
      if (uneditable) return { success: false, error: uneditable };
      if (input.source.kind === "uploads") {
        return createFromUploads({
          input: { ...input, source: input.source },
          gate: confirmationGate,
          consentTo: (item) => peerContentConsent(services, item),
          prepare: (item) =>
            prepareUploadItem(services, input, item, toolContext, pending),
        });
      }
      const prep = await prepareCreate(services, input, toolContext, pending);
      if (prep.kind === "error") return prep.result;
      const prepared = prep.value;
      return confirmOrRun({
        gate: confirmationGate,
        input,
        consent: peerContentConsent(services, {
          entityType: prepared.createInput.entityType,
          visibility: prepared.createInput.visibility,
        }),
        replacesFailed: prepared.replacesFailed,
        confirmation: () => createConfirmationRequest(prepared),
        run: () =>
          executePreparedCreate(services, prepared, toolContext, pending),
      });
    },
    {
      visibility: "trusted",
      sideEffects: "writes",
      keepsToPlace: true,
      localDescription: `Save existing material. Call without confirmed to request confirmation, not prose approval. Use visibility shared for team/collaborators, restricted for private/admin only, public only when asked for. Omit otherwise: saved where the type starts, mostly public when the caller may publish it, else shared. Trusted cannot write restricted. Ask which non-public scope if ambiguous. Keep visibility separate from exact source. Edit even pending imports with system_update, never duplicate. Follow explicit proactive capture instructions.
For text in the request, even a fragment, use source.kind user-message (omit messageId for latest). Never ask for another copy or retype it. For inline text after an instruction use only startAfter with the exact prefix; keep the final punctuation. Use endBefore only for a unique suffix to exclude. For standalone markers use boundaryMode lines with exact marker text excluding newlines. For pasted --- frontmatter use boundaryMode frontmatter, no boundaries. Omit boundaries only for whole messages. Clarify ambiguous boundaries.
“Save it” after an upload summary/answer, even partial: note from prior-response unless explicitly saving the file. After a bare receipt preserve the latest file with upload transform preserve. Use upload for real refs, user-message for pasted transcripts. Images use entityType image. Generation, covers, PDFs and OG renders: system_generate.`,
      outputSchema: createOutputSchema.loose(),
    },
  );
  // The model writes field changes as a list, which strict mode can hold.
  return {
    ...tool,
    agentReceipt: "denial",
    modelInput: createModelInput(
      services.entityRegistry,
      systemToolsNeverWrite(services.permissionService),
    ),
  };
}
