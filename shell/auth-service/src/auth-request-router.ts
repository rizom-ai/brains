import type {
  AuthorizationServerMetadata,
  JwksResponse,
  ProtectedResourceMetadata,
} from "./types";
import {
  requireSameOriginJson,
  requireSameOriginRequest,
} from "@brains/plugins";
import type { OAuthEndpoints } from "./oauth-endpoints";
import type { SetupFlow } from "./setup-flow";
import type { WebAuthnEndpoints } from "./webauthn-endpoints";
import {
  BRAIN_SIGN_IN_CALLBACK_PATH,
  BRAIN_SIGN_IN_CLIENT_PATH,
  BRAIN_SIGN_IN_RETRY_AFTER_SECONDS,
  BRAIN_SIGN_IN_START_PATH,
  BrainSignInError,
  type BrainSignIn,
} from "./brain-sign-in";
import {
  corsPreflightResponse,
  htmlResponse,
  jsonResponse,
  privateJsonResponse,
  safeRelativeReturnTo,
  withCors,
} from "./http-responses";
import { clearOldCookies } from "./host-cookies";
import { isSecureRequest } from "./secure-request";
import { renderBrainSignInFailurePage, renderLoginPage } from "./pages";
import { PREVIEW_LOGIN_PATH, type PreviewLogin } from "./preview-login";
import { AuthRouteTable, type AuthRoute } from "./route-table";
import {
  clearAuthSessionCookie,
  clearNotificationCookie,
} from "./session-store";

interface AuthRouteContext {
  issuer: string;
  visitorAddress?: string;
}

interface AuthRequestRoute extends AuthRoute<AuthRouteContext> {
  cors?: boolean;
}

export interface AuthRequestRouterOptions {
  setupFlow: SetupFlow;
  previewLogin: PreviewLogin;
  oauthEndpoints: OAuthEndpoints;
  webauthnEndpoints: WebAuthnEndpoints;
  brainSignIn: BrainSignIn;
  handleAdminRequest: (request: Request) => Promise<Response>;
  handleAccountRequest: (request: Request) => Promise<Response>;
  revokeSession: (request: Request) => Promise<void>;
  getAuthorizationServerMetadata: (
    issuer: string,
  ) => AuthorizationServerMetadata;
  getProtectedResourceMetadata: (
    resource: string,
    issuer: string,
  ) => ProtectedResourceMetadata;
  getJwks: () => Promise<JwksResponse>;
}

export class AuthRequestRouter {
  private readonly routes: AuthRouteTable<AuthRouteContext>;

  constructor(options: AuthRequestRouterOptions) {
    const adminRoutes = [
      "/auth/admin/users",
      "/auth/admin/audit",
      "/auth/admin/channels",
      "/auth/admin/anchor",
      "/auth/admin/mutations",
      "/auth/admin/reconciliation",
    ].map<AuthRequestRoute>((path) => ({
      method: "*",
      path,
      handler: options.handleAdminRequest,
    }));

    const accountRoutes: AuthRequestRoute[] = [
      {
        method: "GET",
        path: "/auth/account",
        handler: options.handleAccountRequest,
      },
      {
        method: "POST",
        path: "/auth/account/mutations",
        handler: options.handleAccountRequest,
      },
      {
        method: "POST",
        path: "/auth/account/plugin-settings",
        handler: options.handleAccountRequest,
      },
      {
        method: "POST",
        path: "/auth/account/passkeys/options",
        handler: options.handleAccountRequest,
      },
      {
        method: "POST",
        path: "/auth/account/passkeys/verify",
        handler: options.handleAccountRequest,
      },
    ];

    const endpointRoutes: AuthRequestRoute[] = [
      ...adminRoutes,
      ...accountRoutes,
      {
        method: "GET",
        path: "/.well-known/oauth-authorization-server",
        cors: true,
        handler: (_request, context): Response =>
          jsonResponse(options.getAuthorizationServerMetadata(context.issuer)),
      },
      {
        method: "GET",
        path: "/.well-known/openid-configuration",
        cors: true,
        handler: (_request, context): Response =>
          jsonResponse(options.getAuthorizationServerMetadata(context.issuer)),
      },
      {
        method: "GET",
        path: "/.well-known/jwks.json",
        cors: true,
        handler: async (): Promise<Response> =>
          jsonResponse(await options.getJwks()),
      },
      {
        method: "GET",
        path: "/.well-known/oauth-protected-resource",
        cors: true,
        handler: (_request, context): Response =>
          jsonResponse(
            options.getProtectedResourceMetadata(
              context.issuer,
              context.issuer,
            ),
          ),
      },
      {
        method: "GET",
        path: BRAIN_SIGN_IN_CLIENT_PATH,
        handler: (_request, context): Response =>
          jsonResponse(
            options.brainSignIn.clientMetadataDocument(context.issuer),
          ),
      },
      {
        method: "POST",
        path: BRAIN_SIGN_IN_START_PATH,
        handler: (request, context): Promise<Response> =>
          handleBrainSignInStart(request, context, options.brainSignIn),
      },
      {
        method: "GET",
        path: BRAIN_SIGN_IN_CALLBACK_PATH,
        handler: (request, context): Promise<Response> =>
          handleBrainSignInCallback(request, context, options.brainSignIn),
      },
      {
        method: "GET",
        path: "/setup",
        handler: (request): Promise<Response> =>
          options.setupFlow.handleSetupPage(request),
      },
      {
        method: "GET",
        path: "/login",
        handler: (request): Response => handleLoginPage(request),
      },
      {
        method: "GET",
        path: PREVIEW_LOGIN_PATH,
        handler: (request, context): Promise<Response> =>
          options.previewLogin.approve(request, context.issuer),
      },
      {
        method: "POST",
        path: "/logout",
        handler: (request): Promise<Response> =>
          handleLogout(request, options.revokeSession),
      },
      {
        method: "POST",
        path: "/webauthn/register/options",
        handler: (request): Promise<Response> =>
          options.webauthnEndpoints.handleRegistrationOptions(request),
      },
      {
        method: "POST",
        path: "/webauthn/register/verify",
        handler: (request): Promise<Response> =>
          options.webauthnEndpoints.handleRegistrationVerify(request),
      },
      {
        method: "POST",
        path: "/webauthn/auth/options",
        handler: (request): Promise<Response> =>
          options.webauthnEndpoints.handleAuthenticationOptions(request),
      },
      {
        method: "POST",
        path: "/webauthn/auth/verify",
        handler: (request, context): Promise<Response> =>
          options.webauthnEndpoints.handleAuthenticationVerify(
            request,
            context.visitorAddress,
          ),
      },
      {
        method: "GET",
        path: "/authorize",
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleAuthorizePage(request, context.issuer),
      },
      {
        method: "POST",
        path: "/authorize",
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleAuthorizeApproval(
            request,
            context.issuer,
          ),
      },
      {
        method: "POST",
        path: "/register",
        cors: true,
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleClientRegistration(
            request,
            context.issuer,
            context.visitorAddress,
          ),
      },
      {
        method: "POST",
        path: "/token",
        cors: true,
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleTokenRequest(request, context.issuer),
      },
      {
        method: "GET",
        path: "/userinfo",
        cors: true,
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleUserinfoRequest(request, context.issuer),
      },
      {
        method: "POST",
        path: "/userinfo",
        cors: true,
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleUserinfoRequest(request, context.issuer),
      },
      {
        method: "POST",
        path: "/revoke",
        cors: true,
        handler: (request, context): Promise<Response> =>
          options.oauthEndpoints.handleRevokeRequest(request, context.issuer),
      },
    ];

    this.routes = new AuthRouteTable([
      ...endpointRoutes.map(withRouteCors),
      ...corsPreflightRoutes(endpointRoutes),
    ]);
  }

  async handle(
    request: Request,
    issuer: string,
    visitorAddress?: string,
  ): Promise<Response> {
    return clearOldCookies(
      request,
      (await this.routes.dispatch(request, {
        issuer,
        ...(visitorAddress ? { visitorAddress } : {}),
      })) ?? new Response("Not Found", { status: 404 }),
    );
  }
}

function withRouteCors(route: AuthRequestRoute): AuthRoute<AuthRouteContext> {
  if (!route.cors) return route;
  return {
    ...route,
    handler: async (request, context): Promise<Response> =>
      withCors(await route.handler(request, context)),
  };
}

function corsPreflightRoutes(
  routes: AuthRequestRoute[],
): AuthRoute<AuthRouteContext>[] {
  return [
    ...new Set(routes.filter((route) => route.cors).map(({ path }) => path)),
  ].map((path) => ({
    method: "OPTIONS",
    path,
    handler: (): Response => corsPreflightResponse(),
  }));
}

function handleLoginPage(request: Request): Response {
  const returnTo = safeRelativeReturnTo(
    new URL(request.url).searchParams.get("return_to"),
  );
  return htmlResponse((nonce) => renderLoginPage(returnTo, nonce));
}

async function handleBrainSignInStart(
  request: Request,
  { issuer, visitorAddress }: AuthRouteContext,
  brainSignIn: BrainSignIn,
): Promise<Response> {
  const originError = requireSameOriginJson(request);
  if (originError) return originError;
  const body: unknown = await request.json().catch(() => undefined);
  try {
    const started = await brainSignIn.start(
      request,
      issuer,
      body,
      visitorAddress,
    );
    const response = privateJsonResponse({ location: started.location });
    response.headers.append("Set-Cookie", started.cookie);
    return response;
  } catch (error) {
    if (!(error instanceof BrainSignInError)) throw error;
    const response = privateJsonResponse(
      { error: error.reason, error_description: error.message },
      error.status,
    );
    if (error.status === 429) {
      response.headers.set(
        "Retry-After",
        String(BRAIN_SIGN_IN_RETRY_AFTER_SECONDS),
      );
    }
    return response;
  }
}

async function handleBrainSignInCallback(
  request: Request,
  { visitorAddress }: AuthRouteContext,
  brainSignIn: BrainSignIn,
): Promise<Response> {
  const outcome = await brainSignIn.callback(request, visitorAddress);
  if (outcome.ok) {
    const headers = new Headers({
      Location: outcome.location,
      "Cache-Control": "no-store",
    });
    for (const cookie of outcome.cookies) headers.append("Set-Cookie", cookie);
    return new Response(null, { status: 302, headers });
  }
  const response = htmlResponse(
    (nonce) => renderBrainSignInFailurePage(outcome, nonce),
    400,
  );
  for (const cookie of outcome.cookies) {
    response.headers.append("Set-Cookie", cookie);
  }
  return response;
}

async function handleLogout(
  request: Request,
  revokeSession: (request: Request) => Promise<void>,
): Promise<Response> {
  const originError = requireSameOriginRequest(request);
  if (originError) return originError;
  await revokeSession(request);
  const returnTo = safeRelativeReturnTo(
    new URL(request.url).searchParams.get("return_to"),
  );
  const headers = new Headers({
    Location: returnTo,
    "Cache-Control": "no-store",
  });
  headers.append(
    "Set-Cookie",
    clearAuthSessionCookie(isSecureRequest(request)),
  );
  clearNotificationCookie(request, headers);
  return new Response(null, { status: 302, headers });
}
