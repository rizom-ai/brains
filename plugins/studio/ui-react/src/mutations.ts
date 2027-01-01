import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import type { EntityIdPathInput } from "@brains/sdk/internal/entity-runtime";
import { ApiError, type StudioApi } from "./api";
import type { WritingImage } from "./api-types";
import type { VersionError } from "./translation-mode";
import { errorMessage } from "./ui-utils";

/** One language version a save writes beside its entry. */
export interface VersionInput {
  language: string;
  texts: Record<string, unknown>;
  /** The version it was opened at; null when none was stored then. */
  baseContentHash: string | null;
}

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
      audience?: string;
      /** The brains whose answers were put into the draft. */
      writtenFrom?: string[];
      /** The person agreed that this public entry leaves the site for it. */
      keepHere?: true;
      /** The language versions that changed, written after the entry. */
      versions?: VersionInput[];
      /** The entry itself is unchanged: only its versions are written. */
      entryUnchanged?: boolean;
      /** The conflicts that hold older texts of this draft, dropped after it. */
      refusedSaves?: string[];
    };

export interface DeleteEntityInput {
  entityType: string;
  id: string;
  /** Content hash of the version the person saw when they chose delete. */
  baseContentHash: string;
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
  /** How many language versions the save wrote or deleted. */
  versionsWritten?: number;
  /** The language versions the save could not write, and why. */
  versionErrors?: VersionError[];
  /** An older text of the draft could not be dropped from the Inbox. */
  refusedSavesLeft?: true;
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
  writing?: WritingImage,
): Promise<UploadFileResult> {
  if (writing?.group)
    return Promise.reject(
      new Error(
        "New images cannot be limited to this group. Choose an existing image instead.",
      ),
    );
  return api.media.uploadFile(file, writing?.visibility, writing);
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
  visibility: string,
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
  return api.media.uploadFile(
    type === file.type ? file : new File([file], file.name, { type }),
    visibility,
  );
}

export function removeEntity(
  api: StudioApi,
  input: DeleteEntityInput,
): Promise<{ deleted: boolean }> {
  return api.deleteEntity(input.entityType, input.id, input.baseContentHash);
}

export function saveEntity(
  api: StudioApi,
  input: SaveEntityInput,
  owner?: string,
): Promise<SaveEntityResult> {
  const body = input.body === undefined ? {} : { body: input.body };
  if (input.kind === "create") {
    return api.createEntity(
      {
        entityType: input.entityType,
        ...(input.idPath && { idPath: input.idPath }),
        frontmatter: input.frontmatter,
        ...body,
      },
      owner,
    );
  }
  // An entry left as it was is not written again: a write could restate
  // its file in another order.
  const entry: Promise<SaveEntityResult> = input.entryUnchanged
    ? Promise.resolve({ entityId: input.id, jobId: "", skipped: true })
    : api.updateEntity(
        {
          entityType: input.entityType,
          id: input.id,
          frontmatter: input.frontmatter,
          baseContentHash: input.baseContentHash,
          ...(input.audience && { audience: input.audience }),
          ...(input.writtenFrom && { writtenFrom: input.writtenFrom }),
          ...(input.keepHere && { keepHere: input.keepHere }),
          ...body,
        },
        owner,
      );
  return entry
    .then((result) => saveVersions(api, input, result))
    .then((result) => dropRefusedSaves(api, input, result));
}

/** Drop what the brain kept of this draft when it refused to save it: each
 * is older than the text stored now. */
async function dropRefusedSaves(
  api: StudioApi,
  { refusedSaves = [] }: Extract<SaveEntityInput, { kind: "update" }>,
  result: SaveEntityResult,
): Promise<SaveEntityResult> {
  const outcomes = await Promise.allSettled(
    refusedSaves.map((conflictId) => api.dismissConflict(conflictId)),
  );
  const left = outcomes.some(
    (outcome) =>
      outcome.status === "rejected" &&
      // Someone else settled it meanwhile.
      !(outcome.reason instanceof ApiError && outcome.reason.status === 409),
  );
  return left ? { ...result, refusedSavesLeft: true } : result;
}

/**
 * Write the language versions that changed, once their entry is saved: each
 * on its own, so one refused leaves the others written.
 */
async function saveVersions(
  api: StudioApi,
  input: Extract<SaveEntityInput, { kind: "update" }>,
  result: SaveEntityResult,
): Promise<SaveEntityResult> {
  const versions = input.versions ?? [];
  if (versions.length === 0) return result;
  const outcomes = await Promise.allSettled(
    versions.map((version) =>
      api.saveTranslation({
        entityType: input.entityType,
        id: input.id,
        ...version,
      }),
    ),
  );
  const versionErrors = outcomes.flatMap((outcome, index) =>
    outcome.status === "rejected"
      ? [
          {
            language: versions[index]?.language ?? "",
            message: errorMessage(outcome.reason),
          },
        ]
      : [],
  );
  const versionsWritten = outcomes.filter(
    (outcome) =>
      outcome.status === "fulfilled" && outcome.value.skipped !== true,
  ).length;
  return {
    ...result,
    versionsWritten,
    ...(versionErrors.length > 0 && { versionErrors }),
  };
}
