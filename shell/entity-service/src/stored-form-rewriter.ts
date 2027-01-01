import { and, asc, eq, gt } from "drizzle-orm";
import { computeContentHash } from "@brains/utils/hash";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { EntityDB } from "./db";
import { normalizeEntityRow, type EntityData } from "./entity-data";
import type { EntityExportStore } from "./entity-export-store";
import { syncEntityFts } from "./entity-search-text";
import { applyVisibilityToMarkdown } from "./frontmatter";
import { framedDocument, type EntitySerializer } from "./entity-serializer";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import type { ProjectionStore } from "./projection-store";
import { entities } from "./schema/entities";
import type {
  EntityRegistry,
  RestatedEntity,
  StoredFormRewrite,
} from "./types";

/** Rows a quiet rewrite reads at once. */
const STORED_FORM_REWRITE_PAGE = 200;

export interface StoredFormRewriterDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  projectionStore: ProjectionStore;
  entityExportStore: EntityExportStore;
  embeddingIndex: EmbeddingIndexCoordinator;
  projectionNow: () => number;
  logger: Logger;
}

/**
 * Quiet rewrites of stored documents: a type's rows brought to the form it
 * writes now, and one entry restated with a new body. Neither sends an
 * entity event; both mark the row for export and keep its index in step.
 */
export class StoredFormRewriter {
  private readonly db: EntityDB;
  private readonly entityRegistry: EntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly projectionStore: ProjectionStore;
  private readonly entityExportStore: EntityExportStore;
  private readonly embeddingIndex: EmbeddingIndexCoordinator;
  private readonly projectionNow: () => number;
  private readonly logger: Logger;

  constructor(deps: StoredFormRewriterDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.projectionStore = deps.projectionStore;
    this.entityExportStore = deps.entityExportStore;
    this.embeddingIndex = deps.embeddingIndex;
    this.projectionNow = deps.projectionNow;
    this.logger = deps.logger;
  }

  /**
   * Bring one type's stored rows to the form it writes now, page by page:
   * a row whose stored document differs from the document a write of it
   * would store is rewritten quietly. Only its content and content hash
   * change; `updated` and metadata stay, no entity event is sent, so no
   * projection or derived job is queued, and the row is marked for export.
   * Its embedding is kept when only the framing changed, or it only gained
   * the line that it is public, else it is embedded again. A row that does not decode, or holds text the form it
   * is written in now has no place for, is logged and left as stored.
   */
  public async rewriteStoredForms(
    entityType: string,
    after?: string,
  ): Promise<StoredFormRewrite> {
    if (
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage !==
      undefined
    )
      return { rewritten: 0, restated: [] };
    const rows = await this.db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.entityType, entityType),
          after === undefined ? undefined : gt(entities.id, after),
        ),
      )
      .orderBy(asc(entities.id))
      .limit(STORED_FORM_REWRITE_PAGE);
    const page = await rows.reduce<Promise<StoredFormRewrite>>(
      async (total, row) => {
        const sum = await total;
        const outcome = await this.rewriteStoredForm(normalizeEntityRow(row));
        return outcome === "unchanged"
          ? sum
          : {
              rewritten: sum.rewritten + 1,
              restated: [...sum.restated, outcome],
            };
      },
      Promise.resolve<StoredFormRewrite>({ rewritten: 0, restated: [] }),
    );
    const tail = rows.at(-1);
    if (!tail || rows.length < STORED_FORM_REWRITE_PAGE) return page;
    const rest = await this.rewriteStoredForms(
      entityType,
      normalizeEntityRow(tail).id,
    );
    return {
      rewritten: page.rewritten + rest.rewritten,
      restated: [...page.restated, ...rest.restated],
    };
  }

  /** One row's quiet rewrite. */
  private async rewriteStoredForm(
    row: EntityData,
  ): Promise<RestatedEntity | "unchanged"> {
    let canonical: string;
    try {
      canonical = this.entitySerializer.serializeEntity(
        this.entitySerializer.reconstructEntity(row, true),
      );
    } catch (error) {
      this.logger.warn("Stored entity left in its stored form", {
        entityType: row.entityType,
        id: row.id,
        error: getErrorMessage(error),
      });
      return "unchanged";
    }
    if (canonical === row.content) return "unchanged";
    const unkept = this.entitySerializer.unkeptText(
      row.content,
      canonical,
      row.entityType,
    );
    if (unkept.length > 0) {
      this.logger.warn("Stored entity left in its stored form", {
        entityType: row.entityType,
        id: row.id,
        error: unkept.join(" "),
      });
      return "unchanged";
    }
    // Who reads an entry is no part of what it means: a row that only gains
    // the line that it is public keeps its embedding too.
    const framed = framedDocument(row.content);
    const sameMeaning =
      framed === canonical ||
      framed === applyVisibilityToMarkdown(canonical, "public");
    return this.storeRestatement(row, canonical, sameMeaning);
  }

  /**
   * Restate one entity with a new body, quietly, as the rewrite on start
   * writes: for a body its codec passes through and something outside it
   * lays out (a site section's template). Nothing when the stored document
   * would not change, or the row changed since it was read.
   */
  public async restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    const [stored] = await this.db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.id, request.id),
          eq(entities.entityType, request.entityType),
        ),
      )
      .limit(1);
    if (!stored) return null;
    const row = normalizeEntityRow(stored);
    const canonical = this.entitySerializer.serializeEntity({
      ...this.entitySerializer.reconstructEntity(row, true),
      content: this.entitySerializer.asDocument(
        { entityType: request.entityType, content: request.body },
        "body",
      ).content,
    });
    if (canonical === row.content) return null;
    const restated = await this.storeRestatement(row, canonical, false);
    return restated === "unchanged" ? null : restated;
  }

  /** A restated document stored quietly: content and hash only, exported. */
  private async storeRestatement(
    row: EntityData,
    canonical: string,
    sameMeaning: boolean,
  ): Promise<RestatedEntity | "unchanged"> {
    const contentHash = computeContentHash(canonical);
    // A write since the row was read wins: the rewrite only replaces the
    // document it read.
    const committed = await this.projectionStore.runTransaction(
      async (transaction) => {
        const result = await transaction
          .update(entities)
          .set({ content: canonical, contentHash })
          .where(
            and(
              eq(entities.id, row.id),
              eq(entities.entityType, row.entityType),
              eq(entities.contentHash, row.contentHash),
            ),
          );
        if (Number(result.rowsAffected) === 0) return false;
        await syncEntityFts(transaction, this.entityRegistry, {
          entityId: row.id,
          entityType: row.entityType,
          content: canonical,
          contentHash,
          metadata: row.metadata,
        });
        await this.entityExportStore.record(transaction, {
          entityType: row.entityType,
          entityId: row.id,
          operation: "upsert",
          markedAt: this.projectionNow(),
        });
        return true;
      },
    );
    if (!committed) return "unchanged";
    if (sameMeaning) {
      await this.embeddingIndex.retag(
        row.entityType,
        row.id,
        row.contentHash,
        contentHash,
      );
    } else {
      await this.embeddingIndex.enqueue({
        entityId: row.id,
        entityType: row.entityType,
        contentHash,
        operation: "update",
        // A restatement: the fresh embedding is not new meaning.
        restated: true,
      });
    }
    return {
      entityType: row.entityType,
      entityId: row.id,
      previousHash: row.contentHash,
      contentHash,
    };
  }
}
