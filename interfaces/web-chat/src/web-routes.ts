import { createChatApiPaths } from "@brains/contracts/chat";
import {
  requireSameOriginJson,
  requireSameOriginRequest,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import { webChatUploadMaxBodyBytes } from "./upload-handlers";

interface WebChatRouteHandlers {
  handleChatPage(request: Request): Promise<Response>;
  handleChatRequest(request: Request): Promise<Response>;
  handleRemoteAgentChatRequest(request: Request): Promise<Response>;
  handleRemoteAgentConfirmRequest(request: Request): Promise<Response>;
  handleActionRequest(request: Request): Promise<Response>;
  handleContinuityRequest(request: Request): Promise<Response>;
  handleSessionsRequest(request: Request): Promise<Response>;
  handleBranchSessionRequest(request: Request): Promise<Response>;
  handleDeleteSessionRequest(request: Request): Promise<Response>;
  handleRenameSessionRequest(request: Request): Promise<Response>;
  handleArchiveSessionRequest(request: Request): Promise<Response>;
  handleReadersRequest(request: Request): Promise<Response>;
  handleShareRequest(request: Request): Promise<Response>;
  handleMessagesRequest(request: Request): Promise<Response>;
  handleContextSessionRequest(request: Request): Promise<Response>;
  handleArtifactAttachmentRequest(
    entityType: "document" | "image" | "video",
    request: Request,
  ): Promise<Response>;
  handleJobStatusRequest(request: Request): Promise<Response>;
  handleUploadRequest(request: Request): Promise<Response>;
  handleUploadDownloadRequest(request: Request): Promise<Response>;
}

/** A message of a million characters, each of which JSON may write in six
 * bytes, as `\u00e9`. */
const MESSAGE_MAX_BODY_BYTES = 8 * 1024 * 1024;

/** An open entry of 250,000 characters (`chatCanvasLimit`), six bytes each. */
const CANVAS_MAX_BODY_BYTES = 2 * 1024 * 1024;

/**
 * Some clients send the conversation again with every message: up to 200
 * messages, with files of up to 2 MB written into them.
 */
const CONVERSATION_MAX_BODY_BYTES = 32 * 1024 * 1024;

interface CreateWebChatRoutesOptions {
  routePath: string;
  apiPath: string;
  handlers: WebChatRouteHandlers;
}

/** A chat route as it is listed here, before its handler is guarded. */
interface ChatRoute extends WebRouteDefinition {
  /**
   * What a write carries: JSON unless named otherwise. `other` is a write
   * with no body, or one that is not JSON (a multipart upload).
   */
  body?: "other";
}

const readMethods: ReadonlySet<WebRouteDefinition["method"]> = new Set([
  undefined,
  "GET",
  "HEAD",
  "OPTIONS",
]);

/**
 * Puts the same-origin check in front of every write, so a handler added to
 * the list cannot go without it. A browser attaches the session cookie to a
 * request any page tells it to send, so a write that carries cookies must
 * name the brain's own origin, and say its body is JSON where it is: a page
 * elsewhere cannot send that without asking first. A write with no `Origin`
 * is refused like one from elsewhere. A request without cookies is not
 * signed in by one, so its handler decides who is calling.
 */
function guardCookieWrites({ body, ...route }: ChatRoute): WebRouteDefinition {
  if (readMethods.has(route.method)) return route;
  const requireSameOrigin =
    body === "other" ? requireSameOriginRequest : requireSameOriginJson;
  return {
    ...route,
    handler: (request, transport) =>
      (request.headers.has("cookie")
        ? requireSameOrigin(request)
        : undefined) ?? route.handler(request, transport),
  };
}

export function createWebChatRoutes({
  routePath,
  apiPath,
  handlers,
}: CreateWebChatRoutesOptions): WebRouteDefinition[] {
  const paths = createChatApiPaths(apiPath);
  const routes: ChatRoute[] = [
    {
      path: routePath,
      method: "GET",
      public: true,
      preview: true,
      role: "ask",
      handler: (request): Promise<Response> => handlers.handleChatPage(request),
    },
    {
      path: paths.stream,
      method: "POST",
      public: true,
      role: "chat-api",
      maxBodyBytes: CONVERSATION_MAX_BODY_BYTES,
      handler: (request): Promise<Response> =>
        handlers.handleChatRequest(request),
    },
    {
      path: paths.actions,
      method: "POST",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleActionRequest(request),
    },
    {
      path: paths.continuity,
      method: "POST",
      public: true,
      maxBodyBytes: CANVAS_MAX_BODY_BYTES,
      handler: (request): Promise<Response> =>
        handlers.handleContinuityRequest(request),
    },
    {
      path: paths.sessions,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleSessionsRequest(request),
    },
    {
      path: paths.sessions,
      method: "POST",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleBranchSessionRequest(request),
    },
    {
      path: paths.sessions,
      method: "DELETE",
      public: true,
      body: "other",
      handler: (request): Promise<Response> =>
        handlers.handleDeleteSessionRequest(request),
    },
    {
      path: paths.sessions,
      method: "PUT",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleRenameSessionRequest(request),
    },
    {
      path: paths.sessionArchive,
      method: "PUT",
      public: true,
      body: "other",
      handler: (request): Promise<Response> =>
        handlers.handleArchiveSessionRequest(request),
    },
    {
      path: paths.sessionSharing,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleReadersRequest(request),
    },
    {
      path: paths.sessionSharing,
      method: "PUT",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleShareRequest(request),
    },
    {
      path: paths.messages,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleMessagesRequest(request),
    },
    {
      path: paths.contextSessions,
      method: "POST",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleContextSessionRequest(request),
    },
    {
      path: paths.documentAttachments,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleArtifactAttachmentRequest("document", request),
    },
    {
      path: paths.imageAttachments,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleArtifactAttachmentRequest("image", request),
    },
    {
      path: paths.videoAttachments,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleArtifactAttachmentRequest("video", request),
    },
    {
      path: paths.jobStatus,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleJobStatusRequest(request),
    },
    {
      path: paths.uploads,
      method: "POST",
      public: true,
      body: "other",
      maxBodyBytes: webChatUploadMaxBodyBytes,
      handler: (request): Promise<Response> =>
        handlers.handleUploadRequest(request),
    },
    {
      path: paths.uploads,
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleUploadDownloadRequest(request),
    },
    {
      path: "/api/agent/chat",
      method: "POST",
      public: true,
      maxBodyBytes: MESSAGE_MAX_BODY_BYTES,
      handler: (request): Promise<Response> =>
        handlers.handleRemoteAgentChatRequest(request),
    },
    {
      path: "/api/agent/chat/confirm",
      method: "POST",
      public: true,
      handler: (request): Promise<Response> =>
        handlers.handleRemoteAgentConfirmRequest(request),
    },
  ];
  return routes.map(guardCookieWrites);
}
