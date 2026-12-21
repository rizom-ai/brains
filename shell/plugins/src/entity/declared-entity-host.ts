import type { Logger } from "@brains/utils/logger";
import type { RetryScope } from "@brains/utils/retry-backoff";
import type { EntityPluginContext } from "./context";
import type { AnyEntityDefinition } from "./entity-definition-contract";

/** Takes one registration off again. */
export type Release = () => void;

/**
 * The declared entity type a registration is made for: who it is, what it
 * declares, and the plugin's context, logger and retries, each read when
 * the registration uses it.
 */
export interface DeclaredEntityHost {
  /** The plugin's id: the type scoped to its package. */
  readonly id: string;
  readonly entityType: string;
  readonly packageName: string;
  readonly definition: AnyEntityDefinition;
  readonly context: () => EntityPluginContext;
  readonly logger: () => Logger;
  readonly retries: () => RetryScope;
  /** Whether a type is one the declaring package owns. */
  readonly ownsType: (entityType: string) => boolean;
}
