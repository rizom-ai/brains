import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { EntityDB } from "./db";
import type { GroupingProjectionTarget } from "./grouping-projection-state";
import { reprojectGroupings } from "./grouping-reprojection";
import { GroupingReprojection } from "./grouping-reprojection-coordinator";
import type { EntityRegistry as IEntityRegistry } from "./types";

export interface EntityServiceGroupingsDeps {
  db: EntityDB;
  entityRegistry: IEntityRegistry;
  initialize: () => Promise<void>;
  logger: Logger;
}

/**
 * Keeps the entity service's grouping reads current: registered groupings
 * are reprojected after their source type changes and before a grouping
 * read, and reads report unready until a pass completes. Closing the service
 * stops it.
 */
export class EntityServiceGroupings {
  private readonly groupingReprojection: GroupingReprojection;
  private readonly groupingAbort = new AbortController();
  private readonly db: EntityDB;
  private readonly entityRegistry: IEntityRegistry;
  private readonly initialize: () => Promise<void>;
  private readonly logger: Logger;

  constructor(deps: EntityServiceGroupingsDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.initialize = deps.initialize;
    this.logger = deps.logger;
    this.groupingReprojection = new GroupingReprojection({
      pending: (): GroupingProjectionTarget[] =>
        this.entityRegistry.getPendingGroupingProjections(),
      complete: (targets): void =>
        this.entityRegistry.completeGroupingProjections(targets),
      refresh: async (): Promise<void> => {
        this.groupingAbort.signal.throwIfAborted();
        await this.initialize();
        await this.entityRegistry.ensureGroupingsCurrent();
      },
      project: (targets): Promise<void> =>
        reprojectGroupings(
          this.db,
          this.entityRegistry,
          targets,
          this.groupingAbort.signal,
        ),
    });
  }

  /** Stop every pass; grouping reads stay unready from now on. */
  public close(): void {
    this.groupingAbort.abort(new Error("Entity service is closed"));
  }

  public areGroupingsReady(): boolean {
    return (
      !this.groupingAbort.signal.aborted && this.groupingReprojection.isReady()
    );
  }

  public reprojectRegisteredGroupings(): Promise<void> {
    return this.groupingReprojection.run(true);
  }

  public async ensureGroupingsReady(): Promise<boolean> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    if (
      !this.areGroupingsReady() &&
      this.entityRegistry.getGroupingSourceType()
    ) {
      // A read may start/retry a local pass, but must not return partial counts.
      void this.groupingReprojection
        .run()
        .catch((error: unknown) => this.reportGroupingScanFailure(error));
    }
    return this.areGroupingsReady();
  }

  /** Bring groupings current, and reproject them, before a grouping read. */
  public async beforeGroupingRead(): Promise<void> {
    await this.entityRegistry.ensureGroupingsCurrent();
    if (this.entityRegistry.getGroupingSourceType())
      await this.groupingReprojection.run();
  }

  public async afterGroupingSourceMutation(
    entityType: string,
    locallyPrepared = true,
  ): Promise<void> {
    if (entityType !== this.entityRegistry.getGroupingSourceType()) return;
    try {
      await this.entityRegistry.ensureGroupingsCurrent(undefined, {
        afterWrite: locallyPrepared,
      });
      await this.groupingReprojection.run();
    } catch (error) {
      // Persistence already succeeded. Do not report the document as unsaved.
      this.groupingReprojection.invalidate();
      this.reportGroupingScanFailure(error);
    }
  }

  private reportGroupingScanFailure(error: unknown): void {
    if (!this.groupingAbort.signal.aborted)
      this.logger.error(
        "Grouping scan failed; grouping reads remain unready until retry",
        { error: getErrorMessage(error) },
      );
  }
}
