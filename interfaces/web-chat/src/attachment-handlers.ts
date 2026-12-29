import {
  createArtifactResponse,
  type InterfaceRuntime,
  resolveMessageArtifactAccess,
} from "@brains/sdk/internal/interface-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";

type PermissionLevelResolver = (
  request: Request,
) => Promise<UserPermissionLevel>;
type EntityService = InterfaceRuntime["entityReads"];
type ArtifactEntityType = "document" | "image" | "video";

interface AttachmentHandlerDeps {
  resolvePermissionLevel: PermissionLevelResolver;
  createAuthLoginRequiredResponse: (request: Request) => Response;
  entityService: EntityService;
}

/** How each artifact type names itself in an answer that refuses it. */
const ARTIFACT_LABELS: Record<
  ArtifactEntityType,
  { name: string; notReadable: string }
> = {
  document: { name: "Document", notReadable: "Document content is not a PDF" },
  image: { name: "Image", notReadable: "Image content is not an image" },
  video: { name: "Video", notReadable: "Video content is not an MP4" },
};

/**
 * An artifact's bytes, for a caller allowed to see it: the record is read
 * at the caller's scope, and only its own stored reference is opened, so
 * bytes shared with another artifact never answer for this one.
 */
export async function handleArtifactAttachmentRequest(
  entityType: ArtifactEntityType,
  request: Request,
  deps: AttachmentHandlerDeps,
): Promise<Response> {
  const permissionLevel = await deps.resolvePermissionLevel(request);
  if (permissionLevel === "public") {
    return deps.createAuthLoginRequiredResponse(request);
  }

  const labels = ARTIFACT_LABELS[entityType];
  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) {
    return new Response(`Missing ${entityType} id`, { status: 400 });
  }

  const entity = await resolveVisibleArtifactEntity({
    entityType,
    id,
    permissionLevel,
    entityService: deps.entityService,
  });
  if (!entity) {
    return new Response(`${labels.name} not found`, { status: 404 });
  }
  const response = await createArtifactResponse(deps.entityService, {
    entityType,
    id,
    entity,
    disposition: url.searchParams.has("download") ? "attachment" : "inline",
  });
  return response ?? new Response(labels.notReadable, { status: 415 });
}

async function resolveVisibleArtifactEntity(input: {
  entityType: ArtifactEntityType;
  id: string;
  permissionLevel: UserPermissionLevel;
  entityService: EntityService;
}): Promise<
  | {
      content: unknown;
      metadata: Record<string, unknown> | null | undefined;
    }
  | undefined
> {
  const entityRef = { entityType: input.entityType, id: input.id };
  const access = await resolveMessageArtifactAccess({
    entityRef,
    userLevel: input.permissionLevel,
    // Access checks read the stored reference; bytes load only for the body.
    getEntity: (ref, visibilityScope) =>
      input.entityService.getEntity({
        ...ref,
        visibilityScope,
      }),
  });

  return access.status === "visible" ? access.entity : undefined;
}
