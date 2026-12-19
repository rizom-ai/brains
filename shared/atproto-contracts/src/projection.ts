import type {
  BaseEntity,
  EntityRecordReader,
  EntityRecordUpdater,
} from "@brains/contracts";
import type { AtprotoLexicon } from "./lexicon";
import type { AtprotoBlobRef, AtprotoBrainPostRecord } from "./records";

/**
 * Subset of the AT Protocol plugin config that entity projections may read when
 * building records. Projections do not authenticate or write, so PDS auth and
 * transport fields (identifier, endpoint, credentials, repo DID) are
 * intentionally excluded — they stay on the plugin's own config.
 */
export interface AtprotoPublishConfig {
  brainDid?: string | undefined;
  anchorDid?: string | undefined;
}

export interface AtprotoPdsClientLike {
  createSession(): Promise<{
    did: string;
    handle: string;
    accessJwt: string;
    refreshJwt: string;
  }>;
  createRecord(input: {
    repo: string;
    collection: string;
    record: Record<string, unknown>;
    rkey?: string;
    validate?: boolean;
  }): Promise<{ uri: string; cid: string }>;
  putRecord?(input: {
    repo: string;
    collection: string;
    record: Record<string, unknown>;
    rkey: string;
    validate?: boolean;
  }): Promise<{ uri: string; cid: string }>;
  getRecord?(input: {
    repo: string;
    collection: string;
    rkey: string;
  }): Promise<{ uri: string; cid: string; value: Record<string, unknown> }>;
  deleteRecord?(input: {
    repo: string;
    collection: string;
    rkey: string;
  }): Promise<void>;
  /** One page of a collection; `cursor` is present while more follow. */
  listRecords?(input: {
    repo: string;
    collection: string;
    limit?: number;
    cursor?: string;
  }): Promise<{
    records: { uri: string; cid: string; value: Record<string, unknown> }[];
    cursor?: string;
  }>;
  uploadBlob?(input: {
    data: Uint8Array;
    mimeType: string;
  }): Promise<{ blob: AtprotoBlobRef }>;
}

/**
 * Structural view of the plugin context that AT Protocol projections receive.
 * Projections only read and update entities, so the contract exposes exactly
 * that capability instead of depending on the plugin framework's full
 * ServicePluginContext (which satisfies this interface structurally).
 */
export interface AtprotoProjectionContext {
  entityService: EntityRecordReader & EntityRecordUpdater;
}

export interface AtprotoProjectionBuildInput {
  entity: BaseEntity;
  context: AtprotoProjectionContext;
  config: AtprotoPublishConfig;
  client?: AtprotoPdsClientLike;
  topics?: string[];
  dryRun?: boolean;
  /**
   * The entity's page on this brain's site, when the site gives it one, so
   * the record can name where it lives (`canonicalUrl`) and another brain
   * that keeps the record can send a reader there.
   */
  pageUrl?: string;
}

export type AtprotoProjectedPostRecord = AtprotoBrainPostRecord;

export interface AtprotoProjectionPublishedInput<
  TRecord extends Record<string, unknown>,
> {
  entity: BaseEntity;
  context: AtprotoProjectionContext;
  record: TRecord;
  uri: string;
  cid: string;
}

export interface AtprotoProjection<
  TRecord extends Record<string, unknown> = Record<string, unknown>,
> {
  entityType: string;
  collection: string;
  lexicon: AtprotoLexicon;
  validate?: boolean;
  /**
   * Whether a public entity is ready to be projected to the PDS (e.g. a post
   * must be published, not a draft). Unpublishable entities are not upserted,
   * and any previously projected record is deleted. Omitted means every public
   * entity is publishable.
   */
  isPublishable?(entity: BaseEntity): boolean;
  buildRecord(input: AtprotoProjectionBuildInput): Promise<TRecord>;
  onPublished?(input: AtprotoProjectionPublishedInput<TRecord>): Promise<void>;
}
