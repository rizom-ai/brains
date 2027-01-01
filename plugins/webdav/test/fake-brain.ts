import { memoryKeptStore } from "../src/dav-kept";
import type {
  AgentAskConfirmRequest,
  AgentAskRequest,
  AgentResponse,
  CommentActRequest,
  CommentListRequest,
  CommentThread,
  PublishRequest,
  RecordConflictRequest,
  ResolveConflictRequest,
} from "@brains/contracts";
import { memoryMountBases } from "../src/dav-mounts";
import type { AppendAuthAuditEventInput } from "@brains/contracts";
import {
  EntityValidationError,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import type { DavRoutesOptions } from "../src/dav-request";
import { fakeReader } from "./fake-reader";
import { z } from "@brains/utils/zod";

/** Writes for a test that makes none: every one of them fails loudly. */
export const noWrites: DavRoutesOptions["writes"] = {
  maxFileBytes: 1024,
  maxAssetBytes: 4096,
  stageAsset: async () => {
    throw new Error("No writes expected");
  },
  discardStagedAsset: async () => {
    throw new Error("No writes expected");
  },
  deserializeEntity: () => {
    throw new Error("No writes expected");
  },
  unkeptText: () => {
    throw new Error("No writes expected");
  },
  updateEntity: async () => {
    throw new Error("No writes expected");
  },
  createEntity: async () => {
    throw new Error("No writes expected");
  },
  deleteEntity: async () => {
    throw new Error("No writes expected");
  },
  renameEntity: async () => {
    throw new Error("No writes expected");
  },
  permissions: {
    assertEntityActionAllowed: () => {
      throw new Error("No writes expected");
    },
  },
  recordAudit: async () => {
    throw new Error("No writes expected");
  },
};

/** What a save handed the entity service. */
export interface RecordedUpdate {
  entity: BaseEntity;
  expectedContentHash: string | undefined;
  interfaceType: string | undefined;
  actorUserId: string | undefined;
  /** What the save said its content is; a file is a whole document. */
  contentForm?: "body" | "document" | undefined;
}

export interface FakeBrain {
  options: Pick<
    DavRoutesOptions,
    | "reader"
    | "writes"
    | "mounts"
    | "kept"
    | "recordConflict"
    | "conflictPending"
    | "resolveConflict"
    | "publish"
    | "comments"
    | "commentAct"
    | "ask"
    | "confirmAsk"
    | "shapes"
    | "changes"
    | "searchBrains"
    | "connectedBrains"
    | "resolveEntryLink"
  >;
  /** Losing saves the drive handed over to be kept. */
  conflicts: RecordConflictRequest[];
  /** What the drive asked the agent, and the yes or no it passed on. */
  asked: AgentAskRequest[];
  askConfirmed: AgentAskConfirmRequest[];
  /** What the agent answers a turn with. */
  agentSays: AgentResponse;
  /** Why the chat interface refuses, when it does. */
  askRefusal: string | undefined;
  /** Whether an interface that holds the agent runs on this brain. */
  chatAvailable: boolean;
  /** What the drive asked the publishing pipeline to publish. */
  publishAsked: PublishRequest[];
  /** Why the pipeline refuses to publish, when it does. */
  publishRefusal: string | undefined;
  /** Whether a publishing pipeline runs on this brain. */
  publishingAvailable: boolean;
  /** What the drive asked the keeper of comments: lists, and actions. */
  commentsListed: CommentListRequest[];
  commentActs: CommentActRequest[];
  /** The threads the keeper of comments answers with; the first for an action. */
  threads: CommentThread[];
  /** Why the keeper of comments refuses, when it does. */
  commentRefusal: string | undefined;
  /** Whether anything keeps comments on this brain. */
  commentsAvailable: boolean;
  /** What the drive asked the conflict service to settle. */
  settled: ResolveConflictRequest[];
  /** Why the conflict service refuses to settle, when it does. */
  settleRefusal: string | undefined;
  /** Settle every conflict kept so far, as the Inbox does. */
  resolveConflicts(): void;
  /** What a search finds, and what it was asked. */
  searched: {
    answer: Array<{
      entityType: string;
      entityId: string;
      score: number;
      excerpt: string;
    }>;
    asked: Array<{ query: string; options: unknown }>;
  };
  /** What the store answers as nearest to any entity, and what it was asked. */
  nearest: {
    answer: Array<{ entityType: string; entityId: string; distance: number }>;
    asked: Array<Parameters<DavRoutesOptions["reader"]["nearestToEntity"]>[0]>;
    /** A brain that keeps no index of meaning refuses to tell. */
    unindexed?: boolean;
  };
  /** Whether anything holds a conflict; a brain without it refuses. */
  conflictsAvailable: boolean;
  entities: BaseEntity[];
  updates: RecordedUpdate[];
  creates: RecordedUpdate[];
  deletes: Array<{ entityType: string; id: string }>;
  /** What a rename handed the entity service. */
  renames: Array<{
    entityType: string;
    id: string;
    newId: string;
    expectedContentHash: string | undefined;
    actorUserId: string | undefined;
    interfaceType: string | undefined;
  }>;
  /** Published asset bytes by reference: what the drive can read back. */
  assets: Record<string, Uint8Array>;
  /** References staged and then discarded without being published. */
  discarded: string[];
  audit: AppendAuthAuditEventInput[];
  /** Runs once, just before the next update is applied: another writer. */
  beforeNextUpdate: (() => void) | undefined;
}

function frontmatter(markdown: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? "";
  return Object.fromEntries(
    block
      .split("\n")
      .map((line) => /^([a-zA-Z]+):\s*(.*)$/.exec(line))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", match[2] ?? ""]),
  );
}

/**
 * A brain's reads and writes over one list of entities. A document whose
 * frontmatter says `title: INVALID` fails validation, `title: UNPARSEABLE`
 * cannot be parsed at all, one with
 * `title: NORMALIZE` is stored in another form than it was sent, and types
 * named `locked` refuse updates; `post` has a published status, and so
 * has `sealed`, which an admin publishes and nobody updates.
 */
export function fakeBrain(
  entities: BaseEntity[],
  /** Registered types; those of the entities when not given. */
  types?: string[],
  assets: Record<string, Uint8Array> = {},
): FakeBrain {
  const nearest: FakeBrain["nearest"] = { answer: [], asked: [] };
  const searched: FakeBrain["searched"] = { answer: [], asked: [] };
  const staged = new Map<string, Uint8Array>();
  const resolved = new Set<string>();
  /** Staged bytes are published with the entity that references them. */
  const publish = (asset: { ref: string } | undefined): void => {
    const bytes = asset ? staged.get(asset.ref) : undefined;
    if (asset && bytes) assets[asset.ref] = bytes;
  };
  const brain: FakeBrain = {
    entities,
    updates: [],
    creates: [],
    deletes: [],
    renames: [],
    assets,
    discarded: [],
    audit: [],
    beforeNextUpdate: undefined,
    nearest,
    searched,
    asked: [],
    askConfirmed: [],
    agentSays: {
      text: "You steep it.",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    },
    askRefusal: undefined,
    chatAvailable: true,
    publishAsked: [],
    publishRefusal: undefined,
    publishingAvailable: true,
    commentsListed: [],
    commentActs: [],
    threads: [],
    commentRefusal: undefined,
    commentsAvailable: true,
    conflicts: [],
    settled: [],
    settleRefusal: undefined,
    conflictsAvailable: true,
    resolveConflicts: (): void => {
      brain.conflicts.forEach((_, index) =>
        resolved.add(`conflict-${index + 1}`),
      );
    },
    options: {
      // Held by the brain, as runtime-state is: a new server finds it again.
      mounts: memoryMountBases(() => 1_800_000_000_000),
      // Held by the brain, as runtime-state is: a new server finds it again.
      kept: memoryKeptStore(),
      recordConflict: async (request): Promise<string | undefined> => {
        if (!brain.conflictsAvailable) return undefined;
        brain.conflicts.push(request);
        return `conflict-${brain.conflicts.length}`;
      },
      conflictPending: async (conflictId): Promise<boolean> =>
        !resolved.has(conflictId),
      ask: async (request) => {
        if (!brain.chatAvailable) return undefined;
        brain.asked.push(request);
        return brain.askRefusal === undefined
          ? {
              conversationId: request.conversationId ?? "ask-new",
              response: brain.agentSays,
            }
          : { message: brain.askRefusal };
      },
      confirmAsk: async (request) => {
        if (!brain.chatAvailable) return undefined;
        brain.askConfirmed.push(request);
        return brain.askRefusal === undefined
          ? { response: brain.agentSays }
          : { message: brain.askRefusal };
      },
      publish: async (request) => {
        if (!brain.publishingAvailable) return undefined;
        brain.publishAsked.push(request);
        return brain.publishRefusal === undefined
          ? { published: true, url: `https://example.com/${request.id}` }
          : { message: brain.publishRefusal };
      },
      comments: async (request) => {
        if (!brain.commentsAvailable) return undefined;
        if (brain.commentRefusal !== undefined) {
          return { message: brain.commentRefusal };
        }
        brain.commentsListed.push(request);
        return { threads: brain.threads, proposals: [] };
      },
      commentAct: async (request) => {
        if (!brain.commentsAvailable) return undefined;
        if (brain.commentRefusal !== undefined) {
          return { message: brain.commentRefusal };
        }
        brain.commentActs.push(request);
        // A removed thread is gone: nothing of it is answered.
        return request.action.act === "remove"
          ? {}
          : { thread: brain.threads[0] };
      },
      resolveConflict: async (request) => {
        if (!brain.conflictsAvailable) return undefined;
        brain.settled.push(request);
        if (brain.settleRefusal !== undefined) {
          return { message: brain.settleRefusal };
        }
        resolved.add(request.conflictId);
        return { resolved: true };
      },
      // Every type the brain registers, each with a title.
      shapes: {
        types: (): string[] =>
          types ?? [...new Set(entities.map((one) => one.entityType))],
        frontmatterSchema: () => z.object({ title: z.string() }),
        isSingleton: (): boolean => false,
        bodyTemplate: (): string => "",
        fileExtension: (): ".md" => ".md",
      },
      reader: {
        ...fakeReader({
          entities,
          assets,
          nearest,
          searched,
          ...(types ? { types } : {}),
        }),
        getEntityTypeConfig: (type) =>
          type === "post" || type === "sealed"
            ? { publish: { publishStatuses: ["published"] } }
            : {},
      },
      writes: {
        maxFileBytes: 1024,
        maxAssetBytes: 4096,
        stageAsset: async (source) => {
          if (!(source instanceof Uint8Array)) {
            throw new Error("The drive stages whole byte arrays");
          }
          const digest = new Bun.CryptoHasher("sha256")
            .update(source)
            .digest("hex");
          const ref = `asset://sha256/${digest}` as const;
          staged.set(ref, source);
          return { ref, digest, sizeBytes: source.byteLength };
        },
        discardStagedAsset: async (asset) => {
          staged.delete(asset.ref);
          brain.discarded.push(asset.ref);
        },
        unkeptText: () => [],
        deserializeEntity: (markdown, entityType) => {
          const fields = frontmatter(markdown);
          if (fields["title"] === "UNPARSEABLE") {
            // What a YAML parser throws: no validation error class at all.
            throw new Error("unexpected end of the stream (3:1)");
          }
          if (entityType === "titled" && fields["title"] === undefined) {
            throw new EntityValidationError(
              entityType,
              new Error("title: is required"),
            );
          }
          if (fields["title"] === "INVALID") {
            throw new EntityValidationError(
              entityType,
              new Error("title: must not be INVALID"),
            );
          }
          const { visibility, ...metadata } = fields;
          return {
            content: markdown,
            metadata,
            ...(visibility === "public" ||
            visibility === "shared" ||
            visibility === "restricted"
              ? { visibility }
              : {}),
          };
        },
        permissions: {
          assertEntityActionAllowed: (entityType, action, context) => {
            // As their types' action policies refuse: a shared copy is the
            // brain's to take, refresh and drop, never a person's to edit.
            if (
              entityType === "locked" ||
              entityType === "conflict" ||
              entityType === "shared-copy"
            ) {
              throw new Error(`To ${action} \`locked\` is not allowed.`);
            }
            if (entityType === "sealed" && action === "update") {
              throw new Error("To update `sealed` is not allowed.");
            }
            if (
              action === "publish" &&
              context.userPermissionLevel !== "admin"
            ) {
              throw new Error("Publishing `post` requires admin permission.");
            }
          },
        },
        updateEntity: async (request) => {
          brain.beforeNextUpdate?.();
          brain.beforeNextUpdate = undefined;
          const index = entities.findIndex(
            (candidate) =>
              candidate.entityType === request.entity.entityType &&
              candidate.id === request.entity.id,
          );
          const stored = entities[index];
          if (!stored) throw new Error("Entity not found");
          const expected = request.options?.expectedContentHash;
          if (expected !== undefined && stored.contentHash !== expected) {
            return {
              entityId: stored.id,
              jobId: "",
              skipped: true,
              skipReason: "content-conflict" as const,
            };
          }
          // A write that changes nothing is skipped, with no conflict.
          if (
            stored.content === request.entity.content &&
            stored.visibility === request.entity.visibility
          ) {
            return { entityId: stored.id, jobId: "", skipped: true };
          }
          publish(request.stagedAsset);
          brain.updates.push({
            entity: request.entity,
            expectedContentHash: expected,
            contentForm: request.options?.contentForm,
            interfaceType: request.options?.eventContext?.interfaceType,
            actorUserId:
              request.options?.eventContext?.actor?.kind === "user"
                ? request.options.eventContext.actor.userId
                : undefined,
          });
          const content = request.entity.content.includes("title: NORMALIZE")
            ? request.entity.content.replace("NORMALIZE", "Normalized")
            : request.entity.content;
          entities[index] = {
            ...request.entity,
            content,
            contentHash: `hash-of-${content.length}-${brain.updates.length}`,
            updated: "2026-11-18T09:00:00.000Z",
          };
          return { entityId: stored.id, jobId: "job-1", skipped: false };
        },
        createEntity: async (request) => {
          const created = request.entity;
          const id = created.id ?? "generated";
          // Create-if-absent sees every row, whoever may read it.
          if (
            entities.some(
              (candidate) =>
                candidate.entityType === created.entityType &&
                candidate.id === id,
            )
          ) {
            const conflict = new Error("Entity write conflict");
            conflict.name = "EntityWriteConflictError";
            throw conflict;
          }
          if (request.options?.conditionalWrite?.expectedRevision !== null) {
            throw new Error("The drive creates only if absent");
          }
          const entity: BaseEntity = {
            id,
            entityType: created.entityType,
            content: created.content,
            metadata: created.metadata,
            visibility:
              created.visibility === "shared" ||
              created.visibility === "restricted"
                ? created.visibility
                : "public",
            created: "2026-11-18T09:00:00.000Z",
            updated: "2026-11-18T09:00:00.000Z",
            contentHash: `hash-created-${id}`,
          };
          publish(request.stagedAsset);
          brain.creates.push({
            entity,
            expectedContentHash: undefined,
            contentForm: request.options.contentForm,
            interfaceType: request.options.eventContext?.interfaceType,
            actorUserId:
              request.options.eventContext?.actor?.kind === "user"
                ? request.options.eventContext.actor.userId
                : undefined,
          });
          entities.push(entity);
          return { entityId: id, jobId: "job-1", skipped: false };
        },
        deleteEntity: async (request) => {
          brain.beforeNextUpdate?.();
          brain.beforeNextUpdate = undefined;
          const index = entities.findIndex(
            (candidate) =>
              candidate.entityType === request.entityType &&
              candidate.id === request.id,
          );
          const expected = request.options?.expectedContentHash;
          if (
            index < 0 ||
            (expected !== undefined &&
              entities[index]?.contentHash !== expected)
          ) {
            return false;
          }
          entities.splice(index, 1);
          brain.deletes.push({
            entityType: request.entityType,
            id: request.id,
          });
          return true;
        },
        renameEntity: async (request) => {
          brain.beforeNextUpdate?.();
          brain.beforeNextUpdate = undefined;
          const index = entities.findIndex(
            (candidate) =>
              candidate.entityType === request.entityType &&
              candidate.id === request.id,
          );
          const current = entities[index];
          if (!current) throw new Error("Entity not found");
          const expected = request.options?.expectedContentHash;
          if (expected !== undefined && current.contentHash !== expected) {
            return { renamed: false, skipReason: "content-conflict" as const };
          }
          if (
            entities.some(
              (candidate) =>
                candidate.entityType === request.entityType &&
                candidate.id === request.newId,
            )
          ) {
            throw Object.assign(new Error("Taken"), {
              name: "EntityWriteConflictError",
            });
          }
          entities[index] = { ...current, id: request.newId };
          brain.renames.push({
            entityType: request.entityType,
            id: request.id,
            newId: request.newId,
            expectedContentHash: expected,
            interfaceType: request.options?.eventContext?.interfaceType,
            actorUserId:
              request.options?.eventContext?.actor?.kind === "user"
                ? request.options.eventContext.actor.userId
                : undefined,
          });
          return { renamed: true };
        },
        recordAudit: async (event) => {
          brain.audit.push(event);
        },
      },
    },
  };
  return brain;
}
