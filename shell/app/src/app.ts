import { Shell } from "@brains/core";
import type { AppConfig, AppConfigInput } from "./types";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import { MigrationManager } from "./migration-manager";
import { warnUnknownEntityTypes } from "./brain-yaml-report";
import { createCliInterface } from "./cli-interface";
import {
  buildShellConfig,
  toAppConfig,
  type InitializeOptions,
} from "./shell-config";
import { Effect, Exit, Scope } from "@brains/utils/effect";
import type { Fiber } from "@brains/utils/effect";
import type { PeerChannel, RuntimeProcessRole } from "@brains/core";
import { addProcessSignalListeners } from "@brains/utils/process-signals";

export interface AppRuntimeOptions {
  migrationsCompleted?: boolean;
  processRole?: RuntimeProcessRole;
  /** The line to the runtime's other processes, when supervised. */
  peerChannel?: PeerChannel;
  onRuntimeReady?: () => void;
  requestModelRestart?: () => void;
  /**
   * Run the terminal chat interface, as `--cli` on the command line does. A
   * caller whose command line carries no `--cli`, such as a bundled
   * `brain chat`, asks for it here.
   */
  cli?: boolean;
  /**
   * Stop gracefully when stdin ends. For a runtime whose stdin is a client's
   * session, such as MCP over stdio: the client closing it is how it says
   * the brain it launched is no longer needed.
   */
  stopOnStdinEnd?: boolean;
}

export class App {
  private shell: Shell | null = null;
  private config: AppConfig;
  private signalScope: Scope.Closeable | null = null;
  private signalShutdownFiber: Fiber.Fiber<void, never> | null = null;
  private stopPromise: Promise<void> | null = null;
  private initialization: {
    options: InitializeOptions;
    runtime: AppRuntimeOptions;
    prepared: Promise<void>;
    result: Promise<void>;
  } | null = null;
  private hasCLI = false;

  public static create(config?: AppConfigInput, shell?: Shell): App {
    return new App(toAppConfig(config), shell);
  }

  private constructor(config: AppConfig, shell?: Shell) {
    this.config = config;
    // Check if --cli flag is present
    this.hasCLI = process.argv.slice(2).includes("--cli");

    // Store the shell if provided, otherwise we'll create it in initialize()
    if (shell) {
      this.shell = shell;
    }
  }

  public async migrate(options?: { activateModels: boolean }): Promise<void> {
    const logger = ConsoleLogger.getInstance();
    const migrationManager = new MigrationManager(logger);
    // Pass database URL overrides from shellConfig or simple config
    await migrationManager.runAllMigrations({
      database: this.config.shellConfig?.database?.url ?? this.config.database,
      jobQueueDatabase: this.config.shellConfig?.jobQueueDatabase?.url,
      conversationDatabase: this.config.shellConfig?.conversationDatabase?.url,
      runtimeStateDatabase: this.config.shellConfig?.runtimeStateDatabase?.url,
    });
    // The supervisor runs this once, before either child starts. Worker
    // replacements read the same assignment until the next full restart.
    if (options?.activateModels && this.config.shellConfig?.ownerModels)
      await Shell.prepareModels(buildShellConfig(this.config), true);
  }

  private async createShell(
    options: InitializeOptions,
    runtimeOptions: AppRuntimeOptions,
  ): Promise<void> {
    // Let shellInitializer build the logger from shellConfig.logging so
    // logFile, format, and level take effect. ConsoleLogger.getInstance() ignores
    // options on a pre-existing singleton.
    const config = buildShellConfig(this.config, options);
    const runtime = {
      ...(runtimeOptions.requestModelRestart && {
        requestModelRestart: runtimeOptions.requestModelRestart,
      }),
      ...(runtimeOptions.processRole && {
        processRole: runtimeOptions.processRole,
      }),
      ...(runtimeOptions.peerChannel && {
        peerChannel: runtimeOptions.peerChannel,
      }),
    };
    if (!config.ownerModels) {
      this.shell = Shell.createFresh(config, undefined, runtime);
      return;
    }
    const create = await Shell.prepareModels(
      config,
      // A supervised web start always precedes the worker. After a Studio
      // restart the schema is already current, but a new assignment is due.
      (!runtimeOptions.processRole ||
        (runtimeOptions.processRole === "web" &&
          !!runtimeOptions.requestModelRestart)) &&
        !options?.mode &&
        !this.wantsCLI(runtimeOptions),
    );
    if (!this.stopPromise) this.shell = create(runtime);
  }

  private wantsCLI(runtimeOptions?: AppRuntimeOptions): boolean {
    return this.hasCLI || runtimeOptions?.cli === true;
  }

  private async registerCLIInterface(
    runtimeOptions?: AppRuntimeOptions,
  ): Promise<void> {
    if (this.stopPromise || !this.wantsCLI(runtimeOptions)) return;

    const pluginManager = this.getShell().getPluginManager();
    for (const plugin of await createCliInterface(this.config.cliConfig)) {
      pluginManager.registerPlugin(plugin);
    }
  }

  public initialize(
    options?: InitializeOptions,
    runtimeOptions?: AppRuntimeOptions,
  ): Promise<void> {
    const owner = this.initialization;
    if (owner) {
      if (owner.options?.mode !== options?.mode) {
        return Promise.reject(new Error("Conflicting app initialization mode"));
      }
      if (owner.runtime.processRole !== runtimeOptions?.processRole) {
        return Promise.reject(new Error("Conflicting app process role"));
      }
      if (
        owner.runtime.requestModelRestart !==
          runtimeOptions?.requestModelRestart ||
        owner.runtime.peerChannel !== runtimeOptions?.peerChannel ||
        this.wantsCLI(owner.runtime) !== this.wantsCLI(runtimeOptions) ||
        !!owner.runtime.migrationsCompleted !==
          !!runtimeOptions?.migrationsCompleted
      ) {
        return Promise.reject(new Error("Conflicting app runtime options"));
      }
      return owner.result;
    }
    if (this.stopPromise) return this.stopPromise;

    // Publish the owner before any migration or injected code can re-enter.
    const boot = options && { ...options };
    const runtime = { ...runtimeOptions };
    const prepared = Promise.resolve().then(() =>
      this.stopPromise ? undefined : this.prepareShell(boot, runtime),
    );
    const result = this.bootShell(prepared, boot, runtime.processRole);
    this.initialization = { options: boot, runtime, prepared, result };
    return result;
  }

  private async prepareShell(
    options: InitializeOptions,
    runtime: AppRuntimeOptions,
  ): Promise<void> {
    if (!this.shell) {
      if (!runtime.migrationsCompleted) await this.migrate();
      if (this.stopPromise) return;
      await this.createShell(options, runtime);
    }
    await this.registerCLIInterface(runtime);
  }

  private async bootShell(
    prepared: Promise<void>,
    options: InitializeOptions,
    processRole: RuntimeProcessRole | undefined,
  ): Promise<void> {
    try {
      await prepared;
      if (!this.stopPromise) {
        await this.getShell().initialize(options);
        this.reportUnknownEntityTypes(options, processRole);
      }
    } catch (error) {
      // Registration can fail after construction, before Shell owns boot rollback.
      await this.stop().catch((cleanupError: unknown) => {
        ConsoleLogger.getInstance().error(
          "Failed to stop app after startup failure",
          cleanupError,
        );
      });
      throw error;
    }
    if (this.stopPromise) await this.stopPromise;
  }

  /**
   * Once per start: the web process registers the same types as the worker,
   * and a one-off command starts nothing.
   */
  private reportUnknownEntityTypes(
    options: InitializeOptions,
    processRole: RuntimeProcessRole | undefined,
  ): void {
    const named = this.config.permissionEntityTypes;
    if (!named || processRole === "web" || options?.mode === "register-only")
      return;
    warnUnknownEntityTypes(
      named,
      this.getShell().getEntityService().getEntityTypes(),
      ConsoleLogger.getInstance(),
    );
  }

  public async start(): Promise<void> {
    if (this.stopPromise) return;
    this.setupSignalHandlers();
  }

  public stop(): Promise<void> {
    this.stopPromise ??= this.stopApp();
    return this.stopPromise;
  }

  private async stopApp(): Promise<void> {
    await this.closeSignalScope();
    // Wait for migration and CLI registration, not the app's result: it joins
    // this stop. Shell.shutdown() itself closes admission and waits out boot.
    if (this.initialization) {
      await this.initialization.prepared.catch(() => undefined);
    }
    await this.shell?.shutdown();
  }

  /**
   * Run the app - handles initialization, startup, and keeps process alive
   * This is the simplest way to start an app
   */
  public async run(runtimeOptions?: AppRuntimeOptions): Promise<void> {
    // Create logger for run output
    const logLevelMap: Record<string, LogLevel> = {
      debug: LogLevel.DEBUG,
      info: LogLevel.INFO,
      warn: LogLevel.WARN,
      error: LogLevel.ERROR,
    };
    const logLevel =
      logLevelMap[this.config.logLevel ?? "info"] ?? LogLevel.INFO;

    const hasCLI = this.wantsCLI(runtimeOptions);
    const logger = ConsoleLogger.createFresh({
      level: logLevel,
      context: this.config.name,
      useStderr: hasCLI, // Use stderr when CLI is active to avoid interfering with Ink UI
    });

    // Configure global logger instance to also use stderr if CLI is active
    if (hasCLI) {
      ConsoleLogger.getInstance().setUseStderr(true);
    }

    logger.info(`🚀 Starting ${this.config.name} v${this.config.version}...`);
    // Before the boot, not after it: the database lease is taken during
    // initialize, so a stop that arrives then has to run stop() rather than
    // end the process with the lease still held.
    this.setupSignalHandlers(runtimeOptions?.stopOnStdinEnd === true);
    try {
      await this.initialize(undefined, runtimeOptions);
      // A stop during boot owns the process from here; it exits once done.
      if (this.stopPromise) return;
      await this.start();
      runtimeOptions?.onRuntimeReady?.();

      logger.info(`✅ ${this.config.name} v${this.config.version} ready`);

      // Keep process alive
      process.stdin.resume();
    } catch (error) {
      logger.error(`❌ Failed to start ${this.config.name}:`, error);
      process.exit(1);
    }
  }

  /**
   * Static convenience method to create and run an app in one call
   */
  public static async run(
    config?: AppConfigInput,
    shell?: Shell,
    runtimeOptions?: AppRuntimeOptions,
  ): Promise<void> {
    const app = App.create(config, shell);
    await app.run(runtimeOptions);
  }

  private setupSignalHandlers(stopOnStdinEnd = false): void {
    if (this.signalScope) return;

    const scope = Effect.runSync(Scope.make());
    const sigintHandler = (): void => {
      this.requestGracefulShutdown("Received SIGINT");
    };
    const sigtermHandler = (): void => {
      this.requestGracefulShutdown("Received SIGTERM");
    };
    // Listening for the end does not start reading: whoever owns the session
    // on stdin reads it, and this only learns that it is over.
    const stdinEndHandler = (): void => {
      this.requestGracefulShutdown("Stdin closed");
    };
    if (stopOnStdinEnd) process.stdin.once("end", stdinEndHandler);

    const removeSigint = addProcessSignalListeners(["SIGINT"], sigintHandler);
    const removeSigterm = addProcessSignalListeners(
      ["SIGTERM"],
      sigtermHandler,
    );
    Effect.runSync(
      Scope.addFinalizer(
        scope,
        Effect.sync(() => {
          removeSigterm();
          removeSigint();
          process.stdin.removeListener("end", stdinEndHandler);
        }),
      ),
    );
    this.signalScope = scope;
  }

  private requestGracefulShutdown(reason: string): void {
    if (this.signalShutdownFiber) return;

    const logger = ConsoleLogger.getInstance();
    logger.info(`\n${reason}, shutting down gracefully...`);
    const shutdown = Effect.tryPromise({
      try: () => this.stop(),
      catch: (error) => error,
    }).pipe(
      Effect.match({
        onFailure: (error) => {
          logger.error("Error during shutdown:", error);
          process.exit(1);
        },
        onSuccess: () => {
          process.exit(0);
        },
      }),
    );
    this.signalShutdownFiber = Effect.runFork(shutdown);
  }

  private async closeSignalScope(): Promise<void> {
    const scope = this.signalScope;
    this.signalScope = null;
    if (scope) await Effect.runPromise(Scope.close(scope, Exit.void));
  }

  public getShell(): Shell {
    if (!this.shell) {
      throw new Error("Shell not initialized. Call initialize() first.");
    }
    return this.shell;
  }
}
