import type { BootMode } from "@brains/core";
import type { Tool } from "@brains/mcp-service";
import type { LoadableBrainDefinition } from "./definition-registry";

/**
 * In-process brain boot.
 *
 * This module is the bridge between the CLI and the runtime.
 * The bootBrain function is set by the build entrypoint via setBootFn().
 *
 * In the monorepo, no boot function is set — start.ts never reaches this code
 * (it delegates to the subprocess runner instead).
 *
 * In the bundled @rizom/brain, the build entrypoint calls setBootFn() with
 * a function that imports @brains/app and boots the brain in-process.
 */

export interface BootedBrain {
  getShell(): {
    getMCPService(): {
      getCliTools(): Array<{ pluginId: string; tool: Tool }>;
      listTools(): Array<{ pluginId: string; tool: Tool }>;
    };
    /** Holds the auth service a brain bound, if it has one. */
    getAuthRegistry?(): { get(): unknown };
  };
  stop?(): Promise<void>;
}

export interface BootFlags {
  chat: boolean;
  mode?: BootMode;
  childRole?: "web" | "worker";
  migrationsCompleted?: boolean;
  operation?: "migrate";
  /** Stop the brain when its stdin ends: it serves MCP over stdio. */
  stopOnStdinEnd?: boolean;
}

type BootFn = (
  cwd: string,
  definition: LoadableBrainDefinition,
  flags: BootFlags,
) => Promise<BootedBrain | void>;

let registeredBootFn: BootFn | undefined;

/**
 * Register the boot function. Called by the build entrypoint.
 */
export function setBootFn(fn: BootFn): void {
  registeredBootFn = fn;
}

/**
 * Boot a brain in-process using the registered boot function.
 */
export async function bootBrain(
  cwd: string,
  definition: LoadableBrainDefinition,
  flags: BootFlags,
): Promise<BootedBrain | void> {
  if (!registeredBootFn) {
    throw new Error(
      "In-process boot not available. Run from the monorepo or install @rizom/brain globally.",
    );
  }
  return registeredBootFn(cwd, definition, flags);
}

/**
 * Reset the boot function. For testing only.
 */
export function resetBootFn(): void {
  registeredBootFn = undefined;
}
