import {
  permissionToVisibilityScope,
  resolveEntityOrError,
  type BaseEntity,
  type CreateInput,
  type EntityContentForm,
} from "@brains/entity-service";
import {
  isTextUploadMediaType,
  sharedUploadScope,
  uploadTitle,
} from "@brains/plugins";
import { bufferView } from "@brains/utils/bytes";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import type { EntityRef } from "./entity-create-pipeline";
import {
  freezeUserMessageSource,
  resolveConversationMessageContent,
  type ConversationMessageRef,
  type UserMessageSource,
} from "./conversation-message-source";
import type { SystemServices } from "./types";
import type {
  PendingCreateTexts,
  RetryResolution,
} from "./pending-create-text";
import {
  guardError,
  guardRefusal,
  isUploadRefInConversation,
  notFoundHere,
  type Guarded,
} from "./tool-helpers";
import type {
  CreateToolContext,
  CreateToolInput,
  PreferredCreateSource,
  PreparedCreate,
  UploadRef,
} from "./entity-create-tool-types";

interface NormalizedCreateSource {
  content?: string;
  url?: string;
  from?: UploadRef;
  uploadRef?: UploadRef;
  conversationMessageRef?: ConversationMessageRef;
  entityRef?: EntityRef;
  transform?: CreateInput["transform"];
}

function normalizeCreateSource(
  source: PreferredCreateSource,
): NormalizedCreateSource {
  switch (source.kind) {
    case "text":
      return { content: source.content };
    case "document":
      return { content: source.document };
    case "url":
      return { url: source.url };
    case "upload": {
      const uploadRef = { kind: "upload" as const, id: source.id };
      return { from: uploadRef, uploadRef, transform: source.transform };
    }
    case "prior-response":
    case "user-message":
      return { conversationMessageRef: source };
    case "entity":
      return {
        entityRef: { entityType: source.entityType, entityId: source.entityId },
      };
    case "uploads":
      throw new Error("Several uploads are prepared one upload at a time");
  }
}

interface ResolvedEntitySource {
  ref: EntityRef;
  /** The source's Markdown body, without frontmatter. */
  content: string;
  title: string | undefined;
  visibility: BaseEntity["visibility"];
}

/** Read an existing entity's text, at the caller's visibility. */
async function resolveEntitySource(
  services: SystemServices,
  ref: EntityRef,
  toolContext: CreateToolContext,
): Promise<Guarded<ResolvedEntitySource>> {
  const result = await resolveEntityOrError(
    services.entityService,
    { entityType: ref.entityType, identifier: ref.entityId },
    {
      visibilityScope: permissionToVisibilityScope(
        toolContext.userPermissionLevel,
      ),
      logger: services.logger,
      label: "Source entity",
    },
  );
  if (!result.ok) return guardError(notFoundHere(result.error, toolContext));
  const { entity } = result;
  // A type read as its body hands back text alone, whatever it opens with.
  const content =
    services.entityService.getEntityReadForm(entity.entityType) === "body"
      ? entity.content.trim()
      : markdownBody(entity.content, { trim: true, keepEmptyBlock: true });
  if (!content) {
    return guardError(
      `Source entity ${entity.entityType}/${entity.id} has no text to use.`,
    );
  }
  const title = entity.metadata["title"];
  return {
    kind: "ok",
    value: {
      ref: { entityType: entity.entityType, entityId: entity.id },
      content,
      title: typeof title === "string" && title.trim() ? title : undefined,
      visibility: entity.visibility,
    },
  };
}

/**
 * The source a confirmation, or a question's retry hint, names: the source
 * pinned by an earlier question when a retry saves its text, else the
 * requested source frozen to the message or entity it resolved to.
 */
export function freezeConfirmationSource(
  requested: PreferredCreateSource,
  { source, retry }: SourceWithRetry,
  content: string | undefined,
): PreferredCreateSource {
  if (retry.kind === "pinned") return retry.source;
  if (requested.kind === "user-message") {
    if (!source.resolvedMessageId || content === undefined) {
      throw new Error(
        "User-message source was not resolved before confirmation",
      );
    }
    return freezeUserMessageSource(requested, {
      messageId: source.resolvedMessageId,
      content,
      ...(source.resolvedUserSource && { source: source.resolvedUserSource }),
    });
  }
  if (requested.kind === "prior-response") {
    const messageId = requested.messageId ?? source.resolvedMessageId;
    return {
      kind: "prior-response",
      ...(messageId ? { messageId } : {}),
    };
  }
  if (requested.kind === "entity" && source.entitySource) {
    return { kind: "entity", ...source.entitySource.ref };
  }
  return requested;
}

export interface ResolvedCreateSource {
  /** Text content, with a prior-response ref already resolved to its message. */
  content: string | undefined;
  url: string | undefined;
  from: NormalizedCreateSource["from"];
  uploadRef: NormalizedCreateSource["uploadRef"];
  transform: NormalizedCreateSource["transform"];
  resolvedMessageId: string | undefined;
  resolvedUserSource: UserMessageSource | undefined;
  unstatedSection?: true;
  /** The existing entity whose text is the source, when it is one. */
  entitySource: ResolvedEntitySource | undefined;
}

/** Normalise the requested source and resolve a prior-response ref to its content. */
async function resolveCreateSource(
  services: SystemServices,
  input: CreateToolInput,
  toolContext: CreateToolContext,
): Promise<Guarded<ResolvedCreateSource>> {
  const {
    content,
    url,
    from,
    uploadRef,
    conversationMessageRef,
    entityRef,
    transform,
  } = normalizeCreateSource(input.source);
  const entitySource = entityRef
    ? await resolveEntitySource(services, entityRef, toolContext)
    : undefined;
  if (entitySource?.kind === "error") return entitySource;
  const section = input.fields?.["section"];
  const resolvedMessage = conversationMessageRef
    ? await resolveConversationMessageContent(
        services,
        conversationMessageRef,
        toolContext,
        {
          confirmed: input.confirmed === true,
          title: input.title,
          ...(toolContext.toolCallId &&
            input.entityType === "doc" &&
            typeof section === "string" && { checkField: section }),
        },
      )
    : undefined;
  if (resolvedMessage && !resolvedMessage.success) {
    return guardRefusal(resolvedMessage);
  }
  const resolvedContent =
    resolvedMessage?.success === true
      ? resolvedMessage.content
      : (entitySource?.value.content ?? content);

  if (transform === "extract-markdown" && !uploadRef) {
    return guardError('Transform "extract-markdown" requires an upload ref.');
  }
  if (!resolvedContent && !url && !from) {
    return guardError(
      'Provide `source` with kind "user-message", "text", "url", "prior-response", "upload", or "entity". Use system_generate for generated content or artifacts.',
    );
  }

  return {
    kind: "ok",
    value: {
      content: resolvedContent,
      url,
      from,
      uploadRef,
      transform,
      resolvedMessageId:
        resolvedMessage?.success === true
          ? resolvedMessage.messageId
          : undefined,
      resolvedUserSource:
        resolvedMessage?.success === true ? resolvedMessage.source : undefined,
      ...(resolvedMessage?.unstatedField && { unstatedSection: true as const }),
      entitySource: entitySource?.value,
    },
  };
}

interface UploadSourceResolution {
  /** The entity type that will own the upload: the registered saver's for preserve, else the request's. */
  entityType: string;
  /** What the upload is saved as when the user gives no title. */
  title: string;
  filename: string;
  mediaType: string;
  /** A text upload's Markdown, read for transform extract-markdown. */
  markdown: string | undefined;
  uploadPreserve: PreparedCreate["uploadPreserve"];
}

/** The text of an upload whose bytes are text, to find its title in. */
async function readUploadMarkdown(
  services: SystemServices,
  upload: { id: string; mediaType: string },
): Promise<string | undefined> {
  if (!isTextUploadMediaType(upload.mediaType)) return undefined;
  const { content } = await services.runtimeUploads
    .scoped(sharedUploadScope)
    .read(upload.id);
  return bufferView(content).toString("utf8");
}

/**
 * Check the upload is reachable, name what it is saved as, and, for transform
 * "preserve", find the plugin that saves it.
 */
async function resolveUploadSource(
  services: SystemServices,
  input: {
    entityType: string;
    uploadRef: NonNullable<NormalizedCreateSource["uploadRef"]>;
    transform: NormalizedCreateSource["transform"];
  },
  toolContext: CreateToolContext,
): Promise<Guarded<UploadSourceResolution>> {
  const hasAccess = await isUploadRefInConversation(
    services,
    input.uploadRef,
    toolContext.conversationId ?? toolContext.channelId,
  );
  if (!hasAccess) {
    return guardError(
      "Upload ref is not accessible in this conversation or no longer exists.",
    );
  }
  let uploadRecord: { filename: string; mediaType: string };
  let markdown: string | undefined;
  try {
    uploadRecord = await services.runtimeUploads
      .scoped(sharedUploadScope)
      .readRecord(input.uploadRef.id);
    markdown =
      input.transform === "extract-markdown"
        ? await readUploadMarkdown(services, {
            id: input.uploadRef.id,
            mediaType: uploadRecord.mediaType,
          })
        : undefined;
  } catch {
    // A record or bytes the store cannot read is a ref that no longer resolves.
    return guardError("Upload ref not found");
  }
  const title = uploadTitle({ filename: uploadRecord.filename, markdown });
  if (input.transform !== "preserve") {
    return {
      kind: "ok",
      value: {
        entityType: input.entityType,
        title,
        filename: uploadRecord.filename,
        mediaType: uploadRecord.mediaType,
        markdown,
        uploadPreserve: undefined,
      },
    };
  }

  const registration = services.entityRegistry.getUploadSaveHandler(
    uploadRecord.mediaType,
  );
  if (!registration) {
    // Name the way out: told only that nothing preserves a text upload, a
    // model asked the user instead of importing it as a note.
    const asNote = isTextUploadMediaType(uploadRecord.mediaType)
      ? ' Keep a text upload as a note: entityType "note" with transform "extract-markdown".'
      : "";
    return guardError(
      `No installed plugin can save uploads with media type "${uploadRecord.mediaType}".${asNote}`,
    );
  }

  return {
    kind: "ok",
    value: {
      entityType: registration.entityType,
      title,
      filename: uploadRecord.filename,
      mediaType: uploadRecord.mediaType,
      markdown,
      uploadPreserve: {
        upload: input.uploadRef,
        filename: uploadRecord.filename,
        mediaType: uploadRecord.mediaType,
        handler: registration.handler,
      },
    },
  };
}

type UploadTextSource = Pick<
  ResolvedCreateSource,
  "content" | "from" | "transform"
>;

/**
 * An upload imported with extract-markdown: a type that imports Markdown
 * (a note) reads the file itself, so the upload ref goes on; any other type
 * takes a text upload's text as its own, exactly as it takes pasted text.
 */
function resolveUploadText(
  services: SystemServices,
  entityType: string,
  source: UploadTextSource,
  upload: UploadSourceResolution | undefined,
): Guarded<UploadTextSource> {
  const registry = services.entityRegistry;
  if (
    source.transform !== "extract-markdown" ||
    !upload ||
    registry.getEntityTypeConfig(entityType).markdownImport
  ) {
    return { kind: "ok", value: source };
  }
  if (upload.markdown === undefined) {
    const importers = registry
      .getAllEntityTypes()
      .filter((type) => registry.getEntityTypeConfig(type).markdownImport);
    const importAs =
      importers.length > 0
        ? `Import it as a ${importers.join(" or ")}, or keep`
        : "Keep";
    return guardError(
      `A ${entityType} takes the text of a text upload; ${upload.filename} (${upload.mediaType}) is not text. ${importAs} the file itself with transform "preserve".`,
    );
  }
  return {
    kind: "ok",
    value: { content: upload.markdown, from: undefined, transform: undefined },
  };
}

/** The resolved source, and whether a retry saves text an earlier question pinned. */
interface SourceWithRetry {
  source: ResolvedCreateSource;
  retry: RetryResolution;
}

/**
 * Resolve the requested source. A retry after a question saves the text
 * pinned when the question was asked: when the source it names resolves only
 * in the message that text came from, or to the model's own copy of it.
 */
export async function resolveSourceWithRetry(
  services: SystemServices,
  input: CreateToolInput,
  toolContext: CreateToolContext,
  pending: PendingCreateTexts,
  pendingKey: string | undefined,
): Promise<Guarded<SourceWithRetry>> {
  const resolved = await resolveCreateSource(services, input, toolContext);
  if (resolved.kind === "error") {
    const original = pendingKey
      ? pending.fromOriginal(pendingKey, input.source)
      : undefined;
    if (!original) return resolved;
    const fits = await resolveCreateSource(
      services,
      { ...input, source: original.source },
      toolContext,
    );
    if (fits.kind === "error") return resolved;
    const { pinned } = original;
    return {
      kind: "ok",
      value: {
        source: {
          content: pinned.content,
          url: undefined,
          from: undefined,
          uploadRef: undefined,
          transform: undefined,
          resolvedMessageId: undefined,
          resolvedUserSource: undefined,
          entitySource: undefined,
        },
        retry: pinned,
      },
    };
  }
  const retry: RetryResolution = pendingKey
    ? pending.resolve(pendingKey, {
        source: input.source,
        content: resolved.value.content,
        resolvedMessageId: resolved.value.resolvedMessageId,
      })
    : { kind: "as-given" };
  return { kind: "ok", value: { source: resolved.value, retry } };
}

/**
 * What the text a source resolves to is: a whole document, when the source
 * says so (a user message selected from its opening --- fence, or an
 * uploaded file), and otherwise a body, which is never read for frontmatter.
 */
export function sourceContentForm(
  source: PreferredCreateSource,
): EntityContentForm {
  return source.kind === "document" ||
    source.kind === "upload" ||
    (source.kind === "user-message" && source.boundaryMode === "frontmatter")
    ? "document"
    : "body";
}

/** What a create saves, once its upload is read. */
export interface CreateContent {
  /** The type it saves as: a kept upload's saver's, else the requested one. */
  entityType: string;
  content: string | undefined;
  from: UploadRef | undefined;
  transform: CreateInput["transform"];
  upload: UploadSourceResolution | undefined;
}

/**
 * Read the upload a create names, and settle the text it saves: the text a
 * retry keeps pinned, a text upload's own text, or the resolved source's.
 */
export async function resolveCreateContent(
  services: SystemServices,
  input: CreateToolInput,
  { source, retry }: SourceWithRetry,
  toolContext: CreateToolContext,
): Promise<Guarded<CreateContent>> {
  const upload = source.uploadRef
    ? await resolveUploadSource(
        services,
        {
          entityType: input.entityType,
          uploadRef: source.uploadRef,
          transform: source.transform,
        },
        toolContext,
      )
    : undefined;
  if (upload?.kind === "error") return upload;
  const entityType = upload?.value.entityType ?? input.entityType;
  const uploadText = resolveUploadText(
    services,
    entityType,
    source,
    upload?.value,
  );
  if (uploadText.kind === "error") return uploadText;
  return {
    kind: "ok",
    value: {
      entityType,
      content:
        retry.kind === "pinned" ? retry.content : uploadText.value.content,
      from: uploadText.value.from,
      transform: uploadText.value.transform,
      upload: upload?.value,
    },
  };
}
