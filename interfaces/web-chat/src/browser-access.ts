import type { AuthPrincipal } from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { webChatInterfaceType } from "./config";
import {
  canAccessBrowserConversation,
  ownsConversation,
  type WebChatConversationAccess,
} from "./conversation-access";

/**
 * The ids a conversation is made under: `web-` from Chat, `ask-` for a question
 * from elsewhere in the brain, none from the remote agent. The browser names
 * the first and the last, and the ids of other interfaces, such as a channel's,
 * can be known before anyone speaks there.
 */
const newConversationIdSchema = z.templateLiteral([
  z.enum(["", "web-", "ask-"]),
  z.uuid(),
]);

type AuthSessionResolver = (request: Request) => Promise<boolean>;
type BrowserPrincipalResolver = (
  request: Request,
) => Promise<AuthPrincipal | undefined>;
type PermissionLevelResolver = (
  request: Request,
) => Promise<UserPermissionLevel>;

interface BrowserAccess {
  principal?: AuthPrincipal;
  permissionLevel: UserPermissionLevel;
  hasChatAccess: boolean;
}

/** How a browser caller is recognized; each defaults to the brain's auth. */
export interface BrowserAccessDeps {
  /** Override how an auth session is detected (used in tests). */
  resolveAuthSession?: AuthSessionResolver;
  /** Override authenticated principal resolution (used in tests). */
  resolveAuthPrincipal?: BrowserPrincipalResolver;
  /** Override the resolved caller permission level (used in tests). */
  resolvePermissionLevel?: PermissionLevelResolver;
}

/**
 * Who a browser request comes from, and which web chat conversations it may
 * open or start.
 */
export class BrowserAccessResolver {
  private readonly runtime: InterfaceRuntime;
  readonly resolveAuthSession: AuthSessionResolver;
  private readonly resolveAuthSessionOverride: AuthSessionResolver | undefined;
  private readonly resolveAuthPrincipal: BrowserPrincipalResolver;
  private readonly resolveCallerPermissionLevel:
    PermissionLevelResolver | undefined;

  constructor(deps: BrowserAccessDeps, runtime: InterfaceRuntime) {
    this.runtime = runtime;
    this.resolveAuthPrincipal =
      deps.resolveAuthPrincipal ??
      (async (request): Promise<AuthPrincipal | undefined> =>
        this.runtime.auth()?.resolveSession(request));
    this.resolveAuthSessionOverride = deps.resolveAuthSession;
    this.resolveAuthSession =
      deps.resolveAuthSession ??
      (async (request): Promise<boolean> =>
        (await this.resolveBrowserAccess(request)).hasChatAccess);
    this.resolveCallerPermissionLevel = deps.resolvePermissionLevel;
  }

  async resolveConversationAccess(
    request: Request,
  ): Promise<WebChatConversationAccess> {
    const access = await this.resolveBrowserAccess(request);
    return this.toConversationAccess(access.permissionLevel, access.principal);
  }

  async toConversationAccess(
    permissionLevel: UserPermissionLevel,
    principal: AuthPrincipal | undefined,
  ): Promise<WebChatConversationAccess> {
    if (!principal) return { permissionLevel };
    const { personId, userId } = principal;
    const groups = (await this.runtime.auth()?.peopleGroups.list()) ?? [];
    return {
      permissionLevel,
      personId,
      userId,
      groupIds: groups.flatMap(({ id, memberPersonIds }) =>
        memberPersonIds.includes(personId) ? [id] : [],
      ),
    };
  }

  requireExistingWebChatConversation(
    conversationId: string,
    access: WebChatConversationAccess,
    options: { owned?: boolean } = {},
  ): Promise<Response | undefined> {
    return this.requireExistingBrowserConversation(
      conversationId,
      webChatInterfaceType,
      access,
      options,
    );
  }

  ensureWebChatConversation(
    conversationId: string,
    access: WebChatConversationAccess,
  ): Promise<Response | undefined> {
    return this.ensureBrowserConversation(
      conversationId,
      webChatInterfaceType,
      "Web Chat",
      access,
    );
  }

  async requireExistingBrowserConversation(
    conversationId: string,
    interfaceType: string,
    access: WebChatConversationAccess,
    options: { owned?: boolean } = {},
  ): Promise<Response | undefined> {
    const conversation = await this.runtime.conversations.get(conversationId);
    return canAccessBrowserConversation(conversation, access, interfaceType) &&
      (!options.owned || ownsConversation(conversation, access))
      ? undefined
      : new Response("Conversation not found", { status: 404 });
  }

  async ensureBrowserConversation(
    conversationId: string,
    interfaceType: string,
    channelName: string,
    access: WebChatConversationAccess,
  ): Promise<Response | undefined> {
    const existing = await this.runtime.conversations.get(conversationId);
    if (existing) {
      return canAccessBrowserConversation(existing, access, interfaceType)
        ? undefined
        : new Response("Conversation not found", { status: 404 });
    }
    // Answered as one that is taken, so it does not tell whether it is.
    if (!newConversationIdSchema.safeParse(conversationId).success)
      return new Response("Conversation not found", { status: 404 });
    if (access.permissionLevel === "trusted" && !access.personId) {
      return new Response("Forbidden", { status: 403 });
    }

    await this.runtime.conversations.start({
      sessionId: conversationId,
      interfaceType,
      channelId: conversationId,
      ...(access.personId ? { personId: access.personId } : {}),
      metadata: {
        channelName,
        interfaceType,
        channelId: conversationId,
      },
    });
    const created = await this.runtime.conversations.get(conversationId);
    return canAccessBrowserConversation(created, access, interfaceType)
      ? undefined
      : new Response("Conversation not found", { status: 404 });
  }

  async resolveBrowserAccess(request: Request): Promise<BrowserAccess> {
    const principal = await this.resolveAuthPrincipal(request);
    if (principal) {
      const hasChatAccess =
        principal.status === "active" &&
        (principal.permissionLevel === "admin" ||
          principal.permissionLevel === "trusted");
      return {
        principal,
        permissionLevel: hasChatAccess ? principal.permissionLevel : "public",
        hasChatAccess,
      };
    }

    if (this.resolveCallerPermissionLevel) {
      const permissionLevel = await this.resolveCallerPermissionLevel(request);
      return {
        permissionLevel,
        hasChatAccess:
          permissionLevel === "admin" || permissionLevel === "trusted",
      };
    }

    const hasChatAccess = this.resolveAuthSessionOverride
      ? await this.resolveAuthSessionOverride(request)
      : false;
    return {
      permissionLevel: hasChatAccess ? "admin" : "public",
      hasChatAccess,
    };
  }

  private async resolvePermissionLevel(
    request: Request,
  ): Promise<UserPermissionLevel> {
    return (await this.resolveBrowserAccess(request)).permissionLevel;
  }

  async resolveAttachmentPermissionLevel(
    request: Request,
  ): Promise<UserPermissionLevel> {
    return this.resolvePermissionLevel(request);
  }

  createAuthLoginRequiredResponse(request: Request): Response {
    const authService = this.runtime.auth();
    if (authService) return authService.createAuthLoginResponse(request);

    return new Response("Authentication required", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
