import type { ShellLifecycle } from "./initialization/shell-lifecycle";
import type { ShellServices } from "./types/shell-types";
import { broadcastChannel } from "@brains/messaging-service";
import { shuttingDownChannel } from "@brains/plugins";
import { HTTP_HOST_DAEMON } from "./http-host";

/**
 * Register runtime resources after transactional service acquisition. Effect
 * closes them before the database and subscription finalizers owned by the
 * service factory.
 */
export function registerShellRuntimeFinalizers(
  lifecycle: ShellLifecycle,
  services: ShellServices,
): void {
  // Scope finalizers run in reverse registration order. Dependents are added
  // after their dependencies so shutdown tells plugins it is stopping, then
  // runs recurring checks, agent turns, job runtime, the HTTP host, then
  // plugins before package/database scopes close.
  // Registered first, so it runs last: once nothing writes any more, the
  // entity database lease is deleted, which tells offline maintenance the
  // brain stopped cleanly.
  lifecycle.addFinalizer(async () => {
    const { entityService } = services;
    if (hasDatabaseLease(entityService)) {
      await entityService.releaseDatabaseLease();
    }
  });

  lifecycle.addFinalizer(() => services.pluginManager.shutdownPlugins());

  // Serving daemons aren't registered in execution-only workers.
  const unregisterDaemon = async (name: string): Promise<void> => {
    if (services.daemonRegistry.has(name)) {
      await services.daemonRegistry.unregister(name);
    }
  };

  // The host stops admitting requests before the plugins whose routes it
  // serves shut down.
  lifecycle.addFinalizer(() => unregisterDaemon(HTTP_HOST_DAEMON));

  // Claimed jobs still need their handlers and scheduler. After the worker
  // drains, finish projection work while plugins can still acknowledge waves.
  lifecycle.addFinalizer(() => services.projectionRuntime?.dispose());
  lifecycle.addFinalizer(() => services.jobServicesLifecycle.closeRuntime());

  lifecycle.addFinalizer(() => services.agentService.shutdown?.());

  lifecycle.addFinalizer(() => unregisterDaemon("shell:guest-retention"));
  lifecycle.addFinalizer(() => unregisterDaemon("shell:generation-retention"));

  // Abort cancellation-aware checks before active turns and the worker drain.
  // Their durable jobs remain retryable instead of holding remote I/O open.
  lifecycle.addFinalizer(() => unregisterDaemon("shell:recurring-checks"));

  lifecycle.addFinalizer(() => services.closeStartupContent?.());

  // Registered last, so it runs first: plugins hear the brain is stopping
  // while everything still runs, and let go of requests they hold open
  // before the host drains. A listener that fails does not stop the stop.
  lifecycle.addFinalizer(async () => {
    try {
      await broadcastChannel(
        services.messageBus,
        shuttingDownChannel,
        { timestamp: new Date().toISOString() },
        "shell",
      );
    } catch (error) {
      services.logger.warn("Telling plugins the brain is stopping failed", {
        error,
      });
    }
  });
}

function hasDatabaseLease(
  service: ShellServices["entityService"],
): service is ShellServices["entityService"] & {
  releaseDatabaseLease(): Promise<void>;
} {
  return (
    "releaseDatabaseLease" in service &&
    typeof service.releaseDatabaseLease === "function"
  );
}
