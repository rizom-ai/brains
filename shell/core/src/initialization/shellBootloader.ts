import { broadcastChannel, collectContract } from "@brains/messaging-service";
import { prepareAnchorChat } from "@brains/ai-service";
import {
  projectionWaveReadyContract,
  storedContentRestateContract,
} from "@brains/contracts";
import { deferred } from "@brains/utils/deferred";
import {
  initialSyncCompletedChannel,
  initialSyncOutcomeSchema,
  materializePrompts,
  nameGrantedGroups,
  SYSTEM_CHANNELS,
  startupContentSettledChannel,
  entitiesRestatedChannel,
  type ProjectionExecutionContext,
  type ProjectionInputContext,
} from "@brains/plugins";
import type { StoredRecordRepair } from "@brains/entity-service";
import type { ShellConfig } from "../config";
import type { ShellInitializer } from "./shellInitializer";
import type { ShellServices } from "../types/shell-types";
import type { ShellLifecycle } from "./shell-lifecycle";
import {
  startupContentMachine,
  type StartupContentState,
  type StartupContentStep,
} from "./startup-content-machine";
import { Effect, runConcurrentPhase } from "@brains/utils/effect";
import { createId } from "@brains/utils/id";
import { z } from "@brains/utils/zod";
import {
  activateProjectionRuntime,
  type ProjectionRuntimeControls,
} from "../projection-runtime";
import {
  runtimeRoleProfile,
  type RuntimeProcessRole,
  type RuntimeRoleProfile,
} from "../runtime-process-role";
import { HTTP_HOST_DAEMON } from "../http-host";
import { clearRetiredRuntimeState } from "../retired-runtime-state";

const INDEX_READINESS_POLL_INTERVAL_MS = 250;

const projectionBatchJobDataSchema = z.object({
  projectionBatch: z.object({
    operationId: z.string().min(1),
    childKey: z.string().min(1),
  }),
});

/**
 * Boot mode variants. Mutually exclusive — encoded as a single field so callers
 * can't accidentally combine them.
 *
 * - `register-only`: load plugins and register capabilities, then return.
 *   No ready hooks, no daemons, no jobs. Used by `brain operate` for command
 *   discovery.
 * - `startup-check`: run registration and ready hooks, then return without
 *   starting daemons or job workers. Used by external-package smoke tests to
 *   verify plugin loading without side effects (and without requiring an AI
 *   API key).
 */
export type BootMode = "register-only" | "startup-check";

export interface ShellBootloaderOptions {
  mode?: BootMode;
}

export interface ShellBootloaderHooks {
  registerCoreDataSources(): void;
  finalizeHttpRoutes(): void;
  registerSystemCapabilities(): void;
  createProjectionInputContext(): ProjectionInputContext;
  createProjectionExecutionContext(): ProjectionExecutionContext;
  projectionRuntime?: ProjectionRuntimeControls | undefined;
}

/**
 * Coordinates shell startup phases.
 *
 * Shell remains the runtime facade; this class owns boot ordering so plugin
 * lifecycle semantics are explicit and testable.
 */
export class ShellBootloader {
  private readonly config: ShellConfig;
  private readonly services: ShellServices;
  private readonly lifecycle: ShellLifecycle;
  private readonly initializer: ShellInitializer;
  private readonly role: RuntimeRoleProfile;
  private readonly hooks: ShellBootloaderHooks;
  constructor(
    config: ShellConfig,
    services: ShellServices,
    lifecycle: ShellLifecycle,
    initializer: ShellInitializer,
    processRole: RuntimeProcessRole | undefined,
    hooks: ShellBootloaderHooks,
  ) {
    this.config = config;
    this.services = services;
    this.lifecycle = lifecycle;
    this.initializer = initializer;
    this.role = runtimeRoleProfile(processRole);
    this.hooks = hooks;
  }

  public async boot(options?: ShellBootloaderOptions): Promise<void> {
    this.services.logger.debug("Starting Shell boot");

    const shellInitializer = this.initializer;

    // Settle database readiness (WAL mode, migrations, indexes, ATTACH)
    // before plugins load or runtime services can use the connections.
    await runConcurrentPhase([
      (): Promise<void> => this.services.entityService.initialize(),
      (): Promise<void> =>
        this.services.jobQueueService.initialize?.() ?? Promise.resolve(),
      (): Promise<void> => this.services.runtimeStateService.initialize(),
      (): Promise<void> =>
        this.services.conversationService.initialize?.() ?? Promise.resolve(),
    ]);

    const registrationContext = {
      ...(this.config.entityDisplay !== undefined && {
        entityDisplay: this.config.entityDisplay,
      }),
      ...(!this.role.serves && { executionOnly: true }),
    };
    await shellInitializer.initializeAll(
      this.services.templateRegistry,
      this.services.entityRegistry,
      this.services.pluginManager,
      {
        ...(options?.mode === "register-only" && { registerOnly: true }),
        ...(Object.keys(registrationContext).length > 0 && {
          registrationContext,
        }),
      },
    );

    // Freeze composition before imported content can be parsed or validated.
    this.services.profileKindRegistry.finalize();
    this.services.channelRegistry.finalize();
    this.services.inboxRegistry.finalize();
    this.services.inboxFollowUpRegistry.finalize();
    await this.services.pluginManager.finalizePluginRegistrations();
    this.hooks.finalizeHttpRoutes();
    // Every read asks which entries a file belongs to, so it is settled before
    // one is served or a job runs; the worker starts after this process.
    if (this.role.serves && options?.mode !== "register-only")
      await this.services.entityService.indexAttachments();
    await this.services.projectionRuntimeSupervisor.initialize(
      this.services.pluginManager.getProjectionGraphSnapshot(),
    );

    // Register job handlers for content operations before any ready signals.
    shellInitializer.registerJobHandlers(
      this.services.jobQueueService,
      this.services.contentService,
      this.services.entityService,
    );

    if (options?.mode === undefined) {
      this.services.projectionRuntime = await activateProjectionRuntime({
        store: this.services.entityService.getProjectionStore(),
        queue: this.services.jobQueueService,
        setWakeup: (wakeup) =>
          this.services.entityService.setProjectionWakeup(wakeup),
        graph: this.services.pluginManager.getProjectionGraphSnapshot(),
        rules: this.services.pluginManager.getProjectionRulesSnapshot(),
        inputContext: this.hooks.createProjectionInputContext(),
        executionContext: this.hooks.createProjectionExecutionContext(),
        reconcileTargets: (targets) =>
          this.services.entityService.reconcileProjectionTargets(targets),
        beforeWaveCompletion: async (summary): Promise<void> => {
          const acks = await collectContract(
            this.services.messageBus,
            projectionWaveReadyContract,
            summary,
            "shell",
          );
          if (acks.status === "unavailable") return;
          if (acks.failures.length > 0 || acks.answers.length === 0) {
            throw new Error(
              `Projection wave ${summary.waveId} completion was not acknowledged`,
            );
          }
        },
        logger: this.services.logger,
        createWaveId: createId,
        now: this.hooks.projectionRuntime?.now ?? Date.now,
        ...(this.hooks.projectionRuntime?.scheduleWakeup && {
          scheduleWakeup: this.hooks.projectionRuntime.scheduleWakeup,
        }),
        ...(this.hooks.projectionRuntime?.onDiagnostic && {
          onDiagnostic: this.hooks.projectionRuntime.onDiagnostic,
        }),
        ...(this.hooks.projectionRuntime?.scheduleSweep && {
          scheduleSweep: this.hooks.projectionRuntime.scheduleSweep,
        }),
        ...(this.hooks.projectionRuntime?.sweepIntervalMs !== undefined && {
          sweepIntervalMs: this.hooks.projectionRuntime.sweepIntervalMs,
        }),
        reconcileBatches: () =>
          this.services.entityService.recoverProjectionBatches(
            async (rootJobId, operationId) => {
              const jobs =
                await this.services.jobQueueService.getJobsByRootJobId(
                  rootJobId,
                );
              return jobs.flatMap((job) => {
                const parsed = projectionBatchJobDataSchema.safeParse(
                  JSON.parse(job.data),
                );
                if (
                  !parsed.success ||
                  parsed.data.projectionBatch.operationId !== operationId
                ) {
                  return [];
                }
                return [
                  {
                    jobId: job.id,
                    childKey: parsed.data.projectionBatch.childKey,
                    status: job.status,
                    terminalAt: job.completedAt,
                  },
                ];
              });
            },
          ),
        activationMode: this.role.projectionActivation,
      });
    }

    this.services.jobQueueService.finalizeHandlerRegistrations();

    this.hooks.registerCoreDataSources();
    if (this.role.serves) {
      this.hooks.registerSystemCapabilities();
    }

    if (options?.mode === "register-only") {
      this.services.logger.debug("Shell boot complete (register-only mode)");
      return;
    }

    // What a removed feature kept in runtime state is deleted once it boots.
    await clearRetiredRuntimeState(
      this.services.runtimeStateService,
      this.services.logger,
    );

    // Both roles serve the identity stored by earlier runs from here on, and
    // follow what imports bring. Only a settled startup may create defaults:
    // a pending or failed initial sync must not leave the stored identity
    // unread behind them.
    await this.loadIdentityServices();

    if (!this.role.serves) {
      this.services.jobProgressMonitor.start();
      await this.services.jobQueueWorker.start();
      this.services.logger.debug("Shell boot complete (worker process)");
      return;
    }

    // Settles once a pending initial import is in place; until then the
    // knowledge base stays gated, since an empty index reads as ready.
    let pendingStartupContent: Promise<void> | undefined;
    let content: StartupContentState = "awaiting-import";
    /** A release while the content settles outlasts its end. */
    const stepContent = (step: StartupContentStep): boolean => {
      const next = startupContentMachine.next(content, step);
      if (next === undefined) return false;
      content = next;
      return true;
    };
    if (options?.mode !== "startup-check") {
      // Before anything writes a record: a group's records shared before they
      // named it would lose their grants with the first write.
      await this.nameGrantedGroupsOnce();
      await this.startHttpHost();

      // Stored rows are brought up to their types before pluginsRegistered:
      // the initial sync it queues plans its import against them.
      // Existing membership becomes queryable before grouping reads are admitted.
      await this.services.entityService.reprojectRegisteredGroupings();
      // Stored entities lose frontmatter fields their type has retired.
      // Skipped rows are logged by type and id; they read past the fields as before.
      this.logRepair(
        await this.services.entityService.rewriteRetiredFields(),
        "Rewrote entities carrying retired fields",
        "Entities keep retired fields their types would not rewrite",
      );
      // Records stored before their type was pinned to one visibility move to
      // it, so saves of them and the initial import are not refused. Skipped
      // rows are logged by type and id; saves of them stay refused until moved.
      this.logRepair(
        await this.services.entityService.applyFixedVisibility(),
        "Moved stored entities to their types' fixed visibility",
        "Entities keep a visibility their types refuse",
      );
      // A language version, or what quotes an entry, is never read by more
      // people than the entry. Rows an earlier release or a stopped write left
      // wider are narrowed; those written since are held when they are written.
      this.logRepair(
        await this.services.entityService.holdFollowersToEntries(),
        "Narrowed entities to the entries they follow",
        "Entities can be read by more people than the entries they follow",
      );
      // A type converted from an entity plugin class to a declaration reads
      // its frontmatter as metadata; rows the class wrote get it before the
      // import reads them and seeds look for them.
      const declared =
        await this.services.entityService.reconcileDeclaredMetadata();
      if (declared.reconciled > 0) {
        this.services.logger.info("Re-derived declared entity metadata", {
          reconciled: declared.reconciled,
        });
      }

      // A plugin declared as importing startup content (`withStartupImport`)
      // queues the import when plugins have registered and sends
      // initialSyncCompleted once it settles. Ready-state defaults wait for
      // it: they must never be created before a content repo's own identity,
      // prompts and texts are imported. Subscribed first, so a completion
      // sent while plugins-registered is handled is not missed.
      const initialSync = deferred<boolean>();
      const unsubscribe = this.services.messageBus.subscribe(
        SYSTEM_CHANNELS.initialSyncCompleted,
        async (message) => {
          initialSync.resolve(
            initialSyncOutcomeSchema.safeParse(message.payload).data
              ?.success === true,
          );
          return { success: true };
        },
      );
      this.services.closeStartupContent = async (): Promise<void> => {
        stepContent("release");
        // Release a pending wait without starting settlement. If the event
        // already won, its work must finish before plugin and database teardown.
        initialSync.resolve(false);
        try {
          unsubscribe();
        } finally {
          await pendingStartupContent;
        }
      };
      await this.emitPluginsRegistered();
      const importers = this.startupImporters();

      // An importer that did not start sends no completion: its import
      // counts as failed, as a failed sync does.
      const notStarted = importers.find(({ error }) => error !== undefined);
      if (notStarted?.error) {
        await broadcastChannel(
          this.services.messageBus,
          initialSyncCompletedChannel,
          {
            success: false,
            error: `${notStarted.id} did not start: ${notStarted.error.message}`,
          },
          "shell",
        );
      }

      if (importers.length > 0) {
        pendingStartupContent = initialSync.promise
          .then(async (succeeded) => {
            // After a failed import, content it never imported may still be
            // on disk; a default would be exported over it. The next start
            // imports again.
            if (!stepContent(succeeded ? "import" : "fail")) return;
            if (succeeded) {
              await this.settleStartupContent();
              stepContent("settle");
              return;
            }
            this.services.logger.warn(
              "Startup content was not imported; ready-state defaults are not created",
            );
          })
          .catch((error: unknown) => {
            stepContent("fail");
            this.services.logger.error(
              "Failed to settle startup content",
              error,
            );
          });
      } else {
        await this.settleStartupContent();
      }
    } else {
      await this.prepareReadyState();
    }

    await this.services.pluginManager.readyPlugins();

    if (options?.mode === "startup-check") {
      this.services.logger.debug("Shell boot complete (startup-check mode)");
      return;
    }

    await this.startRuntimeServices();
    if (pendingStartupContent) {
      pendingStartupContent = pendingStartupContent
        .then(async () => {
          if (content === "released") return;
          await this.startIndexReadinessMonitor();
          // A failed import must not prepare a stale identity.
          if (content === "settled") await this.startChatPreparation();
        })
        .catch((error: unknown) => {
          this.services.logger.warn("Background tasks did not start", error);
        });
    } else {
      await this.startIndexReadinessMonitor();
      await this.startChatPreparation();
    }

    this.services.logger.debug("Shell boot complete");
  }

  /** The HTTP host serves before initial sync, so a brain answers while it imports. */
  /** One line for what a startup repair changed, one for what it left. */
  private logRepair(
    repair: StoredRecordRepair,
    changedMessage: string,
    skippedMessage: string,
  ): void {
    if (repair.changed > 0)
      this.services.logger.info(changedMessage, { changed: repair.changed });
    if (repair.skipped > 0)
      this.services.logger.warn(skippedMessage, { skipped: repair.skipped });
  }

  /** Records shared with a group before they named it are written once. */
  private async nameGrantedGroupsOnce(): Promise<void> {
    const { authRegistry, entityService, logger, runtimeStateService } =
      this.services;
    const done = runtimeStateService.scoped({
      namespace: "shell.record-groups",
      schema: z.literal(true),
    });
    if (!authRegistry.get() || (await done.has("named"))) return;
    await nameGrantedGroups({ entityService, auth: authRegistry, logger });
    await done.set("named", true);
  }

  private async startHttpHost(): Promise<void> {
    if (!this.services.daemonRegistry.has(HTTP_HOST_DAEMON)) return;

    await this.services.daemonRegistry.start(HTTP_HOST_DAEMON);
    this.services.logger.debug("Started the HTTP host before initial sync");
  }

  /**
   * The plugins declared as importing startup content, each with the error
   * it failed with when it did not start.
   */
  private startupImporters(): Array<{ id: string; error?: Error }> {
    const { pluginManager } = this.services;
    const failed = new Map(
      pluginManager.getFailedPlugins().map(({ id, error }) => [id, error]),
    );
    return pluginManager
      .getAllPluginIds()
      .filter(
        (id) => pluginManager.getPlugin(id)?.importsStartupContent?.() === true,
      )
      .map((id) => {
        const error = failed.get(id);
        return error ? { id, error } : { id };
      });
  }

  /** Emit pluginsRegistered: an importer queues the startup import on it. */
  private async emitPluginsRegistered(): Promise<void> {
    await this.services.messageBus.collect({
      type: SYSTEM_CHANNELS.pluginsRegistered,
      payload: {
        timestamp: new Date().toISOString(),
        pluginCount: this.services.pluginManager.getAllPluginIds().length,
      },
      sender: "shell",
    });
    this.services.logger.debug("Emitted plugins registered event");
  }

  /** Create ready-state defaults, then announce that startup content settled. */
  private async settleStartupContent(): Promise<void> {
    // The rewrite is upkeep of content that is already in place: when it
    // fails, defaults are still created and the signal still goes out, since
    // plugins start their own work on it. The next start rewrites again.
    try {
      await this.restateStoredContent();
    } catch (error) {
      this.services.logger.error(
        "Startup content settles without its stored-form rewrite",
        error,
      );
    }
    await this.prepareReadyState();
    await broadcastChannel(
      this.services.messageBus,
      startupContentSettledChannel,
      { timestamp: new Date().toISOString() },
      "shell",
    );
    this.services.logger.debug("Emitted startup content settled event");
  }

  /** Bring stored rows to their stored form, and announce the restated ones. */
  private async restateStoredContent(): Promise<void> {
    // Stored rows take the form their types write now, quietly: after the
    // initial import, so a file edited while the brain was down lands first.
    const forms = await this.services.entityService.rewriteStoredForms();
    if (forms.rewritten > 0) {
      this.services.logger.info(
        "Brought stored entities to their stored form",
        { rewritten: forms.rewritten },
      );
    }
    // A body its type's codec passes through is laid out by a plugin (a
    // site section's template); each restates its own.
    const byPlugins = await collectContract(
      this.services.messageBus,
      storedContentRestateContract,
      {},
      "shell",
    );
    const restated = [
      ...forms.restated,
      ...(byPlugins.status === "unavailable"
        ? []
        : byPlugins.answers.flatMap((answer) => answer.restated)),
    ];
    if (byPlugins.status !== "unavailable" && byPlugins.failures.length > 0) {
      this.services.logger.warn(
        "A plugin could not restate its stored content",
        {
          failures: byPlugins.failures.length,
        },
      );
    }
    // Work keyed by a restated row's content hash moves to its new hash
    // before anything acts on startup content.
    if (restated.length > 0) {
      await broadcastChannel(
        this.services.messageBus,
        entitiesRestatedChannel,
        { entities: restated },
        "shell",
      );
    }
  }

  private async loadIdentityServices(): Promise<void> {
    await runConcurrentPhase([
      (): Promise<void> => this.services.identityService.refreshCache(),
      (): Promise<void> => this.services.profileService.refreshCache(),
      (): Promise<void> =>
        this.services.canonicalIdentityService.refreshCache(),
    ]);
    this.services.logger.debug("Identity services loaded");
  }

  private async initializeIdentityServices(): Promise<void> {
    await runConcurrentPhase([
      (): Promise<void> => this.services.identityService.initialize(),
      (): Promise<void> => this.services.profileService.initialize(),
      (): Promise<void> =>
        this.services.canonicalIdentityService.refreshCache(),
    ]);
    this.services.logger.debug("Identity services initialized");
  }

  private async prepareReadyState(): Promise<void> {
    await this.initializeIdentityServices();

    const { logger } = this.services;
    const prompts = await materializePrompts(
      this.services.templateRegistry,
      this.services.entityService,
    );
    if (prompts.created.length > 0) {
      logger.debug(`Materialized ${prompts.created.length} prompt entities`);
    }
    if (prompts.refreshed.length > 0) {
      logger.info("Refreshed untouched prompts to their current defaults", {
        targets: prompts.refreshed,
      });
    }
    if (prompts.retitled.length > 0) {
      logger.info("Corrected generated prompt titles", {
        targets: prompts.retitled,
      });
    }
    if (prompts.staleOverrides.length > 0) {
      logger.info("Edited prompts are based on an older default", {
        targets: prompts.staleOverrides,
      });
    }
    if (prompts.unverifiedOverrides.length > 0) {
      logger.info(
        "Prompts without provenance differ from their default and are kept; delete one to restore its default",
        { targets: prompts.unverifiedOverrides },
      );
    }
    for (const { target, error } of prompts.failed) {
      logger.warn(`Could not sync prompt ${target}: ${error}`);
    }
  }

  private async startRuntimeServices(): Promise<void> {
    for (const name of [
      "shell:recurring-checks",
      "shell:guest-retention",
      "shell:generation-retention",
    ]) {
      if (this.services.daemonRegistry.has(name)) {
        await this.services.daemonRegistry.start(name);
      }
    }
    await this.services.pluginManager.startPluginDaemons();
    if (this.role.executes) {
      await this.services.jobQueueWorker.start();
    }
    this.services.jobProgressMonitor.start();
    await this.services.batchJobManager.start();
  }

  /** Only serving boots reach this point. The scoped request never gates readiness. */
  private async startChatPreparation(): Promise<void> {
    if (!this.config.ai.prepareAnchorChat) return;
    await this.lifecycle.fork(
      Effect.tryPromise({
        try: (signal) =>
          prepareAnchorChat(this.config.ai, this.services, signal),
        catch: () => "Local chat preparation failed",
      }).pipe(
        Effect.catch((message) =>
          Effect.sync(() => this.services.logger.debug(message)),
        ),
      ),
    );
  }

  private async startIndexReadinessMonitor(): Promise<void> {
    await this.lifecycle.fork(this.runIndexReadinessMonitor());
  }

  /**
   * Queue readings of unread files and embeddings for entities that lack
   * them, then wait for the index to
   * be ready. Runs in the background once the runtime is serving: a brain
   * with thousands of entities to embed queues for longer than the web
   * process may take to come up.
   */
  private runIndexReadinessMonitor(): Effect.Effect<void> {
    const { entityService, logger } = this.services;

    // Files an entry is found by and that were never read, such as
    // documents stored before reading existed, are asked for once.
    const readings = Effect.tryPromise({
      try: () => entityService.backfillMissingReads(),
      catch: (error) => error,
    }).pipe(
      Effect.tap((result) =>
        Effect.sync(() => {
          logger.debug("Queued missing file readings", result);
        }),
      ),
      Effect.catch((error) =>
        Effect.sync(() => {
          logger.warn("File reading backfill failed", error);
        }),
      ),
    );

    const backfill = Effect.tryPromise({
      try: () => entityService.backfillMissingEmbeddings(),
      catch: (error) => error,
    }).pipe(
      Effect.tap((result) =>
        Effect.sync(() => {
          logger.debug("Queued missing embedding backfill jobs", result);
        }),
      ),
      Effect.catch((error) =>
        Effect.sync(() => {
          logger.warn("Embedding backfill failed", error);
        }),
      ),
    );

    return readings.pipe(
      Effect.andThen(backfill),
      Effect.andThen(
        Effect.tryPromise({
          try: (signal) =>
            entityService.awaitIndexReady({
              intervalMs: INDEX_READINESS_POLL_INTERVAL_MS,
              signal,
            }),
          catch: (error) => error,
        }).pipe(
          Effect.tap((status) =>
            Effect.sync(() => {
              if (status.degraded) {
                logger.warn(
                  "Semantic index ready with degraded embeddings",
                  status,
                );
              } else {
                logger.debug("Semantic index ready", status);
              }
            }),
          ),
          Effect.catch((error) =>
            Effect.sync(() => {
              logger.warn("Semantic index readiness monitor stopped", error);
            }),
          ),
        ),
      ),
    );
  }
}
