import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import type { EntityIdPathInput } from "@brains/sdk/internal/entity-runtime";
import type { StudioApi } from "./api";

export type SaveEntityInput =
  | {
      kind: "create";
      entityType: string;
      idPath?: EntityIdPathInput;
      frontmatter: Record<string, unknown>;
      body?: string;
    }
  | {
      kind: "update";
      entityType: string;
      id: string;
      frontmatter: Record<string, unknown>;
      body?: string;
      baseContentHash: string;
    };

export interface DeleteEntityInput {
  entityType: string;
  id: string;
}

export interface DeclarativeWorkspaceActionInput {
  workspaceId: string;
  action: RuntimeOperatorActionControl;
}

export interface UploadFileResult {
  entityId: string;
  jobId?: string;
}

export interface SaveEntityResult {
  entityId: string;
  jobId: string;
  skipped?: boolean;
}

export function runDeclarativeWorkspaceAction(
  api: StudioApi,
  input: DeclarativeWorkspaceActionInput,
): Promise<unknown> {
  return api.runWorkspaceAction(input.workspaceId, {
    actionId: input.action.actionId,
    input: input.action.input,
    ...(input.action.invocation?.mode === "prepare"
      ? { mode: "prepare" }
      : input.action.invocation?.mode === "execute"
        ? {
            mode: "execute",
            confirmationToken: input.action.invocation.token,
          }
        : {}),
  });
}

export function uploadImage(
  api: StudioApi,
  file: File,
): Promise<UploadFileResult> {
  return api.uploadFile(file);
}

/** The media types the Documents page takes, by the extension of each. */
const DOCUMENT_UPLOAD_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".epub": "application/epub+zip",
};

/** What a file picker offers on the Documents page. */
export const DOCUMENT_UPLOAD_ACCEPT: string = [
  ...Object.values(DOCUMENT_UPLOAD_TYPES),
  ...Object.keys(DOCUMENT_UPLOAD_TYPES),
].join(",");

/**
 * Upload a file to the Documents page; anything but a PDF or an EPUB is
 * turned away. A browser that gives a file no type has it from its name.
 */
export async function uploadDocument(
  api: StudioApi,
  file: File,
): Promise<UploadFileResult> {
  const named =
    DOCUMENT_UPLOAD_TYPES[
      file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
    ];
  const type = file.type === "" ? named : file.type;
  // The upload route would file another type under its own page.
  if (
    type === undefined ||
    !Object.values(DOCUMENT_UPLOAD_TYPES).includes(type)
  )
    throw new Error("Documents takes PDF and EPUB files.");
  return api.uploadFile(
    type === file.type ? file : new File([file], file.name, { type }),
  );
}

export function removeEntity(
  api: StudioApi,
  input: DeleteEntityInput,
): Promise<{ deleted: boolean }> {
  return api.deleteEntity(input.entityType, input.id);
}

export function saveEntity(
  api: StudioApi,
  input: SaveEntityInput,
): Promise<SaveEntityResult> {
  const body = input.body === undefined ? {} : { body: input.body };
  if (input.kind === "create") {
    return api.createEntity({
      entityType: input.entityType,
      ...(input.idPath && { idPath: input.idPath }),
      frontmatter: input.frontmatter,
      ...body,
    });
  }
  return api.updateEntity({
    entityType: input.entityType,
    id: input.id,
    frontmatter: input.frontmatter,
    baseContentHash: input.baseContentHash,
    ...body,
  });
}
