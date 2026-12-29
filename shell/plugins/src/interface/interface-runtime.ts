import type { Logger } from "@brains/utils/logger";
import { entityPageUrl, type EntityDisplayMap } from "@brains/site-composition";
import type { JobProgressEvent } from "@brains/job-queue";
import type { AgentNamespace, AgentResponse } from "../contracts/agent";
import type { BusCollection, BusContract, BusResult } from "@brains/contracts";
import type {
  IRuntimeUploadsNamespace,
  ScopedRuntimeUploadStore,
} from "../service/upload-registry";
import type { IRuntimeStateNamespace } from "@brains/runtime-state";
import type { z } from "@brains/utils/zod";
import type {
  IEndpointsNamespace,
  IIdentityNamespace,
  IInboxNamespace,
  IInteractionsNamespace,
  IMessagingNamespace,
  IOperationalHealthNamespace,
  IProfileKindsNamespace,
} from "../base/context-types";
import type { OperationalHealthProvider } from "../operational-health-registry";
import type { JobsNamespace } from "@brains/job-queue";
import type { WebRouteRole } from "@brains/contracts";
import type { RegisteredWebRoute } from "../types/web-routes";
import type { FirstPartyStudio } from "../operator/built-in-studio-workspace";
import type { IPublicSkillsNamespace } from "../a2a/public-skills";
import type { ICoreEntityService } from "@brains/entity-service";
import type { ToolInfo } from "@brains/mcp-service";
import type { UserPermissionLevel } from "@brains/templates";
import type { Channel } from "@brains/contracts";
import type { IMCPTransport } from "@brains/mcp-service";
import type { AuthBackend } from "../contracts/auth";
import type { OpenOwnerSetting } from "../internal/owner-setting";
import type { Sealer } from "../contracts/sealing";
import type { ClassRuntimeState } from "../service/service-runtime-namespaces";
import type { SchemaValue } from "../internal/schema-value";
import {
  attachFirstPartyRuntime,
  classRuntimeStateOf,
  eraseResponseType,
  firstPartyRuntimeOf,
  narrowIdentity,
  publicSkillsOf,
  releasingOperationalHealth,
  sharedUploadsOf,
} from "../internal/first-party-runtime";
import type {
  IInterfaceConversationsNamespace,
  IPermissionsNamespace,
} from "./context";

/**
 * Internal, first-party only: what a first-party interface converted from a
 * class needs and the public interface contract does not offer, reached with
 * `interfaceRuntime(context)` on a setup or slot context the brain built. No
 * public entry exports it. Each capability is here because a converted
 * interface calls it.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-interface-runtime).
 */
export interface InterfaceRuntime {
  /** The interface's logger, as its class logged. */
  readonly logger: Logger;
  /**
   * The brain's agent, as the class reached it through `context.agent`: a
   * turn in a conversation, and the answer to an approval it is waiting on.
   */
  readonly agent: InterfaceAgent;
  /**
   * A conversation's stored messages, and the conversations and messages a
   * platform's shared space records, as the class read and wrote them.
   */
  readonly conversations: Pick<
    IInterfaceConversationsNamespace,
    | "get"
    | "list"
    | "getMessages"
    | "start"
    | "addMessage"
    | "updateMetadata"
    | "delete"
    | "forgetMessages"
  >;
  /**
   * A sender's permission level on an interface and whether they stand for
   * the brain's anchor, as the class asked.
   */
  readonly permissions: Pick<
    IPermissionsNamespace,
    "getUserLevel" | "isAnchor"
  >;
  /** Whether the brain runs in production, as the class read it. */
  readonly production: boolean;
  /** The brain's bare domain, when it has one. */
  readonly domain: string | undefined;
  /** Whether the brain serves HTTP, where the interface's routes mount. */
  readonly servesHttp: boolean;
  /** The shared listener explicitly binds only a loopback address. */
  readonly httpLoopbackOnly: boolean;
  /**
   * The auth backend the brain bound, read when asked, as the class read
   * `context.auth.get()`: none while the brain runs without auth-service.
   */
  auth(): AuthBackend | undefined;
  /** The brain's MCP service, which a protocol transport connects to. */
  readonly mcpTransport: IMCPTransport;
  /** Advertise a URL of the interface, as the class registered one. */
  endpoint(endpoint: Parameters<IEndpointsNamespace["register"]>[0]): void;
  /** Offer a way into the brain, as the class registered one. */
  interaction(
    interaction: Parameters<IInteractionsNamespace["register"]>[0],
  ): void;
  /**
   * Hear a typed channel, as the class subscribed to it in the main process:
   * the payload is validated and a malformed one is never handed on.
   * Released when the interface shuts down.
   */
  listen<TPayload>(
    channel: Channel<TPayload>,
    handler: (context: { readonly payload: TPayload }) => void | Promise<void>,
  ): void;
  /**
   * The message coordination a message transport's class inherited: the
   * input it is answering, which holds job completions back until the reply
   * is out, and the job progress a terminal UI follows. Only an interface
   * with a message transport has it; any other is refused.
   */
  readonly messages: InterfaceMessages;
  /**
   * Answer a first-party contract under the channel it already has, such as
   * `email:source-read`, as the class answered it, in the main process,
   * or in the worker too with `everyProcess`, from an answers slot
   * (`withAnswers`), which is all of an interface the worker runs. Released
   * when the interface shuts down.
   */
  answer<const TRequest extends z.ZodType, const TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse>,
    handler: (context: {
      readonly request: z.output<TRequest>;
      readonly sender: string;
    }) => SchemaValue<TResponse> | Promise<SchemaValue<TResponse>>,
    options?: { readonly everyProcess?: boolean | undefined },
  ): void;
  /**
   * Send a command to every package that hears it, as the interface;
   * nobody answers, and none hearing it is no failure. A command the
   * contract refuses throws.
   */
  command<TRequest extends z.ZodType>(
    contract: BusContract<TRequest, z.ZodType, "command">,
    request: z.input<TRequest>,
  ): Promise<void>;
  /** Ask a contract's owner, as the class asked through its messaging. */
  request<TRequest extends z.ZodType, TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse, "request">,
    request: z.input<TRequest>,
  ): Promise<BusResult<z.output<TResponse>>>;
  /**
   * Whether a package owns a request contract, so asking it can be
   * answered. Settled once every plugin has registered, as it is when
   * daemons start; during setup another plugin may not have registered yet.
   */
  hasOwner<TRequest extends z.ZodType, TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse, "request">,
  ): boolean;
  /**
   * The runtime state the class stored, under the namespace the class named
   * (`email.inbound.uid-cursor`) rather than one qualified by the package,
   * so the records stored before the conversion are the ones it reads after.
   */
  readonly classRuntimeState: ClassRuntimeState;
  sealer(purpose: string): Sealer | undefined;
  readonly ownerSetting: OpenOwnerSetting;
  /**
   * Run once the brain is ready, where the class's onReady ran: after every
   * plugin has registered and the shell prepared its ready state. Handlers
   * run in the order they were given.
   */
  ready(handler: () => void | Promise<void>): void;
  /** The brain's character and its anchor's profile, as the shell keeps them. */
  readonly identity: Pick<
    IIdentityNamespace,
    "get" | "getProfile" | "getAppInfo"
  >;
  /** The profile kind the brain resolved, as the class read it. */
  readonly profileKinds: Pick<IProfileKindsNamespace, "getResolved">;
  /** The brain's public skills, as an Agent Card lists them. */
  readonly publicSkills: IPublicSkillsNamespace;
  /** The registered tools a permission level may call. */
  readonly tools: {
    listForPermissionLevel(level: UserPermissionLevel): ToolInfo[];
  };
  /**
   * Read-only reads of the brain's entities, passed through to the entity
   * service at the scope each call names, as the class read them.
   */
  readonly entityReads: Pick<
    ICoreEntityService,
    | "hasEntityType"
    | "getEntityTypes"
    | "getEntityTypeConfig"
    | "getEntityReadForm"
    | "listEntities"
    | "getEntity"
    | "search"
    | "openAsset"
  >;
  /**
   * The runtime's shared upload store (`upload`), which create requests,
   * attachment restore and entity promotion read: the store an interface
   * that accepts files writes, served at `routePath` (by default
   * `/api/chat/uploads`).
   */
  sharedUploads(options?: {
    readonly routePath?: string | undefined;
  }): ScopedRuntimeUploadStore;
  /**
   * Delete a retired upload namespace's directory and nothing beside it;
   * answers whether there was one. The shared store is never retired.
   */
  retireUploads(namespace: string): Promise<boolean>;
  /** Ask every owner of a collect contract, as the class gathered. */
  gather<TRequest extends z.ZodType, TResponse extends z.ZodType>(
    contract: BusContract<TRequest, TResponse, "collect">,
    request: z.input<TRequest>,
  ): Promise<BusCollection<z.output<TResponse>>>;
  /** The shared conversation spaces the brain is configured with. */
  readonly spaces: readonly string[];
  /** The brain's site URL, when it has a domain. */
  readonly siteUrl: string | undefined;
  /**
   * An entry's page on this brain's site, when the site gives its type a
   * page and the brain has a site.
   */
  pageUrlOf(entry: {
    entityType: string;
    id: string;
    metadata: Record<string, unknown>;
  }): string | undefined;
  /** The site's local URL, and whether links prefer it, as the class read them. */
  readonly localSiteUrl: string | undefined;
  readonly preferLocalUrls: boolean;
  /** The preview site's URL, when the brain has a domain. */
  readonly previewUrl: string | undefined;
  /** The brain's theme stylesheet, for a page the interface serves. */
  readonly themeCSS: string;
  /** The route another plugin mounts for a well-known role, if any. */
  routeByRole(role: WebRouteRole): RegisteredWebRoute | undefined;
  /**
   * Report a health check under the interface, as the class registered it
   * through `context.operationalHealth`.
   */
  operationalHealth(name: string, provider: OperationalHealthProvider): void;
  /** An Inbox source another plugin registered, read-only. */
  readonly inbox: Pick<IInboxNamespace, "getSource">;
  /** A job's status, as the class read it. */
  readonly jobs: Pick<JobsNamespace, "getStatus">;
  /**
   * Studio, for a workspace the interface composes from a declared one, as
   * its class registered it: never from a worker.
   */
  readonly studio: FirstPartyStudio;
}

/**
 * The brain's agent as an interface reaches it: a turn, the answer to an
 * approval, and whether guest turns can run (the index they read is ready).
 */
export type InterfaceAgent = Pick<
  AgentNamespace,
  "chat" | "confirmPendingAction"
> & { readonly guestReady: boolean | undefined };

/** How a first-party message transport coordinates replies and job progress. */
export interface InterfaceMessages {
  /** Answering input from a channel: its job completions wait until it ends. */
  startProcessingInput(channelId?: string | null): void;
  /**
   * Done answering, named by the channel it was started for: the job
   * completions held back there are sent.
   */
  endProcessingInput(channelId?: string | null): void;
  /** Follow job progress; the current progress is handed over at once. */
  registerProgressCallback(
    callback: (events: JobProgressEvent[]) => void,
  ): void;
  unregisterProgressCallback(): void;
  /** Whether anything follows job progress now. */
  hasProgressCallback(): boolean;
  /** Edit a sent reply in place when the job it started completes. */
  trackAgentResponseForJob(
    jobId: string,
    messageId: string,
    channelId: string,
  ): void;
  /**
   * Settle the tool completions held while input was answered, by the
   * reply: through the transport's hook when it declares one.
   */
  handleAgentResponseToolStatuses(
    response: Pick<AgentResponse, "cards" | "pendingConfirmations">,
    conversationId: string,
  ): Promise<void>;
}

/** What the runtime binds a first-party interface's runtime to. */
export interface InterfaceRuntimeBinding {
  readonly logger: Logger;
  readonly agent: AgentNamespace;
  readonly conversations: Pick<
    IInterfaceConversationsNamespace,
    | "get"
    | "list"
    | "getMessages"
    | "start"
    | "addMessage"
    | "updateMetadata"
    | "delete"
    | "forgetMessages"
  >;
  readonly permissions: Pick<
    IPermissionsNamespace,
    "getUserLevel" | "isAnchor"
  >;
  readonly uploads: IRuntimeUploadsNamespace;
  readonly spaces: readonly string[];
  readonly siteUrl: string | undefined;
  readonly entityDisplay?: EntityDisplayMap | undefined;
  readonly localSiteUrl: string | undefined;
  readonly preferLocalUrls: boolean;
  readonly previewUrl: string | undefined;
  readonly themeCSS: string;
  readonly routeByRole: (role: WebRouteRole) => RegisteredWebRoute | undefined;
  readonly operationalHealth: Pick<IOperationalHealthNamespace, "register">;
  readonly inbox: Pick<IInboxNamespace, "getSource">;
  readonly jobs: Pick<JobsNamespace, "getStatus">;
  readonly studio: FirstPartyStudio;
  readonly production: boolean;
  readonly domain: string | undefined;
  readonly servesHttp: boolean;
  readonly httpLoopbackOnly: boolean;
  readonly auth: () => AuthBackend | undefined;
  readonly mcpTransport: IMCPTransport;
  readonly endpoints: Pick<IEndpointsNamespace, "register">;
  readonly interactions: Pick<IInteractionsNamespace, "register">;
  /** None unless the interface has a message transport. */
  readonly messages: InterfaceMessages | undefined;
  readonly messaging: Pick<
    IMessagingNamespace,
    "answer" | "request" | "command" | "gather" | "subscribe"
  >;
  /** Whether some plugin answers a message type. */
  readonly answers: (messageType: string) => boolean;
  readonly runtimeState: Pick<IRuntimeStateNamespace, "scoped">;
  sealer(purpose: string): Sealer | undefined;
  readonly ownerSetting: OpenOwnerSetting;
  /** Keeps a release to run when the interface shuts down. */
  readonly onRelease: (release: () => void) => void;
  /** Keeps a handler to run once the brain is ready. */
  readonly onReady: (handler: () => Promise<void>) => void;
  readonly identity: Pick<
    IIdentityNamespace,
    "get" | "getProfile" | "getAppInfo"
  >;
  readonly profileKinds: Pick<IProfileKindsNamespace, "getResolved">;
  readonly publicSkills: IPublicSkillsNamespace;
  readonly tools: {
    listForPermissionLevel(level: UserPermissionLevel): ToolInfo[];
  };
  readonly entityReads: Pick<
    ICoreEntityService,
    | "hasEntityType"
    | "getEntityTypes"
    | "getEntityTypeConfig"
    | "getEntityReadForm"
    | "listEntities"
    | "getEntity"
    | "search"
    | "openAsset"
  >;
  /** The interface's id, to name it in a refusal. */
  readonly interfaceId: string;
}

const interfaceRuntimeKey = Symbol("rizom.first-party-interface-runtime");

/** Every runtime the brain bound, so one read back is known to be one. */
const boundInterfaceRuntimes = new WeakSet<object>();

function bindInterfaceRuntime(
  binding: InterfaceRuntimeBinding,
): InterfaceRuntime {
  const { agent, conversations, permissions, messages } = binding;
  const agentView: InterfaceRuntime["agent"] = {
    get guestReady(): boolean | undefined {
      return agent.guestReady;
    },
    chat: (message, conversationId, context, signal) =>
      agent.chat(message, conversationId, context, signal),
    confirmPendingAction: (
      conversationId,
      confirmed,
      approvalId,
      context,
      signal,
    ) =>
      agent.confirmPendingAction(
        conversationId,
        confirmed,
        approvalId,
        context,
        signal,
      ),
  };
  const runtime: InterfaceRuntime = {
    logger: binding.logger,
    agent: Object.freeze(agentView),
    conversations: Object.freeze({
      getMessages: (conversationId, options) =>
        conversations.getMessages(conversationId, options),
      get: (conversationId) => conversations.get(conversationId),
      list: (options) => conversations.list(options),
      start: (request) => conversations.start(request),
      addMessage: (request) => conversations.addMessage(request),
      updateMetadata: (request) => conversations.updateMetadata(request),
      delete: (conversationId) => conversations.delete(conversationId),
      forgetMessages: (request) => conversations.forgetMessages(request),
    }),
    sharedUploads: sharedUploadsOf(binding.uploads),
    retireUploads: (namespace) => binding.uploads.retire(namespace),
    gather: (contract, request) => binding.messaging.gather(contract, request),
    spaces: Object.freeze([...binding.spaces]),
    siteUrl: binding.siteUrl,
    pageUrlOf: (entry) =>
      entityPageUrl(binding.entityDisplay, binding.siteUrl, entry),
    localSiteUrl: binding.localSiteUrl,
    preferLocalUrls: binding.preferLocalUrls,
    previewUrl: binding.previewUrl,
    themeCSS: binding.themeCSS,
    routeByRole: (role) => binding.routeByRole(role),
    operationalHealth: releasingOperationalHealth(
      binding.operationalHealth,
      binding.onRelease,
    ),
    inbox: Object.freeze({
      getSource: (sourceId: string) => binding.inbox.getSource(sourceId),
    }),
    jobs: Object.freeze({
      getStatus: (jobId: string) => binding.jobs.getStatus(jobId),
    }),
    studio: binding.studio,
    permissions: Object.freeze({
      getUserLevel: (interfaceType, userId, lookup) =>
        permissions.getUserLevel(interfaceType, userId, lookup),
      isAnchor: (interfaceType, userId) =>
        permissions.isAnchor(interfaceType, userId),
    }),
    production: binding.production,
    domain: binding.domain,
    servesHttp: binding.servesHttp,
    httpLoopbackOnly: binding.httpLoopbackOnly,
    auth: () => binding.auth(),
    mcpTransport: binding.mcpTransport,
    endpoint(endpoint): void {
      binding.endpoints.register(endpoint);
    },
    interaction(interaction): void {
      binding.interactions.register(interaction);
    },
    listen(channel, handler): void {
      binding.onRelease(
        binding.messaging.subscribe(channel, async (payload) => {
          await handler({ payload });
          return { success: true };
        }),
      );
    },
    answer(contract, handler, options = {}): void {
      binding.onRelease(
        binding.messaging.answer(
          eraseResponseType(contract),
          async (request, { sender }) => handler({ request, sender }),
          options.everyProcess === true ? { everyProcess: true } : {},
        ),
      );
    },
    command: (contract, request) =>
      binding.messaging.command(contract, request),
    request: (contract, request) =>
      binding.messaging.request(contract, request),
    hasOwner: (contract) => binding.answers(contract.name),
    classRuntimeState: classRuntimeStateOf(binding.runtimeState),
    ownerSetting: binding.ownerSetting,
    sealer: binding.sealer,
    ready(handler): void {
      binding.onReady(async () => handler());
    },
    identity: narrowIdentity(binding.identity),
    profileKinds: Object.freeze({
      getResolved: () => binding.profileKinds.getResolved(),
    }),
    publicSkills: publicSkillsOf(binding.publicSkills),
    tools: Object.freeze({
      listForPermissionLevel: (level: UserPermissionLevel) =>
        binding.tools.listForPermissionLevel(level),
    }),
    entityReads: Object.freeze({
      hasEntityType: (type: string) => binding.entityReads.hasEntityType(type),
      getEntityTypes: () => binding.entityReads.getEntityTypes(),
      getEntityTypeConfig: (type: string) =>
        binding.entityReads.getEntityTypeConfig(type),
      getEntityReadForm: (type: string) =>
        binding.entityReads.getEntityReadForm(type),
      listEntities: binding.entityReads.listEntities.bind(binding.entityReads),
      getEntity: binding.entityReads.getEntity.bind(binding.entityReads),
      search: binding.entityReads.search.bind(binding.entityReads),
      // A reference is not access: open only the reference of a record
      // read at the caller's scope.
      openAsset: binding.entityReads.openAsset.bind(binding.entityReads),
    }),
    get messages(): InterfaceMessages {
      if (!messages) {
        throw new Error(
          `Interface "${binding.interfaceId}" has no message transport: interfaceRuntime(context).messages coordinates replies only for an interface declared withMessageTransport`,
        );
      }
      return messages;
    },
  };
  return Object.freeze(runtime);
}

/**
 * A setup or slot context the runtime hands a first-party interface, with
 * its internal runtime attached under a key no public type names.
 */
export function withInterfaceRuntime<TContext extends object>(
  context: TContext,
  runtime: InterfaceRuntime,
): TContext {
  return attachFirstPartyRuntime(context, interfaceRuntimeKey, runtime);
}

/** One runtime per registration, attached to each context it hands out. */
export function createInterfaceRuntime(
  binding: InterfaceRuntimeBinding,
): InterfaceRuntime {
  const runtime = bindInterfaceRuntime(binding);
  boundInterfaceRuntimes.add(runtime);
  return runtime;
}

function isInterfaceRuntime(
  value: object | undefined,
): value is InterfaceRuntime {
  return value !== undefined && boundInterfaceRuntimes.has(value);
}

/**
 * The internal runtime a first-party interface's setup or slot context
 * carries. First-party packages only: a context the brain's runtime did not
 * build, such as a test double, has none, and is refused.
 */
export function interfaceRuntime(context: object): InterfaceRuntime {
  const runtime = firstPartyRuntimeOf(context, interfaceRuntimeKey);
  if (!isInterfaceRuntime(runtime)) {
    throw new Error(
      "This context carries no interface runtime: interfaceRuntime() reaches internal capabilities of a setup or slot context the brain's runtime built, for first-party packages only",
    );
  }
  return runtime;
}
