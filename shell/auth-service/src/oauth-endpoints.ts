import { MATRIX_USER_ID_CLAIM } from "./openid-claims";
import { randomUUID } from "node:crypto";
import type { Clock } from "@brains/utils/effect";
import {
  InvalidGrantError,
  SessionEndedError,
  type AuthorizationCodePersistence,
} from "./auth-code-store";
import {
  InvalidClientMetadataError,
  type OAuthClientPersistence,
} from "./client-store";
import {
  ClientMetadataDocumentError,
  ClientMetadataDocumentResolver,
  isClientMetadataDocumentId,
} from "./client-metadata-document";
import {
  InvalidRefreshTokenError,
  type RefreshTokenPersistence,
} from "./refresh-token-store";
import type { AuthKeyStore } from "./key-store";
import type { AuthSessionRecord } from "./session-store";
import { signJwt } from "./jwt";
import {
  CONNECTION_CLAIM,
  getBearerToken,
  verifyLiveAccessToken,
} from "./token-verifier";
import { hashToken } from "./token-hash";
import type { JwksResponse } from "./types";
import {
  hasMatchingClientMetadataRedirectUri,
  hasMatchingRedirectUri,
} from "./redirect-uri";
import {
  jsonResponse,
  oauthErrorResponse,
  parseClientAuth,
  parseRequestBody,
  stringEntries,
} from "./http-responses";
import { htmlResponse, redirectTargetSource } from "./http-responses";
import { OAuthClientMaintenanceSupervisor } from "./oauth-client-maintenance-supervisor";
import { normalizeIssuer } from "@brains/plugins";
import { renderAuthorizePage, unauthorizedHtmlResponse } from "./pages";
import type { ValidAuthorizationRequest } from "./types";
import type { SignInApprovalStore } from "./sign-in-approval-store";

const AUTHORIZATION_APPROVAL_TOKEN_TTL_SECONDS = 10 * 60;
const CLIENT_REGISTRATION_RATE_LIMIT = 30;
const CLIENT_REGISTRATION_GLOBAL_RATE_LIMIT = 300;
const CLIENT_REGISTRATION_RATE_WINDOW_SECONDS = 60;
const UNKNOWN_CLIENT_REGISTRATION_SOURCE = "unknown";
const UNCONSENTED_CLIENT_RETENTION_SECONDS = 7 * 24 * 60 * 60;
const DEFAULT_CLIENT_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

interface AuthorizationApprovalTokenState {
  token: string;
  sessionId: string;
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  scope?: string;
  state?: string;
  nonce?: string;
  expiresAt: number;
}

export interface OAuthEndpointsOptions {
  clientStore: OAuthClientPersistence;
  authCodeStore: AuthorizationCodePersistence;
  refreshTokenStore: RefreshTokenPersistence;
  resolveSession: (request: Request) => Promise<AuthSessionRecord | undefined>;
  /**
   * Only the signing key is read here. Asking for the class made the option
   * nominal, so nothing could stand in for it without being asserted into one.
   */
  keyStore: Pick<AuthKeyStore, "getPrivateJwk">;
  /** Verifies the access tokens presented to `/userinfo`. */
  getJwks: () => Promise<JwksResponse>;
  /**
   * The profile of a token subject, or undefined when the subject is not an
   * active user. Called only for `openid` requests.
   */
  resolveProfile: (subject: string) => Promise<OpenIdProfile | undefined>;
  /**
   * Sign-ins this brain approved for another brain, remembered per person
   * and client. Without it every sign-in asks.
   */
  signInApprovals?: Pick<SignInApprovalStore, "remember" | "isRemembered">;
  /** Told when a client redeems a sign-in code for a subject. */
  onCodeRedeemed?: (input: {
    clientId: string;
    subject: string;
  }) => Promise<void>;
  clientMetadataDocumentResolver?: ClientMetadataDocumentResolver;
  clientMaintenanceIntervalMs?: number;
  /** Package-private deterministic clock for maintenance lifecycle tests. */
  clientMaintenanceClock?: Clock.Clock | undefined;
  onClientMaintenanceError?: (error: unknown) => void;
  /** Attach scheduled maintenance to the owning service's admission scope. */
  runClientMaintenance?: (operation: () => Promise<void>) => Promise<void>;
}

/** The profile claims an ID token and `/userinfo` carry for one subject. */
export interface OpenIdProfile {
  name: string;
  preferredUsername: string;
  /** Their account on this brain's own homeserver, once they proved it. */
  matrixUserId?: string;
}

/**
 * A request from another brain that only signs a person in: a client named
 * by its metadata document, asking for openid and at most their profile.
 */
export function isSignInOnlyRequest(
  params: ValidAuthorizationRequest,
): boolean {
  const scopes = params.scope?.split(/\s+/).filter(Boolean) ?? [];
  return (
    isClientMetadataDocumentId(params.clientId) &&
    scopes.includes("openid") &&
    scopes.every((scope) => scope === "openid" || scope === "profile")
  );
}

function hasScope(scope: string | undefined, name: string): boolean {
  return scope?.split(/\s+/).includes(name) ?? false;
}

function profileClaims(
  profile: OpenIdProfile | undefined,
  scope: string | undefined,
): Record<string, string> {
  return profile && hasScope(scope, "profile")
    ? {
        name: profile.name,
        preferred_username: profile.preferredUsername,
        ...(profile.matrixUserId
          ? { [MATRIX_USER_ID_CLAIM]: profile.matrixUserId }
          : {}),
      }
    : {};
}

function bearerError(
  status: 401 | 403,
  error: "invalid_token" | "insufficient_scope",
  description: string,
): Response {
  return jsonResponse({ error, error_description: description }, status, {
    "WWW-Authenticate": `Bearer error="${error}", error_description="${description}"`,
  });
}

/** The host-resolved visitor address picks the bucket; headers never do.
 * Callers without one share a conservative fallback bucket. */
function clientRegistrationSource(visitorAddress: string | undefined): string {
  return visitorAddress?.toLowerCase() ?? UNKNOWN_CLIENT_REGISTRATION_SOURCE;
}

/**
 * OAuth HTTP endpoints: the authorize page and its one-shot approval
 * tokens, dynamic client registration, the token endpoint
 * (authorization-code and refresh grants), and revocation.
 */
export class OAuthEndpoints {
  private readonly clientStore: OAuthClientPersistence;
  private readonly authCodeStore: AuthorizationCodePersistence;
  private readonly refreshTokenStore: RefreshTokenPersistence;
  private readonly resolveSession: (
    request: Request,
  ) => Promise<AuthSessionRecord | undefined>;
  private readonly keyStore: Pick<AuthKeyStore, "getPrivateJwk">;
  private readonly getJwks: () => Promise<JwksResponse>;
  private readonly resolveProfile: (
    subject: string,
  ) => Promise<OpenIdProfile | undefined>;
  private readonly onCodeRedeemed:
    | ((input: { clientId: string; subject: string }) => Promise<void>)
    | undefined;
  private readonly signInApprovals:
    Pick<SignInApprovalStore, "remember" | "isRemembered"> | undefined;
  private readonly clientMetadataDocumentResolver: ClientMetadataDocumentResolver;
  private readonly clientMaintenanceIntervalMs: number;
  private readonly clientMaintenanceClock: Clock.Clock | undefined;
  private readonly onClientMaintenanceError: (error: unknown) => void;
  private readonly runClientMaintenance: (
    operation: () => Promise<void>,
  ) => Promise<void>;
  private readonly authorizationApprovalTokens = new Map<
    string,
    AuthorizationApprovalTokenState
  >();
  private readonly clientRegistrationAttempts = new Map<string, number[]>();
  private globalClientRegistrationAttempts: number[] = [];
  private clientMaintenanceSupervisor:
    OAuthClientMaintenanceSupervisor | undefined;
  private clientMaintenanceStopPromise: Promise<void> | undefined;

  constructor(options: OAuthEndpointsOptions) {
    this.clientStore = options.clientStore;
    this.authCodeStore = options.authCodeStore;
    this.refreshTokenStore = options.refreshTokenStore;
    this.resolveSession = options.resolveSession;
    this.keyStore = options.keyStore;
    this.getJwks = options.getJwks;
    this.resolveProfile = options.resolveProfile;
    this.onCodeRedeemed = options.onCodeRedeemed;
    this.signInApprovals = options.signInApprovals;
    this.clientMetadataDocumentResolver =
      options.clientMetadataDocumentResolver ??
      new ClientMetadataDocumentResolver();
    this.clientMaintenanceIntervalMs =
      options.clientMaintenanceIntervalMs !== undefined &&
      Number.isFinite(options.clientMaintenanceIntervalMs) &&
      options.clientMaintenanceIntervalMs > 0
        ? options.clientMaintenanceIntervalMs
        : DEFAULT_CLIENT_PRUNE_INTERVAL_MS;
    this.clientMaintenanceClock = options.clientMaintenanceClock;
    this.onClientMaintenanceError =
      options.onClientMaintenanceError ?? ((): void => undefined);
    this.runClientMaintenance =
      options.runClientMaintenance ??
      ((operation): Promise<void> => operation());
  }

  async handleAuthorizePage(
    request: Request,
    issuer: string,
  ): Promise<Response> {
    const session = await this.resolveSession(request);
    if (!session) {
      return unauthorizedHtmlResponse(request);
    }

    const validation = await this.validateAuthorizationRequest(
      new URL(request.url).searchParams,
      issuer,
    );
    if (!validation.success) {
      return new Response(validation.error, { status: 400 });
    }

    const signIn = isSignInOnlyRequest(validation.params);
    if (
      signIn &&
      (await this.signInApprovals?.isRemembered(
        session.subject,
        validation.params.clientId,
      ))
    ) {
      return this.codeResponse(request, validation.params, issuer, session);
    }

    const approvalToken = this.createAuthorizationApprovalToken(
      session,
      validation.params,
    );
    const signInPrompt = signIn
      ? {
          // The host the client id names, never the name it declares.
          host: new URL(validation.params.clientId).host,
          name:
            (await this.resolveProfile(session.subject))?.name ??
            "your account",
        }
      : undefined;
    // The approval post redirects to the client, and Chrome checks that hop
    // against form-action too.
    const redirectSource = redirectTargetSource(validation.params.redirectUri);
    return htmlResponse(
      (nonce) =>
        renderAuthorizePage(
          validation.params,
          approvalToken,
          nonce,
          signInPrompt,
        ),
      200,
      { formActionSources: redirectSource ? [redirectSource] : [] },
    );
  }

  async handleAuthorizeApproval(
    request: Request,
    issuer: string,
  ): Promise<Response> {
    const session = await this.resolveSession(request);
    if (!session) {
      return unauthorizedHtmlResponse(request);
    }

    const form = await request.formData();
    const asked = new URLSearchParams(stringEntries(form));
    const validation = await this.validateAuthorizationRequest(asked, issuer);
    if (!validation.success) {
      return new Response(validation.error, { status: 400 });
    }

    const rawApprovalToken = form.get("approval_token");
    const approvalToken =
      typeof rawApprovalToken === "string" ? rawApprovalToken : undefined;
    if (
      !approvalToken ||
      !this.consumeAuthorizationApprovalToken(
        approvalToken,
        session,
        validation.params,
      )
    ) {
      // Pressed twice, too late, or the brain started again in between: it is
      // approved nowhere, so they are asked again rather than left there.
      asked.delete("approval_token");
      return new Response(null, {
        status: 303,
        headers: {
          location: `/authorize?${asked}`,
          "cache-control": "no-store",
        },
      });
    }
    if (isSignInOnlyRequest(validation.params)) {
      await this.signInApprovals?.remember(
        session.subject,
        validation.params.clientId,
      );
    }

    return this.codeResponse(request, validation.params, issuer, session);
  }

  /**
   * Authorize a request for a subject without a browser: the caller has
   * already decided the subject may use the client. Returns the client's
   * callback carrying the code, as an approval at the authorize page does.
   */
  async authorizeForSubject(
    params: URLSearchParams,
    issuer: string,
    subject: string,
  ): Promise<string> {
    const validation = await this.validateAuthorizationRequest(params, issuer);
    if (!validation.success) throw new Error(validation.error);
    return this.issueCodeRedirect(validation.params, issuer, { subject });
  }

  /** Sends the code to the client, or the person to the login once signed out. */
  private async codeResponse(
    request: Request,
    params: ValidAuthorizationRequest,
    issuer: string,
    session: AuthSessionRecord,
  ): Promise<Response> {
    try {
      return Response.redirect(
        await this.issueCodeRedirect(params, issuer, session),
        302,
      );
    } catch (error) {
      if (error instanceof SessionEndedError) {
        return unauthorizedHtmlResponse(request);
      }
      throw error;
    }
  }

  /** A session's id makes the code depend on that session still standing. */
  private async issueCodeRedirect(
    params: ValidAuthorizationRequest,
    issuer: string,
    { subject, id: sessionId }: { subject: string; id?: string },
  ): Promise<string> {
    const code = await this.authCodeStore.createCode({
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      ...(params.scope ? { scope: params.scope } : {}),
      ...(params.nonce ? { nonce: params.nonce } : {}),
      subject,
      ...(sessionId ? { sessionId } : {}),
    });

    const redirect = new URL(params.redirectUri);
    redirect.searchParams.set("code", code.code);
    if (params.state) {
      redirect.searchParams.set("state", params.state);
    }
    // Who answers, so a client of several cannot take one for another.
    redirect.searchParams.set("iss", normalizeIssuer(issuer));
    return redirect.toString();
  }

  private createAuthorizationApprovalToken(
    session: AuthSessionRecord,
    params: ValidAuthorizationRequest,
  ): string {
    this.pruneExpiredAuthorizationApprovalTokens();
    const token = `oat_${randomUUID()}`;
    this.authorizationApprovalTokens.set(token, {
      token,
      sessionId: session.id,
      clientId: params.clientId,
      clientName: params.clientName,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      ...(params.scope ? { scope: params.scope } : {}),
      ...(params.state ? { state: params.state } : {}),
      ...(params.nonce ? { nonce: params.nonce } : {}),
      expiresAt:
        Math.floor(Date.now() / 1000) +
        AUTHORIZATION_APPROVAL_TOKEN_TTL_SECONDS,
    });
    return token;
  }

  private consumeAuthorizationApprovalToken(
    token: string,
    session: AuthSessionRecord,
    params: ValidAuthorizationRequest,
  ): boolean {
    this.pruneExpiredAuthorizationApprovalTokens();
    const stored = this.authorizationApprovalTokens.get(token);
    if (!stored) return false;

    this.authorizationApprovalTokens.delete(token);
    return (
      stored.sessionId === session.id &&
      stored.clientId === params.clientId &&
      stored.clientName === params.clientName &&
      stored.redirectUri === params.redirectUri &&
      stored.codeChallenge === params.codeChallenge &&
      stored.scope === params.scope &&
      stored.state === params.state &&
      stored.nonce === params.nonce
    );
  }

  private pruneExpiredAuthorizationApprovalTokens(): void {
    const now = Math.floor(Date.now() / 1000);
    for (const [token, stored] of this.authorizationApprovalTokens.entries()) {
      if (stored.expiresAt <= now) {
        this.authorizationApprovalTokens.delete(token);
      }
    }
  }

  private async validateAuthorizationRequest(
    params: URLSearchParams,
    issuer: string,
  ): Promise<
    | {
        success: true;
        params: ValidAuthorizationRequest;
      }
    | { success: false; error: string }
  > {
    const responseType = params.get("response_type");
    const clientId = params.get("client_id");
    const redirectUri = params.get("redirect_uri");
    const codeChallenge = params.get("code_challenge");
    const codeChallengeMethod = params.get("code_challenge_method");
    const requestedScope = params.get("scope") ?? undefined;
    const state = params.get("state") ?? undefined;
    const nonce = params.get("nonce") ?? undefined;

    if (responseType !== "code") {
      return { success: false, error: "Unsupported response_type" };
    }
    if (!clientId) {
      return { success: false, error: "Missing client_id" };
    }
    if (!redirectUri) {
      return { success: false, error: "Missing redirect_uri" };
    }
    if (!codeChallenge) {
      return { success: false, error: "Missing code_challenge" };
    }
    if (codeChallengeMethod !== "S256") {
      return { success: false, error: "Unsupported code_challenge_method" };
    }

    let client;
    try {
      client = await this.resolveAuthorizationClient(clientId, issuer);
    } catch (error) {
      if (error instanceof ClientMetadataDocumentError) {
        return { success: false, error: error.message };
      }
      throw error;
    }
    if (!client) {
      return { success: false, error: "Unknown client_id" };
    }
    const redirectMatches = isClientMetadataDocumentId(clientId)
      ? hasMatchingClientMetadataRedirectUri(client.redirect_uris, redirectUri)
      : hasMatchingRedirectUri(client.redirect_uris, redirectUri);
    if (!redirectMatches) {
      return { success: false, error: "Unregistered redirect_uri" };
    }

    const scope = requestedScope ?? client.scope;

    return {
      success: true,
      params: {
        clientId,
        redirectUri,
        codeChallenge,
        ...(scope ? { scope } : {}),
        ...(state ? { state } : {}),
        ...(nonce ? { nonce } : {}),
        clientName: client.client_name ?? client.client_id,
      },
    };
  }

  private async resolveAuthorizationClient(
    clientId: string,
    issuer: string,
  ): Promise<Awaited<ReturnType<OAuthClientPersistence["getClient"]>>> {
    if (!isClientMetadataDocumentId(clientId)) {
      return this.clientStore.getClient(clientId, issuer);
    }

    const client = await this.clientMetadataDocumentResolver.resolve(clientId);
    return this.clientStore.upsertClientMetadataDocument(client);
  }

  async handleClientRegistration(
    request: Request,
    issuer: string,
    visitorAddress?: string,
  ): Promise<Response> {
    if (!this.consumeClientRegistrationAttempt(visitorAddress)) {
      return jsonResponse(
        {
          error: "temporarily_unavailable",
          error_description: "Client registration rate limit exceeded",
        },
        429,
        { "Retry-After": String(CLIENT_REGISTRATION_RATE_WINDOW_SECONDS) },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return oauthErrorResponse(
        "invalid_client_metadata",
        "Request body must be JSON",
      );
    }

    try {
      const client = await this.clientStore.registerClient(body, issuer);
      return jsonResponse(client, 201);
    } catch (error) {
      if (error instanceof InvalidClientMetadataError) {
        return oauthErrorResponse("invalid_client_metadata", error.message);
      }
      throw error;
    }
  }

  private consumeClientRegistrationAttempt(
    visitorAddress: string | undefined,
  ): boolean {
    const now = Math.floor(Date.now() / 1000);
    const windowStart = now - CLIENT_REGISTRATION_RATE_WINDOW_SECONDS;
    this.globalClientRegistrationAttempts =
      this.globalClientRegistrationAttempts.filter(
        (attemptedAt) => attemptedAt > windowStart,
      );
    if (
      this.globalClientRegistrationAttempts.length >=
      CLIENT_REGISTRATION_GLOBAL_RATE_LIMIT
    ) {
      return false;
    }

    for (const [source, attempts] of this.clientRegistrationAttempts) {
      const activeAttempts = attempts.filter(
        (attemptedAt) => attemptedAt > windowStart,
      );
      if (activeAttempts.length === 0) {
        this.clientRegistrationAttempts.delete(source);
      } else if (activeAttempts.length !== attempts.length) {
        this.clientRegistrationAttempts.set(source, activeAttempts);
      }
    }

    const source = clientRegistrationSource(visitorAddress);
    const attempts = this.clientRegistrationAttempts.get(source) ?? [];
    if (attempts.length >= CLIENT_REGISTRATION_RATE_LIMIT) {
      return false;
    }

    attempts.push(now);
    this.clientRegistrationAttempts.set(source, attempts);
    this.globalClientRegistrationAttempts.push(now);
    return true;
  }

  async startClientMaintenance(): Promise<void> {
    if (this.clientMaintenanceStopPromise) {
      await this.clientMaintenanceStopPromise;
      this.clientMaintenanceStopPromise = undefined;
    }

    const pruneStaleClients =
      this.clientStore.pruneStaleUnconsentedClients?.bind(this.clientStore);
    if (!pruneStaleClients) return;

    this.clientMaintenanceSupervisor ??= new OAuthClientMaintenanceSupervisor(
      this.clientMaintenanceIntervalMs,
      (now) =>
        this.runClientMaintenance(async () => {
          await pruneStaleClients(
            Math.floor(now / 1000) - UNCONSENTED_CLIENT_RETENTION_SECONDS,
          );
        }),
      {
        ...(this.clientMaintenanceClock
          ? { clock: this.clientMaintenanceClock }
          : {}),
        onError: this.onClientMaintenanceError,
      },
    );
    await this.clientMaintenanceSupervisor.start();
  }

  stopClientMaintenance(): Promise<void> {
    if (this.clientMaintenanceStopPromise) {
      return this.clientMaintenanceStopPromise;
    }
    const supervisor = this.clientMaintenanceSupervisor;
    if (!supervisor) return Promise.resolve();

    this.clientMaintenanceStopPromise = supervisor.close().then(() => {
      if (this.clientMaintenanceSupervisor === supervisor) {
        this.clientMaintenanceSupervisor = undefined;
      }
    });
    return this.clientMaintenanceStopPromise;
  }

  async handleTokenRequest(
    request: Request,
    issuer: string,
  ): Promise<Response> {
    const body = await parseRequestBody(request);
    const grantType = body.get("grant_type");
    const clientAuth = parseClientAuth(request, body);
    const clientId = clientAuth.clientId ?? body.get("client_id");

    if (clientAuth.error) {
      return oauthErrorResponse("invalid_client", clientAuth.error);
    }
    if (!clientId) {
      return oauthErrorResponse("invalid_request", "client_id is required");
    }

    const clientError = await this.clientStore.validateClientCredentials(
      clientId,
      clientAuth.clientSecret,
      issuer,
    );
    if (clientError) {
      return oauthErrorResponse("invalid_client", clientError);
    }

    if (grantType === "authorization_code") {
      return this.handleAuthorizationCodeGrant(body, clientId, issuer);
    }

    if (grantType === "refresh_token") {
      return this.handleRefreshTokenGrant(body, clientId, issuer);
    }

    return oauthErrorResponse(
      "unsupported_grant_type",
      "Only authorization_code and refresh_token are supported",
    );
  }

  private async handleAuthorizationCodeGrant(
    body: URLSearchParams,
    clientId: string,
    issuer: string,
  ): Promise<Response> {
    const code = body.get("code");
    const redirectUri = body.get("redirect_uri");
    const codeVerifier = body.get("code_verifier");

    if (!code || !redirectUri || !codeVerifier) {
      return oauthErrorResponse(
        "invalid_request",
        "code, redirect_uri, and code_verifier are required",
      );
    }

    const client = await this.clientStore.getClient(clientId, issuer);
    const redirectMatches = client
      ? isClientMetadataDocumentId(clientId)
        ? hasMatchingClientMetadataRedirectUri(
            client.redirect_uris,
            redirectUri,
          )
        : hasMatchingRedirectUri(client.redirect_uris, redirectUri)
      : false;
    if (!client || !redirectMatches) {
      return oauthErrorResponse("invalid_grant", "Unregistered redirect_uri");
    }

    try {
      const consumed = await this.authCodeStore.consumeCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      });
      await this.onCodeRedeemed?.({ clientId, subject: consumed.subject });
      return await this.createTokenResponse({
        issuer,
        clientId,
        subject: consumed.subject,
        ...(consumed.scope ? { scope: consumed.scope } : {}),
        ...(consumed.nonce ? { nonce: consumed.nonce } : {}),
        redeemedCode: code,
      });
    } catch (error) {
      if (error instanceof InvalidGrantError) {
        return oauthErrorResponse("invalid_grant", error.message);
      }
      throw error;
    }
  }

  private async handleRefreshTokenGrant(
    body: URLSearchParams,
    clientId: string,
    issuer: string,
  ): Promise<Response> {
    const refreshToken = body.get("refresh_token");
    if (!refreshToken) {
      return oauthErrorResponse("invalid_request", "refresh_token is required");
    }

    try {
      const rotated = await this.refreshTokenStore.rotateToken(
        refreshToken,
        clientId,
      );
      return await this.createTokenResponse({
        issuer,
        clientId,
        subject: rotated.consumed.subject,
        ...(rotated.consumed.scope ? { scope: rotated.consumed.scope } : {}),
        refreshToken: rotated.replacement.token,
      });
    } catch (error) {
      if (error instanceof InvalidRefreshTokenError) {
        return oauthErrorResponse("invalid_grant", error.message);
      }
      throw error;
    }
  }

  private async createTokenResponse(options: {
    issuer: string;
    clientId: string;
    subject: string;
    scope?: string;
    nonce?: string;
    refreshToken?: string;
    redeemedCode?: string;
  }): Promise<Response> {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresIn = 15 * 60;
    const refreshToken =
      options.refreshToken ??
      (
        await this.refreshTokenStore.issueToken({
          clientId: options.clientId,
          subject: options.subject,
          ...(options.scope ? { scope: options.scope } : {}),
          ...(options.redeemedCode
            ? { redeemedCode: options.redeemedCode }
            : {}),
        })
      ).token;
    const accessToken = await signJwt(await this.keyStore.getPrivateJwk(), {
      iss: options.issuer,
      sub: options.subject,
      aud: options.clientId,
      iat: issuedAt,
      exp: issuedAt + expiresIn,
      [CONNECTION_CLAIM]: hashToken(refreshToken),
      ...(options.scope ? { scope: options.scope } : {}),
    });

    const idToken = hasScope(options.scope, "openid")
      ? await signJwt(await this.keyStore.getPrivateJwk(), {
          iss: options.issuer,
          sub: options.subject,
          aud: options.clientId,
          iat: issuedAt,
          exp: issuedAt + expiresIn,
          ...(options.nonce ? { nonce: options.nonce } : {}),
          ...profileClaims(
            await this.resolveProfile(options.subject),
            options.scope,
          ),
        })
      : undefined;

    return jsonResponse({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      ...(options.scope ? { scope: options.scope } : {}),
      refresh_token: refreshToken,
      ...(idToken ? { id_token: idToken } : {}),
    });
  }

  /** OpenID Connect UserInfo: the profile behind an `openid` access token. */
  async handleUserinfoRequest(
    request: Request,
    issuer: string,
  ): Promise<Response> {
    const token = getBearerToken(request);
    if (!token) {
      return bearerError(401, "invalid_token", "A bearer token is required");
    }

    let verified;
    try {
      verified = await verifyLiveAccessToken(
        token,
        await this.getJwks(),
        this.refreshTokenStore,
        { issuer },
      );
    } catch {
      // Any verification failure is the caller's token, not a server fault.
      return bearerError(401, "invalid_token", "The access token is invalid");
    }
    if (!verified) {
      return bearerError(401, "invalid_token", "The access token was revoked");
    }
    if (!verified.scope.includes("openid")) {
      return bearerError(
        403,
        "insufficient_scope",
        "The access token was issued without openid",
      );
    }

    const profile = await this.resolveProfile(verified.subject);
    if (!profile) {
      return bearerError(401, "invalid_token", "The account is not active");
    }
    return jsonResponse({
      sub: verified.subject,
      ...profileClaims(profile, verified.scope.join(" ")),
    });
  }

  async handleRevokeRequest(
    request: Request,
    issuer: string,
  ): Promise<Response> {
    const body = await parseRequestBody(request);
    const clientAuth = parseClientAuth(request, body);
    const clientId = clientAuth.clientId ?? body.get("client_id") ?? undefined;
    const token = body.get("token");

    if (clientAuth.error) {
      return oauthErrorResponse("invalid_client", clientAuth.error);
    }
    if (!token) {
      return oauthErrorResponse("invalid_request", "token is required");
    }
    if (!clientId) {
      return oauthErrorResponse("invalid_request", "client_id is required");
    }

    const clientError = await this.clientStore.validateClientCredentials(
      clientId,
      clientAuth.clientSecret,
      issuer,
    );
    if (clientError) {
      return oauthErrorResponse("invalid_client", clientError);
    }

    await this.refreshTokenStore.revokeToken(token, clientId);
    return new Response(null, { status: 200 });
  }
}
