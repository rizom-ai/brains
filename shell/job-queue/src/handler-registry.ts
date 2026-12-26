import type { Logger } from "@brains/utils/logger";
import { knownNameHint } from "@brains/utils/string-utils";
import type {
  JobExecutionRegistration,
  JobHandler,
  JobHandlerRegistrationMode,
  JobValidator,
  SlottedType,
} from "./types";

interface OwnedHandler {
  readonly handler: JobHandler;
  readonly pluginId: string | undefined;
}

/** Process-local registry separating durable validation from execution. */
export class HandlerRegistry {
  private readonly declarations = new Map<string, OwnedHandler>();
  private readonly handlers = new Map<string, JobHandler>();
  private readonly validators = new Map<string, JobValidator>();
  private readonly logger: Logger;
  private readonly mode: JobHandlerRegistrationMode;
  private readonly slots: Readonly<Record<string, number>>;
  private finalizedRegistrations:
    readonly JobExecutionRegistration[] | undefined;

  /**
   * `slots`: the brain's own slots for a job type, over the type's declared
   * ones; a type the brain names runs in its own slots even if it declares
   * none.
   */
  public constructor(
    logger: Logger,
    mode: JobHandlerRegistrationMode,
    slots: Readonly<Record<string, number>> = {},
  ) {
    this.logger = logger.child("HandlerRegistry");
    this.mode = mode;
    this.slots = slots;
  }

  public registerHandler(
    type: string,
    handler: JobHandler,
    pluginId?: string,
  ): void {
    if (this.finalizedRegistrations) {
      throw new Error("Job handler registrations are finalized");
    }
    if (this.declarations.has(type)) {
      throw new Error(`Job handler is already registered for type: ${type}`);
    }

    this.declarations.set(type, { handler, pluginId });
    this.validators.set(type, handler);
    if (this.mode !== "validation-only") {
      this.handlers.set(type, handler);
    }
    this.logger.debug("Registered job execution declaration", {
      type,
      pluginId,
      mode: this.mode,
    });
  }

  public unregisterHandler(type: string): void {
    this.declarations.delete(type);
    this.handlers.delete(type);
    this.validators.delete(type);
    this.logger.debug("Unregistered job handler", { type });
  }

  public unregisterPluginHandlers(pluginId: string): void {
    const typesToRemove = [...this.declarations.entries()]
      .filter(([, registration]) => registration.pluginId === pluginId)
      .map(([type]) => type);

    for (const type of typesToRemove) {
      this.declarations.delete(type);
      this.handlers.delete(type);
      this.validators.delete(type);
    }

    if (typesToRemove.length > 0) {
      this.logger.debug("Unregistered plugin handlers", {
        pluginId,
        count: typesToRemove.length,
        types: typesToRemove,
      });
    }
  }

  public finalizeRegistrations(): readonly JobExecutionRegistration[] {
    if (this.finalizedRegistrations) return this.finalizedRegistrations;

    this.warnUnknownSlots();
    this.finalizedRegistrations = Object.freeze(
      [...this.declarations.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([type, registration]) =>
          Object.freeze({ type, pluginId: registration.pluginId }),
        ),
    );
    return this.finalizedRegistrations;
  }

  /**
   * Slots under a name no job type has never run anything: say so where the
   * jobs run, and only there, since every process declares the same types.
   */
  private warnUnknownSlots(): void {
    if (this.mode === "validation-only") return;
    const known = this.getDeclaredTypes();
    for (const type of Object.keys(this.slots)) {
      if (this.declarations.has(type)) continue;
      this.logger.warn(
        `brain.yaml jobQueue.slots names "${type}", which is not a job type of this brain; it is ignored. ${knownNameHint(type, known)}`,
      );
    }
  }

  /** Undefined until boot finalizes the declarations. */
  public getExecutionRegistrations():
    readonly JobExecutionRegistration[] | undefined {
    return this.finalizedRegistrations;
  }

  /** Every declared type, in any mode: what this brain's workers can run. */
  public getDeclaredTypes(): string[] {
    return [...this.declarations.keys()];
  }

  /** The declared types whose failed jobs the retention sweep keeps. */
  public getFailureRetainingTypes(): string[] {
    return [...this.declarations]
      .filter(([, { handler }]) => handler.retainFailures === true)
      .map(([type]) => type);
  }

  public getRegisteredTypes(): string[] {
    return [...this.handlers.keys()];
  }

  /** The registered types whose handlers run one job at a time. */
  public getExclusiveTypes(): string[] {
    return [...this.handlers]
      .filter(([, handler]) => handler.exclusive === true)
      .map(([type]) => type);
  }

  /** The registered types that run in slots of their own. */
  public getSlottedTypes(): SlottedType[] {
    return [...this.handlers]
      .map(([type, handler]) => ({
        type,
        slots: this.slots[type] ?? handler.slots ?? 0,
      }))
      .filter(({ slots }) => slots > 0);
  }

  public getHandler(type: string): JobHandler | undefined {
    return this.handlers.get(type);
  }

  public getValidator(type: string): JobValidator | undefined {
    return this.validators.get(type);
  }
}
