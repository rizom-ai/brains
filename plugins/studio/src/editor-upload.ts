import { canWriteVisibility } from "@brains/sdk/internal/entity-runtime";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import {
  makingPublicDenied,
  recordStudioMutationAudit,
  requireEntityAction,
} from "./editor-access";
import { defaultVisibility } from "./editor-entity-create";
import { readWorkEntity } from "./group-notes";
import { z } from "@brains/utils/zod";
import type {
  StudioRequestAccess,
  EditorRouteOptions,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { StudioContext } from "./studio-context";

const UPLOAD_FORM_FIELD = "file";
const MB = 1024 * 1024;
/** What a type takes unless it names its own limit. */
const UPLOAD_DEFAULT_MAX_BYTES = 10 * MB;
/** The most Studio takes for any type; a type's own limit stays under it. */
const UPLOAD_CEILING_BYTES = 25 * MB;
/** Room for the form's boundaries and headers around the file. */
const MULTIPART_ALLOWANCE_BYTES = 64 * 1024;

/** The largest upload request. */
export const UPLOAD_MAX_BODY_BYTES: number =
  UPLOAD_CEILING_BYTES + MULTIPART_ALLOWANCE_BYTES;

function tooLarge(limitBytes: number): Response {
  return jsonResponse(
    {
      error: `This file is too large: the limit is ${Math.floor(limitBytes / MB)} MB.`,
    },
    413,
  );
}

const writingSource = z.object({
  principal: z.string().min(1),
  entityType: z.string().min(1),
  id: z.string().min(1).nullable(),
  visibility: contentVisibilitySchema,
});

/** The entry an image is uploaded into; no id while that entry is new. */
interface UploadedInto {
  targetEntityType?: string;
  targetEntityId?: string;
}

/**
 * The form may narrow an upload, but cannot widen the stored audience. What
 * is uploaded into an entry came from it, except for the brain's own pages,
 * such as its profile: a picture there is the brain's, and stands by itself.
 */
async function checkWriting(
  context: StudioContext,
  access: StudioRequestAccess,
  form: FormData,
): Promise<Response | UploadedInto> {
  const input = writingSource.safeParse({
    principal: form.get("principal"),
    entityType: form.get("writingType"),
    id: form.get("writingId"),
    visibility: form.get("visibility"),
  });
  if (
    !input.success ||
    ["principal", "writingType", "writingId"].some(
      (key) => form.getAll(key).length > 1,
    )
  )
    return jsonResponse({ error: "Invalid image source" }, 400);
  const { principal, entityType, id, visibility } = input.data;
  if (principal !== access.principal.userId)
    return jsonResponse({ error: "Account changed. Reopen the entry." }, 403);
  if (!context.entities.getEffectiveFrontmatterSchema(entityType))
    return jsonResponse({ error: "Entry unavailable" }, 404);
  const denied = await requireEntityAction(
    context,
    entityType,
    id ? "update" : "create",
    access,
  );
  if (denied) return denied;
  const into = context.shapes.isSingleton(entityType)
    ? {}
    : { targetEntityType: entityType, ...(id && { targetEntityId: id }) };
  if (!id) return into;
  const source = await readWorkEntity(context, access, { entityType, id });
  if (!source) return jsonResponse({ error: "Entry unavailable" }, 404);
  if (source.viaGroup || source.keptFor.length)
    return jsonResponse(
      {
        error:
          "New images cannot be limited to this group. Choose an existing image instead.",
      },
      403,
    );
  const saved = source.entity.visibility;
  if (
    (saved === "restricted" && visibility !== saved) ||
    (saved === "shared" && visibility === "public")
  )
    return jsonResponse(
      { error: "The audience changed. Reopen the entry before uploading." },
      409,
    );
  return into;
}

export async function handleUpload(
  context: StudioContext,
  request: Request,
  routePath: string,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  const declaredSize = Number(request.headers.get("content-length"));
  // Refused before the body is read: no type takes more than the ceiling.
  if (Number.isFinite(declaredSize) && declaredSize > UPLOAD_MAX_BODY_BYTES) {
    return tooLarge(UPLOAD_CEILING_BYTES);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ error: "Invalid multipart upload" }, 400);
  }

  const file = form.get(UPLOAD_FORM_FIELD);
  if (!(file instanceof File)) {
    return jsonResponse({ error: "Missing upload file" }, 400);
  }

  const registration = context.entities.getUploadSaveHandler(file.type);
  if (!registration) {
    return jsonResponse(
      { error: `No handler accepts uploads of type ${file.type}` },
      415,
    );
  }
  const limit = Math.min(
    registration.maxBytes ?? UPLOAD_DEFAULT_MAX_BYTES,
    UPLOAD_CEILING_BYTES,
  );
  if (file.size > limit) return tooLarge(limit);
  const actionError = await requireEntityAction(
    context,
    registration.entityType,
    "create",
    access,
  );
  if (actionError) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "upload",
      "denied",
      registration.entityType,
      undefined,
      "entity-action-policy",
    );
    return actionError;
  }

  // Set the audience on creation, never by narrowing an already public file.
  const requested = form.getAll("visibility");
  const visibility = contentVisibilitySchema.optional().safeParse(requested[0]);
  if (
    !visibility.success ||
    requested.length > 1 ||
    (requested.length &&
      !["document", "image"].includes(registration.entityType))
  )
    return jsonResponse({ error: "Invalid upload visibility" }, 400);
  let into: UploadedInto = {};
  if (["writingType", "writingId", "principal"].some((key) => form.has(key))) {
    if (registration.entityType !== "image")
      return jsonResponse({ error: "Expected an image" }, 400);
    const checked = await checkWriting(context, access, form);
    if (checked instanceof Response) return checked;
    into = checked;
  }
  if (
    visibility.data &&
    !canWriteVisibility(access.permissionLevel, visibility.data)
  )
    return jsonResponse({ error: "Cannot create at this visibility" }, 403);
  // Public only from someone who may publish the type, asked for or not.
  const level =
    visibility.data ??
    (await defaultVisibility(context, access, registration.entityType));
  if (visibility.data === "public") {
    const denied = await makingPublicDenied(
      context,
      registration.entityType,
      access,
    );
    if (denied) return denied.response;
  }

  const store = context.sharedUploads({ routePath });
  const record = await store.save({
    filename: file.name,
    mediaType: file.type,
    content: Buffer.from(await file.arrayBuffer()),
  });

  let result: Awaited<ReturnType<typeof registration.handler>>;
  try {
    result = await registration.handler(
      {
        upload: { kind: "upload", id: record.id },
        ...((visibility.data !== undefined || level !== "public") && {
          visibility: level,
        }),
        ...into,
      },
      {
        interfaceType: "studio",
        actor: access.actor,
        userPermissionLevel: access.permissionLevel,
      },
    );
  } catch {
    // The staged upload is discarded and the caller told the promotion
    // failed. The reason stays server-side rather than in the response.
    await store.remove(record.id);
    // 500, not 502: a proxy in front of the brain (Cloudflare) replaces an
    // origin 502 with its own page, and the reason never reaches the caller.
    return jsonResponse({ error: "Upload promotion failed" }, 500);
  }

  if (!result.success) {
    await store.remove(record.id);
    // The type read the file and would not keep it: the request is what is
    // wrong, and the reason is the type's to give.
    return jsonResponse({ error: result.error }, 422);
  }
  await recordStudioMutationAudit(
    recordAuditEvent,
    access,
    "upload",
    "allowed",
    registration.entityType,
    result.data.entityId,
  );
  return jsonResponse(
    { entityId: result.data.entityId, jobId: result.data.jobId },
    201,
  );
}
