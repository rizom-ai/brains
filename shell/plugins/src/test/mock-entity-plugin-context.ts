import {
  createMockLogger,
  genericSpy,
  spyOnMembers,
  type SpiedMembers,
} from "@brains/test-utils";
import { mock } from "bun:test";
import {
  createEntityPluginContext,
  type EntityPluginContext,
  type IEntityService,
  type BaseEntity,
  type ResolvedProfileSelection,
  type IMessageBus,
} from "../index";
import type { Logger } from "@brains/utils/logger";
import type { PublishMediaData } from "@brains/contracts";
import {
  createMockEntityService,
  type MockEntityServiceReturns,
} from "@brains/entity-service/test";
import { createMockShell } from "./mock-shell";

/**
 * The namespaces this factory wraps in recording spies.
 *
 * Named so the return type can expose them. Declaring the factory's result as
 * a plain EntityPluginContext hid the spies from the type system, so a test
 * that needed to read a captured argument had no typed route to it and reached
 * for a cast instead — which is what several of the casts Phase 6 removes were.
 *
 * messaging and ai are spied too but stay off this list: their members are
 * generic, and a Mock records a generic signature with its type parameters
 * erased; ai's go through genericSpy, which re-applies the signature and
 * cannot also carry a precisely-typed Mock. Their calls are still
 * recorded and still assertable with toHaveBeenCalledWith; only reading a
 * captured argument back off them needs another route.
 */
type SpiedNamespace =
  | "entities"
  | "prompts"
  | "conversations"
  | "attachments"
  | "profileKinds"
  | "jobs"
  | "dashboard";

/** An EntityPluginContext whose spied namespaces report their calls. */
export type MockEntityPluginContext = Omit<
  EntityPluginContext,
  SpiedNamespace
> & {
  [K in SpiedNamespace]: SpiedMembers<EntityPluginContext[K]>;
};

/**
 * Return value configuration for AI namespace methods
 */
export interface MockAIReturns {
  canGenerateImages?: boolean;
  canEditImages?: boolean;
  editImage?: { base64: string; dataUrl: string; costMicroUsd?: number };
  editImageError?: Error;
  canDescribeImages?: boolean;
  describeImage?: string;
  generateImage?: { base64: string; dataUrl: string };
  generateImageError?: Error;
  generate?: Record<string, unknown>;
  generateObject?: unknown;
}

/**
 * Options for creating a mock entity plugin context
 */
export interface MockEntityPluginContextOptions {
  entityService?: IEntityService;
  logger?: Logger;
  entityTypes?: string[];
  pluginId?: string;
  dataDir?: string;
  spaces?: string[];
  profileSelection?: ResolvedProfileSelection;
  returns?: {
    entityService?: MockEntityServiceReturns;
    ai?: MockAIReturns;
    jobsEnqueue?: string;
    attachmentsResolve?: () => Promise<PublishMediaData | undefined>;
  };
  listEntitiesImpl?: (request: { entityType: string }) => Promise<BaseEntity[]>;
  /** The bus the context's messaging rides; pass one to send on it as the shell does. */
  messageBus?: IMessageBus;
}

/**
 * Create a mock EntityPluginContext for testing entity plugin handlers.
 *
 * Includes AI namespace (generate, generateImage, generateObject).
 */
export function createMockEntityPluginContext(
  options: MockEntityPluginContextOptions = {},
): MockEntityPluginContext {
  const {
    entityTypes = [],
    pluginId = "test-plugin",
    dataDir = "/tmp/test-data",
    spaces = [],
    returns = {},
    listEntitiesImpl,
  } = options;

  const entityService =
    options.entityService ??
    createMockEntityService({
      entityTypes,
      ...(listEntitiesImpl ? { listEntitiesImpl } : {}),
      ...(returns.entityService ? { returns: returns.entityService } : {}),
    });
  const logger = options.logger ?? createMockLogger();

  const shell = createMockShell({
    logger,
    entityService,
    dataDir,
    spaces,
    ...(options.messageBus ? { messageBus: options.messageBus } : {}),
  });

  // Build the real context, then layer only what the options configure. The
  // factory guarantees every member exists and stays in step with the
  // interface, so this file cannot drift the way a hand-written literal did.
  const context = createEntityPluginContext(shell, pluginId);

  const ai = returns.ai;

  return {
    ...context,
    // Namespaces tests assert against are wrapped so the factory's real
    // behaviour still runs while calls are recorded.
    entities: spyOnMembers(context.entities),
    prompts: spyOnMembers(context.prompts),
    conversations: spyOnMembers(context.conversations),
    attachments: {
      ...spyOnMembers(context.attachments),
      ...(returns.attachmentsResolve
        ? { resolve: mock(returns.attachmentsResolve) }
        : {}),
      ...(returns.attachmentsResolve ? { hasProvider: mock(() => true) } : {}),
    },
    profileKinds: {
      ...spyOnMembers(context.profileKinds),
      getResolved: mock(() => options.profileSelection ?? null),
    },
    jobs: {
      ...spyOnMembers(context.jobs),
      enqueue: mock(() =>
        Promise.resolve(returns.jobsEnqueue ?? "mock-job-id"),
      ),
    },
    dashboard: spyOnMembers(context.dashboard),
    messaging: spyOnMembers(context.messaging),
    ai: {
      ...spyOnMembers(context.ai),
      generate: genericSpy<EntityPluginContext["ai"]["generate"]>(
        mock(() => Promise.resolve(ai?.generate ?? {})),
      ),
      generateObject: genericSpy<EntityPluginContext["ai"]["generateObject"]>(
        mock(() => Promise.resolve({ object: ai?.generateObject ?? {} })),
      ),
      generateImage: mock(() =>
        ai?.generateImageError
          ? Promise.reject(ai.generateImageError)
          : Promise.resolve(
              ai?.generateImage ?? {
                base64: "mock-base64",
                dataUrl: "data:image/png;base64,mock-base64",
              },
            ),
      ),
      canGenerateImages: mock(() => ai?.canGenerateImages ?? false),
      editImage: mock(() =>
        ai?.editImageError
          ? Promise.reject(ai.editImageError)
          : Promise.resolve(
              ai?.editImage ?? {
                base64: "mock-base64",
                dataUrl: "data:image/png;base64,mock-base64",
              },
            ),
      ),
      canEditImages: mock(() => ai?.canEditImages ?? false),
      describeImage: mock(() => Promise.resolve(ai?.describeImage)),
      canDescribeImages: mock(() => ai?.canDescribeImages ?? false),
    },
  };
}
