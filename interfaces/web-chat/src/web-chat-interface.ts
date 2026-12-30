import {
  chatReadChecks,
  observeChatRead,
  type ReportChatRead,
} from "./chat-read-checks";
import { defineInterface } from "@brains/sdk/interfaces";
import {
  agentActionContract,
  ASK_BOX_STATE_KEY,
  askBoxAvailabilityState,
  siteBuildRequestContract,
  type AskBoxAvailability,
  agentAskConfirmContract,
  agentAskContract,
} from "@brains/contracts";
import {
  interfaceRuntime,
  withDaemon,
  withMessageTransport,
  withWebRoutes,
  type FirstPartySlotContext,
  type InterfaceRuntime,
  type MessageTransport,
  SitePageResponse,
  type DaemonHealth,
  type WebRouteDefinition,
  permissionToVisibilityScope,
} from "@brains/sdk/internal/interface-runtime";
import type { PluginPackageDefinition } from "@brains/sdk";

/** Where Web Chat records whether this deployment serves the Ask box. */
interface AskBoxAvailabilityStore {
  get(key: string): Promise<AskBoxAvailability | null>;
  set(key: string, value: AskBoxAvailability): Promise<void>;
}
import { createScheduledMaintenanceDaemon } from "@brains/sdk/internal/interface-runtime";
import { publicPagePolicy } from "@brains/utils/page-policy";
import { chatActionRequestSchema } from "@brains/contracts/chat";
import {
  handleRemoteAgentChatRequest as handleRemoteAgentChatRoute,
  handleRemoteAgentConfirmRequest as handleRemoteAgentConfirmRoute,
  type RemoteAgentHandlerDeps,
} from "./remote-agent-handlers";
import {
  answerAsk,
  answerAskConfirm,
  type AskHandlerDeps,
} from "./ask-handlers";
import { handleArtifactAttachmentRequest as handleArtifactAttachmentRouteRequest } from "./attachment-handlers";
import {
  BrowserAccessResolver,
  type BrowserAccessDeps,
} from "./browser-access";
import { ChatRequestHandler } from "./chat-request-handler";
import { handleReadersRequest, handleShareRequest } from "./sharing-handlers";
import { ChatStreamTransport } from "./chat-stream-transport";
import {
  webChatConfigSchema,
  webChatInterfaceType,
  type WebChatConfig,
} from "./config";
import { renderGuestChatPage } from "./chat-page";
import { handleJobStatusRequest as handleJobStatusRouteRequest } from "./job-handlers";
import { handleMessagesRequest as handleMessagesRouteRequest } from "./message-handlers";
import { syncChatState, clearSessionCanvases } from "./chat-continuity";
import { createWebChatRoutes } from "./web-routes";
import {
  handleArchiveSessionRequest as handleArchiveSessionRouteRequest,
  handleBranchSessionRequest,
  handleDeleteSessionRequest as handleDeleteSessionRouteRequest,
  handleRenameSessionRequest as handleRenameSessionRouteRequest,
  handleSessionsRequest as handleSessionsRouteRequest,
} from "./session-handlers";
import {
  handleUploadDownloadRequest as handleUploadDownloadRouteRequest,
  handleUploadRequest as handleUploadRouteRequest,
} from "./upload-handlers";

import { GuestAssets } from "./guest-assets";
import { GuestStateMaintenance } from "./guest-maintenance";
import { registerGuestMonitor } from "./guest-monitor";
import { busGuestSpend } from "./guest-spend";
import { loadAskContent } from "./ask-content";
import { loadSiteSubjects } from "./site-subjects";
import { createChatApiPaths } from "@brains/contracts/chat";
import { GuestHttpHandlers, type GuestHttpOptions } from "./guest-http";
import {
  guestPolicySchema,
  matchesGuestOrigin,
  type GuestPolicy,
} from "./guest-policy";
import { resolveGuestPreset } from "./guest-preset";
import { GuestAccessControl } from "./guest-access-control";
import { Consultations } from "./consultation";

export interface WebChatDeps extends BrowserAccessDeps {
  guestHttp?: GuestHttpOptions;
  /** Internal policy injection for boundary tests, not author-facing configuration. */
  guestPolicy?: GuestPolicy;
}

/**
 * What a running web chat keeps and serves: its streams, guest access and
 * control, and the handlers behind its routes.
 */
class WebChatHost {
  private readonly config: WebChatConfig;
  private readonly runtime: InterfaceRuntime;
  private readonly reportRead: ReportChatRead;
  private readonly streams = new ChatStreamTransport((prefix) =>
    this.createId(prefix),
  );
  private readonly guestAssets = new GuestAssets((request) =>
    this.canServeGuestAssets(request),
  );
  private readonly access: BrowserAccessResolver;
  private readonly chat: ChatRequestHandler;
  private readonly guestHttpOptions: GuestHttpOptions;
  /** Closed until registration resolves the preset against the runtime model. */
  private guestPolicy: GuestPolicy = { enabled: false };
  private readonly injectedGuestPolicy: GuestPolicy | undefined;
  /** Known from configuration, so routes are declared before registration. */
  private readonly guestConfigured: boolean;
  private guestHttp: GuestHttpHandlers | undefined;
  private guestControl: GuestAccessControl | undefined;
  private readonly askBoxAvailability: AskBoxAvailabilityStore | undefined;
  private readonly runtimeGuestActivationAllowed: boolean;

  constructor(
    config: WebChatConfig,
    deps: WebChatDeps,
    runtime: InterfaceRuntime,
    askBoxAvailability?: AskBoxAvailabilityStore,
  ) {
    this.config = config;
    this.runtime = runtime;
    this.reportRead = chatReadChecks(runtime.logger);
    this.askBoxAvailability = askBoxAvailability;
    this.runtimeGuestActivationAllowed =
      config.guest === undefined && deps.guestPolicy === undefined;
    this.injectedGuestPolicy =
      deps.guestPolicy === undefined
        ? undefined
        : guestPolicySchema.parse(deps.guestPolicy);
    this.guestConfigured =
      this.injectedGuestPolicy?.enabled ??
      (this.config.guest ?? false) !== false;
    this.access = new BrowserAccessResolver(deps, runtime);
    this.chat = new ChatRequestHandler({
      runtime,
      access: this.access,
      streams: this.streams,
      createId: (prefix): string => this.createId(prefix),
    });
    this.guestHttpOptions = deps.guestHttp ?? {};
  }

  /** What the class did when it registered, but the guest-maintenance daemon. */
  async register(): Promise<void> {
    const context = this.runtime;
    // A person who reached the brain a way that holds no agent, such as
    // their notes app through the drive, asks through here.
    context.answer(agentAskContract, ({ request }) =>
      answerAsk(request, this.askDeps()),
    );
    context.answer(agentAskConfirmContract, ({ request }) =>
      answerAskConfirm(request, this.askDeps()),
    );
    const model = (await context.identity.getAppInfo()).ai.model;
    this.guestPolicy =
      this.injectedGuestPolicy ?? resolveGuestPreset(this.config.guest, model);
    // Hosted guest access requires an owner-set budget.
    // Other injected HTTPS policies remain closed without explicit readiness.
    const boundedPolicy =
      this.guestPolicy.enabled &&
      (this.guestPolicy.origin.startsWith("http://") ||
        this.guestPolicy.budgeted === true);
    // Guest chat spends from the brain's one budget, kept by public-spend.
    const spend =
      this.guestHttpOptions.spend ??
      busGuestSpend((contract, request) => context.request(contract, request));
    this.guestControl = new GuestAccessControl(
      {
        runtimeState: context.classRuntimeState,
        siteUrl: context.siteUrl,
        previewUrl: context.previewUrl,
        spend,
      },
      () => context.agent.guestReady === true,
      this.runtimeGuestActivationAllowed,
      model,
      this.guestHttpOptions.now,
    );
    const managedPolicy = this.guestControl.policy;
    this.guestHttp = new GuestHttpHandlers(
      {
        agent: context.agent,
        conversations: context.conversations,
        runtimeState: context.classRuntimeState,
      },
      managedPolicy ?? this.guestPolicy,
      {
        ...this.guestHttpOptions,
        ...(this.config.networkConsultation && {
          consultations: new Consultations(context, this.guestHttpOptions.now),
        }),
        spend,
        presentation: (): ReturnType<typeof loadAskContent> =>
          loadAskContent(context.entityReads),
        name: (): string => context.identity.get().name,
        subjects: (): Promise<string[]> => loadSiteSubjects(context),
        ready:
          this.guestHttpOptions.ready ??
          ((): boolean =>
            (managedPolicy !== undefined || boundedPolicy) &&
            context.agent.guestReady === true),
      },
    );
    // The owner sees whether the guest usage record is recording, full or failing.
    if ((managedPolicy ?? this.guestPolicy).enabled) {
      const guestHttp = this.guestHttp;
      context.operationalHealth("guest-usage-record", async () => {
        const health = await guestHttp.usageHealth();
        return (
          health ?? {
            status: "healthy",
            message: "Guest access is off; nothing is recorded.",
          }
        );
      });
    }
    // Site builds may run in a separate worker, where interfaces are not
    // registered: record where this deployment serves the Ask box boot.
    await this.recordAskBoxAvailability((await this.askBoxServed()) === true);
  }

  /**
   * The guest-maintenance cycle, every minute: guest state and the usage
   * record are swept, neither starving the other.
   */
  maintenanceDaemon(): ReturnType<typeof createScheduledMaintenanceDaemon> {
    const maintenance = new GuestStateMaintenance(
      this.runtime.classRuntimeState,
    );
    return createScheduledMaintenanceDaemon({
      intervalMs: 60_000,
      logger: this.runtime.logger,
      run: async (): Promise<void> => {
        // Neither sweep may starve the other.
        const results = await Promise.allSettled([
          maintenance.run(),
          // Read capacity after cleanup, so newly freed places count this cycle.
          this.guestHttp?.maintainUsage().finally(() => this.followGuestDoor()),
        ]);
        if (results.some((result) => result.status === "rejected"))
          throw new Error("Guest maintenance unavailable");
      },
    });
  }

  /**
   * Offer the box only with room to record a question. Managed guest chat
   * also needs funding; leave its state unchanged if the budget is unreadable.
   */
  private async askBoxServed(): Promise<boolean | undefined> {
    if (!(await this.guestHttp?.usageRecord?.record.hasRoom())) return false;
    if (this.guestPolicy.enabled) return true;
    if (!this.guestControl?.policy) return false;
    return this.guestControl.isFunded();
  }

  /**
   * Where the Ask box is offered: on the site and its preview, or nowhere.
   * Written at startup, before the guest profile is ready, so it follows the
   * budget and recording capacity; the box says when chat cannot answer yet.
   * The public Ask door follows it: open while the box is served, off
   * otherwise. Registering it again replaces it. Returns whether the shared
   * record changed.
   */
  private async recordAskBoxAvailability(served: boolean): Promise<boolean> {
    this.runtime.interaction({
      id: PUBLIC_ASK_INTERACTION_ID,
      label: "Ask",
      description: "Ask this brain anything it holds in public scope.",
      href: this.config.routePath,
      kind: "human",
      priority: 15,
      visibility: "public",
      status: served ? "available" : "disabled",
    });
    const recorded = await this.askBoxAvailability?.get(ASK_BOX_STATE_KEY);
    if (recorded?.public === served && recorded.preview === served)
      return false;
    await this.askBoxAvailability?.set(ASK_BOX_STATE_KEY, {
      public: served,
      preview: served,
    });
    return true;
  }

  /**
   * The budget is set in Brain → Spending, and used up or renewed with the
   * month: each maintenance cycle and once every plugin answers, the Ask box
   * record follows the door, and a change asks for a site build, which
   * renders the box from it. A budget that cannot be read changes nothing.
   */
  private async followGuestDoor(): Promise<void> {
    const served = await this.askBoxServed();
    if (served === undefined) return;
    try {
      if (!(await this.recordAskBoxAvailability(served))) return;
      await this.runtime.command(siteBuildRequestContract, {
        reason: served ? "guest chat opened" : "guest chat closed",
      });
    } catch (error) {
      // The next cycle or start rewrites the record, and the atlas keeps the
      // box out of sight until its boot is live.
      this.runtime.logger.warn("Could not record Ask box availability", {
        error,
      });
    }
  }

  /** The owner's Studio view of guest chat: what it did, and what it spent. */
  async onReady(): Promise<void> {
    const context = this.runtime;
    // Once every plugin answers: a budget set before the brain's moves over,
    // and the Ask box follows a budget that could not be read at startup.
    await this.guestControl?.adoptLegacyBudget();
    await this.followGuestDoor();
    const usage = this.guestHttp?.usageRecord;
    if (!usage) return;
    await registerGuestMonitor(context, {
      record: usage.record,
      bounds: usage.bounds,
      now: usage.now,
      control: this.guestControl?.policy ? this.guestControl : undefined,
      configuredOpen: (): boolean =>
        this.guestPolicy.enabled && context.agent.guestReady === true,
    });
  }

  /** Guest chat is configured or managed: its pages and assets are declared (each request is still authorized). */
  private declaresGuestAssets(): boolean {
    return this.guestConfigured || this.guestControl?.policy !== undefined;
  }

  webRoutes(): WebRouteDefinition[] {
    const routes = createWebChatRoutes({
      routePath: this.config.routePath,
      apiPath: this.config.apiPath,
      handlers: {
        handleChatPage: (request): Promise<Response> =>
          this.handleChatPage(request),
        handleChatRequest: (request): Promise<Response> =>
          this.chat.handleChatRequest(request),
        handleRemoteAgentChatRequest: (request): Promise<Response> =>
          this.handleRemoteAgentChatRequest(request),
        handleRemoteAgentConfirmRequest: (request): Promise<Response> =>
          this.handleRemoteAgentConfirmRequest(request),
        handleActionRequest: (request): Promise<Response> =>
          this.handleActionRequest(request),
        handleContinuityRequest: async (request): Promise<Response> => {
          const { principal, hasChatAccess } =
            await this.access.resolveBrowserAccess(request);
          if (!principal || !hasChatAccess)
            return new Response("Forbidden", { status: 403 });
          return syncChatState(
            request,
            this.runtime.classRuntimeState,
            principal.userId,
            {
              reportRead: this.reportRead,
              sealer: this.runtime.sealer("web-chat.canvas"),
              conversation: async (id) =>
                !(await this.access.requireExistingWebChatConversation(
                  id,
                  await this.access.toConversationAccess(
                    principal.permissionLevel,
                    principal,
                  ),
                )),
              entry: async ({ entityType, id }) =>
                Boolean(
                  await this.runtime.entityReads.getEntity({
                    entityType,
                    id,
                    visibilityScope: permissionToVisibilityScope(
                      principal.permissionLevel,
                    ),
                  }),
                ),
            },
          );
        },
        handleSessionsRequest: (request): Promise<Response> =>
          observeChatRead(
            "sessions",
            () => this.handleSessionsRequest(request),
            this.reportRead,
          ),
        handleBranchSessionRequest: (request): Promise<Response> =>
          handleBranchSessionRequest(request, {
            conversations: this.runtime.conversations,
            resolveAccess: (next) =>
              this.access.resolveConversationAccess(next),
            interfaceType: webChatInterfaceType,
          }),
        handleDeleteSessionRequest: (request): Promise<Response> =>
          this.handleDeleteSessionRequest(request),
        handleRenameSessionRequest: (request): Promise<Response> =>
          this.handleRenameSessionRequest(request),
        handleArchiveSessionRequest: (request): Promise<Response> =>
          this.handleArchiveSessionRequest(request),
        handleReadersRequest: (request): Promise<Response> =>
          handleReadersRequest(request, this.sharingDeps),
        handleShareRequest: (request): Promise<Response> =>
          handleShareRequest(request, this.sharingDeps),
        handleMessagesRequest: (request): Promise<Response> =>
          observeChatRead(
            "history",
            () => this.handleMessagesRequest(request),
            this.reportRead,
          ),
        handleContextSessionRequest: (request): Promise<Response> =>
          this.chat.handleContextSessionRequest(request),
        handleArtifactAttachmentRequest: (
          entityType,
          request,
        ): Promise<Response> =>
          this.handleArtifactAttachmentRequest(entityType, request),
        handleJobStatusRequest: (request): Promise<Response> =>
          this.handleJobStatusRequest(request),
        handleUploadRequest: (request): Promise<Response> =>
          this.handleUploadRequest(request),
        handleUploadDownloadRequest: (request): Promise<Response> =>
          this.handleUploadDownloadRequest(request),
      },
    });
    if (this.declaresGuestAssets())
      routes.push({
        path: this.authenticatedRoutePath,
        method: "GET",
        public: true,
        handler: (): Promise<Response> => this.handleAuthenticatedChatPage(),
      });
    if (this.declaresGuestAssets()) routes.push(...this.guestAssets.routes());
    return [...routes, ...(this.guestHttp?.routes(this.config.apiPath) ?? [])];
  }

  transport(): MessageTransport {
    return this.streams.transport();
  }

  private get authenticatedRoutePath(): string {
    return this.guestConfigured || this.guestControl?.policy
      ? `${this.config.routePath.replace(/\/+$/, "")}/authenticated`
      : this.config.routePath;
  }

  /**
   * The policy guest pages are served under. The brain's own applies unless
   * the brain is known to have no budget: with one that is used up or cannot
   * be read the pages stay, and say that they cannot answer.
   */
  private async servedGuestPolicy(): Promise<GuestPolicy> {
    const managed = this.guestControl?.policy;
    return managed && (await this.guestControl?.hasBudget()) !== false
      ? managed
      : this.guestPolicy;
  }

  private async canServeGuestAssets(request: Request): Promise<boolean> {
    const managed = this.guestControl?.policy;
    if (!managed) return this.guestPolicy.enabled;
    return (
      matchesGuestOrigin(request, managed) &&
      (await this.servedGuestPolicy()) === managed
    );
  }

  private async handleChatPage(request: Request): Promise<Response> {
    const policy = await this.servedGuestPolicy();
    if (policy.enabled) {
      if (!matchesGuestOrigin(request, policy)) {
        if (policy.budgeted) return this.handleAuthenticatedChatPage();
        return new Response("Guest access unavailable", {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        });
      }
      const nonce = crypto.randomUUID();
      return new SitePageResponse(
        renderGuestChatPage({
          nonce,
          apiPath: `${createChatApiPaths(this.config.apiPath).stream}/guest`,
          name: this.runtime.identity.getProfile().name,
          siteLabel: this.runtime.identity.getProfile().name,
          themeCSS: this.runtime.themeCSS,
        }),
        {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy": publicPagePolicy(nonce),
          },
        },
      );
    }
    return this.handleAuthenticatedChatPage();
  }

  private async handleAuthenticatedChatPage(): Promise<Response> {
    const studioHref = this.runtime.routeByRole("studio-chat")?.fullPath;
    // Studio owns authentication; this retired page never renders operator UI.
    return studioHref
      ? new Response(null, {
          status: 303,
          headers: { Location: studioHref, "Cache-Control": "no-store" },
        })
      : new Response("Not found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
  }

  private async handleActionRequest(request: Request): Promise<Response> {
    const { principal, permissionLevel, hasChatAccess } =
      await this.access.resolveBrowserAccess(request);
    if (!hasChatAccess) {
      return new Response("Forbidden", { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return new Response("Invalid JSON body", { status: 400 });
    }
    const parsed = chatActionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response("Invalid chat action request", { status: 400 });
    }
    // An action runs as the brain's owner sees it, so it is not the others'.
    const accessError = await this.access.requireExistingWebChatConversation(
      parsed.data.conversationId,
      await this.access.toConversationAccess(permissionLevel, principal),
      { owned: true },
    );
    if (accessError) return accessError;

    const result = await this.runtime.request(agentActionContract, {
      conversationId: parsed.data.conversationId,
      interfaceType: webChatInterfaceType,
      channelName: "Web Chat",
      userPermissionLevel: permissionLevel,
      isAnchor: principal?.isAnchor ?? false,
      action: parsed.data.action,
    });

    if (
      result.status === "unavailable" ||
      (result.status === "answered" && result.data === null)
    ) {
      return new Response("No runtime action handler", { status: 404 });
    }
    if (result.status === "failed") {
      // 500, not 502: a proxy in front of the brain (Cloudflare) replaces an
      // origin 502 with its own page, and the reason never reaches the caller.
      return new Response("Runtime action failed", { status: 500 });
    }
    return Response.json(result.data);
  }

  private async handleUploadRequest(request: Request): Promise<Response> {
    return handleUploadRouteRequest(request, {
      resolveAuthSession: this.access.resolveAuthSession,
      getUploadStore: () =>
        this.runtime.sharedUploads({
          routePath: createChatApiPaths(this.config.apiPath).uploads,
        }),
    });
  }

  private async handleUploadDownloadRequest(
    request: Request,
  ): Promise<Response> {
    return handleUploadDownloadRouteRequest(request, {
      resolveAuthSession: this.access.resolveAuthSession,
      getUploadStore: () =>
        this.runtime.sharedUploads({
          routePath: createChatApiPaths(this.config.apiPath).uploads,
        }),
    });
  }

  private askDeps(): AskHandlerDeps {
    return {
      agent: this.runtime.agent,
      createId: () => this.createId("ask"),
      ensureConversation: (
        conversationId,
        interfaceType,
        channelName,
        access,
      ) =>
        this.access.ensureBrowserConversation(
          conversationId,
          interfaceType,
          channelName,
          access,
        ),
      requireExistingConversation: (conversationId, interfaceType, access) =>
        this.access.requireExistingBrowserConversation(
          conversationId,
          interfaceType,
          access,
        ),
    };
  }

  private remoteAgentDeps(): RemoteAgentHandlerDeps {
    return {
      agent: this.runtime.agent,
      resolveBrowserAccess: (request) =>
        this.access.resolveBrowserAccess(request),
      toConversationAccess: (permissionLevel, principal) =>
        this.access.toConversationAccess(permissionLevel, principal),
      ensureConversation: (
        conversationId,
        interfaceType,
        channelName,
        access,
      ) =>
        this.access.ensureBrowserConversation(
          conversationId,
          interfaceType,
          channelName,
          access,
        ),
      requireExistingConversation: (conversationId, interfaceType, access) =>
        this.access.requireExistingBrowserConversation(
          conversationId,
          interfaceType,
          access,
        ),
    };
  }

  private async handleRemoteAgentChatRequest(
    request: Request,
  ): Promise<Response> {
    return handleRemoteAgentChatRoute(request, this.remoteAgentDeps());
  }

  private async handleRemoteAgentConfirmRequest(
    request: Request,
  ): Promise<Response> {
    return handleRemoteAgentConfirmRoute(request, this.remoteAgentDeps());
  }

  private async handleSessionsRequest(request: Request): Promise<Response> {
    return handleSessionsRouteRequest(request, {
      isContextTeamReadable: (handoff) =>
        this.chat.isContextReadable(handoff, "trusted", request.signal),
      ownerNames: async (personIds): Promise<Map<string, string>> =>
        new Map(
          personIds.size === 0
            ? []
            : ((await this.runtime.auth()?.listUsers()) ?? []).flatMap(
                (user) =>
                  personIds.has(user.personId)
                    ? [[user.personId, user.displayName] as const]
                    : [],
              ),
        ),
      conversations: this.runtime.conversations,
      resolveAccess: (nextRequest) =>
        this.access.resolveConversationAccess(nextRequest),
      interfaceType: webChatInterfaceType,
    });
  }

  private async handleDeleteSessionRequest(
    request: Request,
  ): Promise<Response> {
    return handleDeleteSessionRouteRequest(request, {
      clearCanvases: (session) =>
        clearSessionCanvases(this.runtime.classRuntimeState, session),
      conversations: this.runtime.conversations,
      resolveAccess: (nextRequest) =>
        this.access.resolveConversationAccess(nextRequest),
      interfaceType: webChatInterfaceType,
    });
  }

  private async handleRenameSessionRequest(
    request: Request,
  ): Promise<Response> {
    return handleRenameSessionRouteRequest(request, {
      conversations: this.runtime.conversations,
      resolveAccess: (nextRequest) =>
        this.access.resolveConversationAccess(nextRequest),
      interfaceType: webChatInterfaceType,
    });
  }

  private async handleArchiveSessionRequest(
    request: Request,
  ): Promise<Response> {
    return handleArchiveSessionRouteRequest(request, {
      conversations: this.runtime.conversations,
      resolveAccess: (nextRequest) =>
        this.access.resolveConversationAccess(nextRequest),
      interfaceType: webChatInterfaceType,
    });
  }

  private get sharingDeps(): Parameters<typeof handleShareRequest>[1] {
    return {
      conversations: this.runtime.conversations,
      auth: () => this.runtime.auth(),
      resolveAccess: (request) =>
        this.access.resolveConversationAccess(request),
      interfaceType: webChatInterfaceType,
    };
  }

  private async handleArtifactAttachmentRequest(
    entityType: "document" | "image" | "video",
    request: Request,
  ): Promise<Response> {
    return handleArtifactAttachmentRouteRequest(entityType, request, {
      resolvePermissionLevel: (nextRequest) =>
        this.access.resolveAttachmentPermissionLevel(nextRequest),
      createAuthLoginRequiredResponse: (nextRequest) =>
        this.access.createAuthLoginRequiredResponse(nextRequest),
      entityService: this.runtime.entityReads,
    });
  }

  private async handleJobStatusRequest(request: Request): Promise<Response> {
    return handleJobStatusRouteRequest(request, {
      resolveAuthSession: this.access.resolveAuthSession,
      createAuthLoginRequiredResponse: (nextRequest) =>
        this.access.createAuthLoginRequiredResponse(nextRequest),
      jobs: this.runtime.jobs,
    });
  }

  private async handleMessagesRequest(request: Request): Promise<Response> {
    return handleMessagesRouteRequest(request, {
      conversations: this.runtime.conversations,
      request: (contract, input) => this.runtime.request(contract, input),
      resolveAccess: (nextRequest) =>
        this.access.resolveConversationAccess(nextRequest),
      interfaceType: webChatInterfaceType,
    });
  }

  private createId(prefix: string): string {
    return `${prefix}-${crypto.randomUUID()}`;
  }
}

type WebChatSlotContext = FirstPartySlotContext<WebChatConfig, WebChatHost>;

export type WebChatInterfaceDefinition = PluginPackageDefinition<
  typeof webChatConfigSchema,
  "interface"
>;

/** The public Ask door's id among Web Chat's interactions. */
export const PUBLIC_ASK_INTERACTION_ID = "public-ask";

/**
 * Web chat: the Ask page and the chat API on the shared host, streaming the
 * agent's replies, job progress and tool statuses to the browser, with guest
 * chat for visitors when it is configured or the owner switches it on. The
 * collaborators default to the real ones; a test hands its own.
 */
export function createWebChatInterface(
  deps: WebChatDeps = {},
): WebChatInterfaceDefinition {
  const webChat = defineInterface({
    id: webChatInterfaceType,
    config: webChatConfigSchema,
    setup: async (context): Promise<WebChatHost> => {
      const runtime = interfaceRuntime(context);
      const host = new WebChatHost(
        context.config,
        deps,
        runtime,
        // Shared, so a site's data source reads whether the box is served.
        context.runtimeState(askBoxAvailabilityState),
      );
      await host.register();
      // The owner's Studio view of guest chat: what it did.
      runtime.ready(() => host.onReady());
      return host;
    },
  });

  const withRoutes = withWebRoutes(webChat, ({ state }: WebChatSlotContext) =>
    state.webRoutes(),
  );

  /** web-chat:guest-maintenance, every minute. */
  const withMaintenance = withDaemon(
    withRoutes,
    ({ state }: WebChatSlotContext) => {
      const daemon = state.maintenanceDaemon();
      return {
        id: "guest-maintenance",
        start: (): Promise<void> => daemon.start(),
        stop: (): Promise<void> => daemon.stop(),
        healthCheck: (): Promise<DaemonHealth> => daemon.healthCheck(),
      };
    },
  );

  return withMessageTransport(
    withMaintenance,
    ({ state }: WebChatSlotContext) => state.transport(),
  );
}
