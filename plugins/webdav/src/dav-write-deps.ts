import type {
  AppendAuthAuditEventInput,
  RecordConflictRequest,
} from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type {
  ServiceEntityReads,
  ServiceEntityWrites,
  ServicePermissions,
} from "@brains/sdk/internal/service-runtime";
import type { MountBase } from "./dav-mounts";
import type { DavReader, DavTree } from "./dav-tree";

/** What the drive needs to change an entity. */
export interface DavWrites {
  /** The largest markdown file a client may send. */
  maxFileBytes: number;
  /** The largest image a client may send. */
  maxAssetBytes: number;
  stageAsset: ServiceEntityWrites["stageAsset"];
  discardStagedAsset: ServiceEntityWrites["discardStagedAsset"];
  deserializeEntity: ServiceEntityReads["deserializeEntity"];
  unkeptText: ServiceEntityReads["unkeptText"];
  createEntity: ServiceEntityWrites["createEntity"];
  updateEntity: ServiceEntityWrites["updateEntity"];
  deleteEntity: ServiceEntityWrites["deleteEntity"];
  renameEntity: ServiceEntityWrites["renameEntity"];
  permissions: ServicePermissions;
  recordAudit(event: AppendAuthAuditEventInput): Promise<void>;
}

/** What the mount making a request last held of the file it names. */
export interface MountView {
  base(): Promise<MountBase | undefined>;
  held(hash: string): Promise<void>;
  awaitsContent(): Promise<void>;
  conflictKept(
    base: MountBase | undefined,
    kept: { edit: string; conflictId?: string | undefined },
  ): Promise<void>;
  forget(): Promise<void>;
}

export interface WriteDeps {
  tree: DavTree;
  reader: DavReader;
  writes: DavWrites;
  mount: MountView;
  /**
   * Keep a losing save as a conflict: the id of the conflict that keeps it,
   * or undefined when nothing holds one now.
   */
  recordConflict(request: RecordConflictRequest): Promise<string | undefined>;
  /** Whether a record is, at this moment, kept for a group this person is in. */
  keptForGroup(
    address: Pick<BaseEntity, "entityType" | "id">,
  ): Promise<boolean>;
  /** The names of the groups this person is a member of, asked once a request. */
  memberGroupNames(): Promise<string[]>;
  /** Whether a folder is there for this person: real, or one they made. */
  folderExists(segments: string[]): Promise<boolean>;
}
