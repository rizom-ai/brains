import {
  runtimeSignalProcess,
  type SpawnBunRunnerDependencies,
} from "./spawn-bun-runner";
import { spawn } from "child_process";
import { childStdio } from "./process-supervisor";

/**
 * The status the migrate child exits with when a check stopped it before it
 * migrated anything (a model without its key, no model at all): sysexits'
 * EX_CONFIG. The supervisor then says that, not that a migration failed.
 */
export const MIGRATION_PREFLIGHT_EXIT_CODE = 78;

/** How the migrations the supervisor ran in a child ended. */
export type MigrationOutcome =
  | { readonly kind: "migrated" }
  /** The operator stopped the brain while it migrated: start nothing more. */
  | { readonly kind: "stopped" }
  | { readonly kind: "failed"; readonly message: string };

/**
 * Run the brain's migrations in a child that exits when they are done, so the
 * supervisor never loads the brain's module graph and holds none of it while
 * it watches web and worker. A stop signal is forwarded to the child and
 * reported as stopped, never as a reason to go on.
 */
export function runMigrationsChild(
  options: {
    cwd: string;
    entrypointPath: string;
    /** The brain serves MCP over stdio: the child stays off that stream. */
    stdioProtocol?: boolean;
  } & SpawnBunRunnerDependencies,
): Promise<MigrationOutcome> {
  const spawnImpl = options.spawnImpl ?? spawn;
  const processImpl = options.processImpl ?? runtimeSignalProcess;

  return new Promise((resolve) => {
    const child = spawnImpl(
      "bun",
      ["--no-orphans", options.entrypointPath, "start", "--child=migrate"],
      {
        cwd: options.cwd,
        stdio: childStdio("migrate", options.stdioProtocol ?? false),
        env: processImpl.env,
      },
    );
    let stopRequested = false;
    let settled = false;

    const stop = (signal: NodeJS.Signals): void => {
      stopRequested = true;
      if (child.exitCode !== null || child.killed) return;
      try {
        child.kill(signal);
      } catch {
        // The child exited between the status check and the signal.
      }
    };
    const handleSigint = (): void => stop("SIGINT");
    const handleSigterm = (): void => stop("SIGTERM");
    const handleExit = (): void => stop("SIGTERM");
    processImpl.on("SIGINT", handleSigint);
    processImpl.on("SIGTERM", handleSigterm);
    processImpl.on("exit", handleExit);

    const finish = (outcome: MigrationOutcome): void => {
      if (settled) return;
      settled = true;
      processImpl.removeListener("SIGINT", handleSigint);
      processImpl.removeListener("SIGTERM", handleSigterm);
      processImpl.removeListener("exit", handleExit);
      resolve(outcome);
    };

    child.on("error", (error) => {
      finish({
        kind: "failed",
        message: `Brain migrations failed: could not start bun: ${error.message}`,
      });
    });
    child.on("close", (code, signal) => {
      if (stopRequested) {
        finish({ kind: "stopped" });
        return;
      }
      if (code === 0 && signal === null) {
        finish({ kind: "migrated" });
        return;
      }
      if (code === MIGRATION_PREFLIGHT_EXIT_CODE) {
        finish({
          kind: "failed",
          message:
            "Brain not started: a check that runs before migrating failed, as printed above. No migration ran.",
        });
        return;
      }
      // The child printed why; this names where it happened.
      finish({
        kind: "failed",
        message: `Brain migrations failed (${signal ? `signal ${signal}` : `exit code ${code}`})`,
      });
    });
  });
}
