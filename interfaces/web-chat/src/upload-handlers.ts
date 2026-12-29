import { chatUploadResponseSchema } from "@brains/contracts/chat";
import {
  RuntimeUploadStoreError,
  defaultMessageUploadFilename,
  chatAttachmentFromUpload,
  messageUploadLargestMaxBytes,
  sanitizeUploadFilename,
  userContentResponseHeaders,
  validateMessageUpload,
  type ChatAttachment,
  type ResolvedRuntimeUpload,
  type RuntimeUploadRecord,
  type ScopedRuntimeUploadStore,
  type ValidatedMessageUpload,
} from "@brains/sdk/internal/interface-runtime";
import { webChatUploadRefKind } from "./upload-store";

const webChatUploadFormField = "file";
/* Extra slack over the text-file size limit to cover the multipart envelope
   (boundary, headers) when guarding on Content-Length before buffering. */
const webChatUploadEnvelopeSlackBytes = 16_384;

/** The largest upload request: the largest file and its envelope. */
export const webChatUploadMaxBodyBytes: number =
  messageUploadLargestMaxBytes + webChatUploadEnvelopeSlackBytes;

type AuthSessionResolver = (request: Request) => Promise<boolean>;

interface UploadHandlerDeps {
  resolveAuthSession: AuthSessionResolver;
  getUploadStore: () => ScopedRuntimeUploadStore;
}

export async function handleUploadRequest(
  request: Request,
  deps: UploadHandlerDeps,
): Promise<Response> {
  if (!(await deps.resolveAuthSession(request))) {
    return new Response("Forbidden", { status: 403 });
  }

  // Reject obviously oversized bodies before buffering the whole upload into
  // memory. Best-effort: Content-Length may be absent, so the post-decode
  // size check below remains authoritative, by the file's own type.
  const declaredSize = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(declaredSize) &&
    declaredSize > webChatUploadMaxBodyBytes
  ) {
    return new Response("File upload too large", { status: 400 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response("Invalid multipart upload", { status: 400 });
  }

  const file = formData.get(webChatUploadFormField);
  if (!(file instanceof File)) {
    return new Response("Missing upload file", { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const validated = validateMessageUpload({
    filename: file.name,
    mediaType: file.type,
    content: buffer,
  });
  if (!validated.ok) {
    return new Response(validated.message, { status: 400 });
  }

  const store = deps.getUploadStore();
  const record = await store.save({
    filename: validated.filename,
    mediaType: validated.mediaType,
    content: buffer,
  });

  return Response.json(
    chatUploadResponseSchema.parse(store.toResponseBody(record)),
    { status: 201 },
  );
}

export async function handleUploadDownloadRequest(
  request: Request,
  deps: UploadHandlerDeps,
): Promise<Response> {
  if (!(await deps.resolveAuthSession(request))) {
    return new Response("Forbidden", { status: 403 });
  }

  const uploadId = new URL(request.url).searchParams.get("id")?.trim();
  if (!uploadId) {
    return new Response("Missing upload id", { status: 400 });
  }

  const resolved = await readStoredUpload(uploadId, deps.getUploadStore());
  if (resolved instanceof Response) return resolved;
  const { record, content } = resolved;

  const validated = validateStoredUpload(record, content);
  if (validated instanceof Response) return validated;

  const disposition = new URL(request.url).searchParams.has("download")
    ? "attachment"
    : "inline";
  const body = new Uint8Array(content).buffer;
  // By the recorded type, not the one validation would give it now: a record
  // naming a type a browser runs is never shown, whatever its filename.
  return new Response(body, {
    headers: userContentResponseHeaders({
      mediaType: record.mediaType,
      filename: record.filename,
      sizeBytes: content.byteLength,
      disposition,
    }),
  });
}

export function resolveInlineUploadPart(file: {
  filename?: string | undefined;
  mediaType?: string | undefined;
  url: string;
}): ChatAttachment | Response {
  const filename = sanitizeUploadFilename(
    file.filename ?? defaultMessageUploadFilename,
  );
  const decoded = decodeUploadedDataUrl(file.url);
  if (!decoded) {
    return new Response(`Unsupported file upload URL: ${filename}`, {
      status: 400,
    });
  }

  const validated = validateMessageUpload({
    filename,
    mediaType: file.mediaType,
    content: decoded.buffer,
  });
  if (!validated.ok) {
    return new Response(validated.message, { status: 400 });
  }

  return uploadAttachment(validated, decoded.buffer);
}

export async function resolveReferencedUpload(
  uploadId: string,
  uploadStore: ScopedRuntimeUploadStore,
): Promise<ChatAttachment | Response> {
  const resolved = await readStoredUpload(uploadId, uploadStore);
  if (resolved instanceof Response) return resolved;

  const { record, content } = resolved;
  const validated = validateStoredUpload(record, content);
  if (validated instanceof Response) return validated;

  return uploadAttachment(validated, content, {
    kind: webChatUploadRefKind,
    id: uploadId,
  });
}

async function readStoredUpload(
  uploadId: string,
  uploadStore: ScopedRuntimeUploadStore,
): Promise<ResolvedRuntimeUpload | Response> {
  try {
    return await uploadStore.read(uploadId);
  } catch (error) {
    if (error instanceof RuntimeUploadStoreError) {
      return uploadStoreErrorToResponse(error);
    }
    throw error;
  }
}

function validateStoredUpload(
  record: RuntimeUploadRecord,
  content: Uint8Array,
): ValidatedMessageUpload | Response {
  const validated = validateMessageUpload({
    filename: record.filename,
    mediaType: record.mediaType,
    content,
  });
  if (!validated.ok) {
    return new Response(validated.message, { status: 400 });
  }
  return validated;
}

function uploadStoreErrorToResponse(error: RuntimeUploadStoreError): Response {
  switch (error.code) {
    case "invalid_ref":
      return new Response("Invalid upload ref", { status: 400 });
    case "invalid_metadata":
      return new Response("Invalid upload metadata", { status: 500 });
    case "not_found":
      return new Response("Upload not found", { status: 404 });
  }
}

function decodeUploadedDataUrl(
  url: string,
): { buffer: Buffer; byteLength: number } | null {
  const match = /^data:[^,]*,(.*)$/s.exec(url);
  if (!match) return null;

  const metadata = url.slice(5, url.indexOf(","));
  const isBase64 = metadata
    .split(";")
    .some((part) => part.toLowerCase() === "base64");
  try {
    const buffer = isBase64
      ? Buffer.from(match[1] ?? "", "base64")
      : Buffer.from(decodeURIComponent(match[1] ?? ""), "utf8");
    return { buffer, byteLength: buffer.byteLength };
  } catch {
    return null;
  }
}

/** A validated upload as the agent is handed it, its text as validation read it. */
function uploadAttachment(
  upload: ValidatedMessageUpload,
  content: Uint8Array,
  source?: ChatAttachment["source"],
): ChatAttachment {
  return chatAttachmentFromUpload({
    filename: upload.filename,
    mediaType: upload.mediaType,
    content,
    sizeBytes: upload.sizeBytes,
    source,
    ...(upload.kind === "text" && { text: upload.text }),
  });
}
