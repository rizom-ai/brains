import { resolvePrincipalViaBus } from "./principal-resolution";
import { memberGroupIds } from "./member-groups";
import {
  AgentService,
  createBrainAgentId,
  createBrainAgentFactory,
  createMessageBusEmitter,
  openAiGuestPricing,
  type ChatAttachment,
  type EmbeddingUsageMeter,
  type EntityLinks,
  type GenerationUsageMeter,
  type ChatAttachmentSource,
  type IAgentService,
  type IAIService,
} from "@brains/ai-service";
import {
  type AgentContextRequest,
  agentContextContract,
  askedBeforeContract,
  replyDraftContract,
} from "@brains/contracts";
import type { IConversationService } from "@brains/conversation-service";
import {
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  type IEntityRegistry,
  type IEntityService,
  type IEmbeddingService,
} from "@brains/entity-service";
import {
  AnchorProfileService,
  BrainCharacterService,
  CanonicalIdentityService,
} from "@brains/identity-service";
import type { IMCPService } from "@brains/mcp-service";
import {
  SYSTEM_CHANNELS,
  chatAttachmentFromUpload,
  identityChangedChannel,
  sharedUploadScope,
  type AuthRegistry,
  type RuntimeUploadRegistry,
} from "@brains/plugins";
import {
  broadcastChannel,
  collectContract,
  type IMessageBus,
  type MessageBus,
} from "@brains/messaging-service";
import type { Logger } from "@brains/utils/logger";
import type { ShellConfig } from "../config";
import { SHELL_ENTITY_TYPES } from "../constants";
import { getErrorMessage } from "@brains/utils/error";
import { EntityUrlGenerator } from "@brains/site-composition";
import { createGuestAnswerSources } from "./guest-answer-sources";

export interface IdentityAndAgentServices {
  identityService: BrainCharacterService;
  profileService: AnchorProfileService;
  canonicalIdentityService: CanonicalIdentityService;
  agentService: IAgentService;
}

export interface IdentityAndAgentServiceOptions {
  config: ShellConfig;
  entityService: IEntityService;
  embeddingService: IEmbeddingService;
  /** Where the embedding provider reports usage; guest turns are measured. */
  embeddingUsage?: EmbeddingUsageMeter;
  generationUsage?: GenerationUsageMeter;
  entityRegistry: IEntityRegistry;
  logger: Logger;
  messageBus: MessageBus;
  aiService: IAIService;
  mcpService: IMCPService;
  conversationService: IConversationService;
  runtimeUploadRegistry: RuntimeUploadRegistry;
  authRegistry: AuthRegistry;
  disposables: Array<() => void>;
  executionOnly?: boolean;
}

/**
 * Subscribe to entity lifecycle events (created, updated, deleted) for cache invalidation.
 * Calls the provided refresh callback when the specified entity type changes.
 * If entityId is provided, only that singleton entity invalidates the cache.
 */
function subscribeToEntityCacheInvalidation(
  messageBus: IMessageBus,
  entityType: string,
  entityId: string | null,
  refreshCache: () => Promise<void>,
  logger: Logger,
): (() => void)[] {
  // Observed, not subscribed: the identity follows writes from the runtime's
  // other process too, such as content the worker syncs from git.
  return [entityCreatedChannel, entityUpdatedChannel, entityDeletedChannel].map(
    (channel) =>
      messageBus.observe(channel.name, async (message) => {
        const change = channel.schema.safeParse(message.payload);
        if (
          change.success &&
          change.data.entityType === entityType &&
          (entityId === null || change.data.entityId === entityId)
        ) {
          await refreshCache();
          const action = channel.name.replace("entity:", "");
          logger.debug(`${entityType} entity ${action}, cache refreshed`);
        }
        return { success: true };
      }),
  );
}

/**
 * Refresh an identity cache on its entity's lifecycle events, then broadcast
 * identityChanged. Consumers react to the signal rather than to the entity
 * events, so they never read the identity before its cache holds it.
 */
export function subscribeToIdentityRefresh(
  messageBus: IMessageBus,
  entityType: string,
  refreshCache: () => Promise<void>,
  logger: Logger,
): (() => void)[] {
  return subscribeToEntityCacheInvalidation(
    messageBus,
    entityType,
    entityType,
    async () => {
      await refreshCache();
      await broadcastChannel(
        messageBus,
        identityChangedChannel,
        { entityType },
        "shell",
      );
    },
    logger,
  );
}

async function resolveRuntimeUploadAttachment(
  source: ChatAttachmentSource,
  runtimeUploadRegistry: RuntimeUploadRegistry,
  logger: Logger,
): Promise<ChatAttachment | null> {
  const namespace = getRuntimeUploadNamespace(source.kind);
  if (!namespace) return null;

  try {
    const store = runtimeUploadRegistry.scoped({
      namespace,
      refKind: source.kind,
      routePath: "",
    });
    const { record, content } = await store.read(source.id);
    return chatAttachmentFromUpload({ ...record, content, source });
  } catch (error) {
    // A prior upload may legitimately be gone by now. Skipping it keeps the
    // rest of the conversation's attachments intact.
    logger.debug("Skipped unavailable prior runtime upload", {
      uploadKind: source.kind,
      uploadId: source.id,
      error: getErrorMessage(error),
    });
    return null;
  }
}

function getRuntimeUploadNamespace(refKind: string): string | null {
  return refKind === sharedUploadScope.refKind
    ? sharedUploadScope.namespace
    : null;
}

export function initializeIdentityAndAgentServices(
  options: IdentityAndAgentServiceOptions,
): IdentityAndAgentServices {
  const {
    config,
    entityService,
    logger,
    messageBus,
    aiService,
    mcpService,
    conversationService,
    runtimeUploadRegistry,
    authRegistry,
    disposables,
    executionOnly = false,
  } = options;

  const identityService = BrainCharacterService.createFresh(
    entityService,
    logger,
    config.identity,
  );

  // Both roles follow the stored character: the worker imports it at startup.
  disposables.push(
    ...subscribeToIdentityRefresh(
      messageBus,
      SHELL_ENTITY_TYPES.BRAIN_CHARACTER,
      () => identityService.refreshCache(),
      logger,
    ),
  );

  const profileService = AnchorProfileService.createFresh(
    entityService,
    logger,
    config.profile,
  );

  const canonicalIdentityService = CanonicalIdentityService.createFresh(
    logger,
    async (actor) => {
      // Identity display degrades to anonymous on any resolution failure.
      const principal = await resolvePrincipalViaBus(
        messageBus,
        "shell:canonical-identity-service",
        actor,
      ).catch(() => null);
      if (!principal?.canonicalId) return null;
      return {
        userId: principal.userId,
        canonicalId: principal.canonicalId,
        displayName: principal.displayName,
      };
    },
  );

  const agentFactory = createBrainAgentFactory({
    // Guest turns are priced where the model's published rates are known;
    // otherwise their cost is unknown and charged the answer cap.
    guestPricing: openAiGuestPricing(aiService.getConfig().model),
    judge: (input) => aiService.judge(input),
    model: aiService.getModel(),
    answerModel: aiService.getAnswerModel?.(),
    modelId: aiService.getConfig().model,
    webSearch: aiService.getConfig().webSearch,
    temperature: aiService.getConfig().temperature,
    reasoningEffort: aiService.getConfig().reasoningEffort,
    messageBus,
  });
  const assistantAgentId = createBrainAgentId(config.name);

  // Entity links and citability, read from the site display the shell resolved.
  const entityUrls = new EntityUrlGenerator(config.entityDisplay);
  const entityLinks: EntityLinks = {
    isCitable: (entityType: string): boolean =>
      entityUrls.isCitable(entityType),
    urlFor: (entityType: string, slug: string): string =>
      entityUrls.generateUrl(entityType, slug),
    citationPageTypes: Object.keys(config.entityDisplay ?? {}).filter(
      (type) => config.entityDisplay?.[type]?.citationPages,
    ),
    citationPages: (entityType: string) =>
      config.entityDisplay?.[entityType]?.citationPages,
    siteBaseUrl: config.siteBaseUrl,
    guestLinkReplacements: config.guestLinkReplacements,
  };

  const agentService = AgentService.createFresh(
    mcpService,
    conversationService,
    identityService,
    profileService,
    logger,
    {
      agentFactory,
      turnEvents: createMessageBusEmitter(messageBus),
      canonicalIdentityResolver: canonicalIdentityService,
      memberGroupIds: (actor) =>
        memberGroupIds({ authRegistry, messageBus }, actor),
      // A turn's sources link to the pages the site shows them on.
      entityLinks,
      // and quote a found entity's text in the form its reads hand it back.
      entityReadForm: (entityType) =>
        entityService.getEntityReadForm(entityType),
      ...(options.generationUsage
        ? { generationUsage: options.generationUsage }
        : {}),
      ...(options.embeddingUsage
        ? { embeddingUsage: options.embeddingUsage }
        : {}),
      // Lexical retrieval does not need a semantic index to be built.
      ...(config.embedding.enabled
        ? {
            indexReadiness: entityService,
            // Evidence needs no second search. Related reading uses embeddings.
            guestAnswerSources: createGuestAnswerSources({
              entityService,
              ...entityLinks,
            }),
          }
        : {}),
      uploadAttachmentResolver: (source) =>
        resolveRuntimeUploadAttachment(source, runtimeUploadRegistry, logger),
      // A visitor's question a published FAQ already answers, asked of the
      // plugins that keep FAQs; the hit's data is an answer only when it parses.
      guestAskedBefore: async (request) => {
        const asked = await collectContract(
          messageBus,
          askedBeforeContract,
          request,
          "shell:agent-service",
        );
        return asked.status === "answered"
          ? asked.answers.find((answer) => answer.hit)?.hit
          : undefined;
      },
      agentContextProvider: async (request: AgentContextRequest) => {
        const context = await collectContract(
          messageBus,
          agentContextContract,
          request,
          "shell:agent-service",
        );
        return context.status === "answered"
          ? context.answers.flatMap((answer) => answer.items)
          : [];
      },
      replyDraftCheck: async (request) => {
        const checked = await collectContract(
          messageBus,
          replyDraftContract,
          request,
          "shell:agent-service",
        );
        return checked.status === "answered"
          ? (checked.answers.find(({ missing }) => missing)?.missing ??
              undefined)
          : undefined;
      },
      ...(assistantAgentId ? { assistantAgentId } : {}),
      ...(config.agentInstructions && {
        agentInstructions: config.agentInstructions,
      }),
    },
  );

  disposables.push(
    ...subscribeToIdentityRefresh(
      messageBus,
      SHELL_ENTITY_TYPES.ANCHOR_PROFILE,
      () => profileService.refreshCache(),
      logger,
    ),
  );

  if (!executionOnly) {
    // Invalidate the cached agent once the identity caches hold the change,
    // so the next conversation cannot rebuild it from the old identity.
    disposables.push(
      messageBus.subscribe(SYSTEM_CHANNELS.identityChanged, async () => {
        agentService.invalidateAgent();
        return { success: true };
      }),
    );
  }

  return {
    identityService,
    profileService,
    canonicalIdentityService,
    agentService,
  };
}
