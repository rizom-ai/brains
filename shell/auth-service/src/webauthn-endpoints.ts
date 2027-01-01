import { targetedSetupFailureDescription } from "./targeted-setup-service";
import {
  authenticationResponseSchema,
  registrationResponseSchema,
} from "./webauthn-request-schemas";
import type { AddPasskeyInput } from "./credential-store";
import type {
  PasskeyRegistrationUser,
  PasskeyService,
} from "./passkey-service";
import type { AuthSessionPersistence } from "./session-store";
import type { ResolvedSetupToken, SetupFlow } from "./setup-flow";
import {
  FAILED_SIGN_IN_RETRY_AFTER_SECONDS,
  type FailedSignIns,
} from "./failed-sign-ins";
import { webAuthnRequestContext } from "./issuer";
import { isSecureRequest } from "./secure-request";
import {
  jsonResponse,
  oauthErrorResponse,
  readJsonRequest,
} from "./http-responses";

/** The passkey operations these endpoints drive. */
export type EndpointPasskeys = Pick<
  PasskeyService,
  | "hasCredentials"
  | "generateRegistrationOptions"
  | "verifyRegistrationResponse"
  | "generateAuthenticationOptions"
  | "verifyAuthenticationResponse"
>;

/** The one session operation these endpoints perform. */
export type EndpointSessions = Pick<AuthSessionPersistence, "createSession">;

/** The setup-token operations these endpoints perform. */
export type EndpointSetupFlow = Pick<
  SetupFlow,
  | "resolveSetupToken"
  | "hasConflictingAccountSession"
  | "registerFirstPasskey"
  | "isSetUp"
>;

export interface WebAuthnEndpointsOptions {
  passkeyService: EndpointPasskeys;
  sessionStore: EndpointSessions;
  setupFlow: EndpointSetupFlow;
  registrationUserProvider: (
    userId?: string,
  ) => Promise<PasskeyRegistrationUser>;
  validateTargetedRegistration?: (
    setup: ResolvedSetupToken & { targetUserId: string },
  ) => Promise<void>;
  /** Stores the passkey together with the setup it completes. */
  completeTargetedRegistration: (
    setup: ResolvedSetupToken & { targetUserId: string },
    passkey: AddPasskeyInput,
  ) => Promise<void>;
  recordAuditEvent?: (event: {
    action: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  }) => Promise<void>;
  failedSignIns: Pick<FailedSignIns, "record">;
}

/**
 * WebAuthn HTTP endpoints: passkey registration (gated by the one-shot
 * setup token) and passkey authentication, both ending in an authenticated
 * session cookie.
 */
export class WebAuthnEndpoints {
  private readonly passkeyService: EndpointPasskeys;
  private readonly sessionStore: EndpointSessions;
  private readonly setupFlow: EndpointSetupFlow;
  private readonly registrationUserProvider: (
    userId?: string,
  ) => Promise<PasskeyRegistrationUser>;
  private readonly validateTargetedRegistration:
    | ((setup: ResolvedSetupToken & { targetUserId: string }) => Promise<void>)
    | undefined;
  private readonly completeTargetedRegistration: WebAuthnEndpointsOptions["completeTargetedRegistration"];
  private readonly recordAuditEvent:
    | ((event: {
        action: string;
        targetType?: string;
        targetId?: string;
        metadata?: Record<string, unknown>;
      }) => Promise<void>)
    | undefined;
  private readonly failedSignIns: Pick<FailedSignIns, "record">;

  constructor(options: WebAuthnEndpointsOptions) {
    this.passkeyService = options.passkeyService;
    this.sessionStore = options.sessionStore;
    this.setupFlow = options.setupFlow;
    this.registrationUserProvider = options.registrationUserProvider;
    this.validateTargetedRegistration = options.validateTargetedRegistration;
    this.completeTargetedRegistration = options.completeTargetedRegistration;
    this.recordAuditEvent = options.recordAuditEvent;
    this.failedSignIns = options.failedSignIns;
  }

  // The browser may save a passkey as soon as it receives options. Check
  // delivery before that prompt and again on verify in case access changed.
  private async registrationUser(
    setup: ResolvedSetupToken,
  ): Promise<PasskeyRegistrationUser> {
    const user = await this.registrationUserProvider(
      setup.targetUserId ?? undefined,
    );
    if (setup.targetUserId) {
      await this.validateTargetedRegistration?.({
        ...setup,
        targetUserId: setup.targetUserId,
      });
    }
    return user;
  }

  async handleRegistrationOptions(request: Request): Promise<Response> {
    const setup = await this.resolveRegistrationSetup(request);
    if (setup instanceof Response) return setup;

    try {
      const options = await this.passkeyService.generateRegistrationOptions(
        webAuthnRequestContext(request),
        await this.registrationUser(setup),
      );
      return jsonResponse(options);
    } catch (error) {
      return oauthErrorResponse(
        "access_denied",
        targetedSetupFailureDescription(error),
      );
    }
  }

  async handleRegistrationVerify(request: Request): Promise<Response> {
    const setup = await this.resolveRegistrationSetup(request);
    if (setup instanceof Response) return setup;

    if (setup.targetUserId) {
      try {
        await this.registrationUser(setup);
      } catch (error) {
        await this.recordRegistrationFailure(setup.targetUserId);
        return oauthErrorResponse(
          "access_denied",
          targetedSetupFailureDescription(error),
        );
      }
    }

    // A malformed credential body is a failed registration, not a crash: it
    // gets the same response the downstream verification failure produces.
    const credential = registrationResponseSchema.safeParse(
      await request.json(),
    );
    if (!credential.success) {
      await this.recordRegistrationFailure(setup.targetUserId);
      return oauthErrorResponse("access_denied", "Passkey registration failed");
    }

    const result = await this.passkeyService.verifyRegistrationResponse(
      credential.data,
      webAuthnRequestContext(request),
      setup.targetUserId ?? undefined,
    );
    if (
      !result.verified ||
      (setup.targetUserId !== null && result.subject !== setup.targetUserId)
    ) {
      await this.recordRegistrationFailure(setup.targetUserId);
      return oauthErrorResponse("access_denied", "Passkey registration failed");
    }

    if (setup.targetUserId) {
      try {
        await this.completeTargetedRegistration(
          { ...setup, targetUserId: setup.targetUserId },
          result.passkey,
        );
      } catch (error) {
        await this.recordRegistrationFailure(setup.targetUserId);
        return oauthErrorResponse(
          "access_denied",
          targetedSetupFailureDescription(error),
        );
      }
    } else if (
      !(await this.setupFlow.registerFirstPasskey(setup.token, result.passkey))
    ) {
      await this.recordRegistrationFailure(null);
      return oauthErrorResponse("access_denied", "Invalid setup token");
    }
    const session = await this.sessionStore.createSession(result.subject, {
      browserRequest: request,
      secure: isSecureRequest(request),
      userAgent: request.headers.get("user-agent"),
    });
    return jsonResponse({ verified: true }, 200, {
      "Set-Cookie": session.cookie,
    });
  }

  /**
   * The setup gate both registration endpoints sit behind: a setup token is
   * required, and once someone can sign in only a targeted token can add one.
   * Returns the resolved setup, or the refusal to send instead.
   */
  private async resolveRegistrationSetup(
    request: Request,
  ): Promise<ResolvedSetupToken | Response> {
    const setup = await this.setupFlow.resolveSetupToken(request);
    if (setup?.targetUserId == null && (await this.setupFlow.isSetUp())) {
      return oauthErrorResponse(
        "access_denied",
        "Passkey setup already completed",
      );
    }
    if (!setup) {
      return oauthErrorResponse("access_denied", "Invalid setup token");
    }
    if (await this.setupFlow.hasConflictingAccountSession(request, setup)) {
      return oauthErrorResponse(
        "access_denied",
        "Sign out before using a setup link for another account",
      );
    }
    return setup;
  }

  private async recordRegistrationFailure(
    targetUserId: string | null,
  ): Promise<void> {
    await this.recordAuditEvent?.({
      action: "auth.passkey.registration_failed",
      ...(targetUserId ? { targetType: "user", targetId: targetUserId } : {}),
    });
  }

  async handleAuthenticationOptions(request: Request): Promise<Response> {
    if (!(await this.passkeyService.hasCredentials())) {
      return oauthErrorResponse("access_denied", "No passkey registered");
    }

    const options = await this.passkeyService.generateAuthenticationOptions(
      webAuthnRequestContext(request),
    );
    return jsonResponse(options);
  }

  /**
   * The passkey is checked first, whatever failed before: only one that is
   * wrong is counted and can be refused for it.
   */
  async handleAuthenticationVerify(
    request: Request,
    visitorAddress?: string,
  ): Promise<Response> {
    // As in registration: a malformed credential body is a failed
    // authentication, reported the same way rather than thrown.
    const credential = authenticationResponseSchema.safeParse(
      await readJsonRequest(request),
    );
    if (!credential.success) return this.refuseSignIn(visitorAddress);

    const result = await this.passkeyService.verifyAuthenticationResponse(
      credential.data,
      webAuthnRequestContext(request),
    );
    if (!result.verified) return this.refuseSignIn(visitorAddress);

    const session = await this.sessionStore.createSession(result.subject, {
      browserRequest: request,
      secure: isSecureRequest(request),
      userAgent: request.headers.get("user-agent"),
    });
    return jsonResponse({ verified: true }, 200, {
      "Set-Cookie": session.cookie,
    });
  }

  private async refuseSignIn(
    visitorAddress: string | undefined,
  ): Promise<Response> {
    const counted = await this.failedSignIns.record(
      { action: "auth.passkey.authentication_failed" },
      visitorAddress,
    );
    if (counted)
      return oauthErrorResponse(
        "access_denied",
        "Passkey authentication failed",
      );
    return jsonResponse(
      {
        error: "temporarily_unavailable",
        error_description:
          "Passkey authentication failed. Too many sign-ins failed just now, but a passkey saved for this brain still works",
      },
      429,
      { "Retry-After": String(FAILED_SIGN_IN_RETRY_AFTER_SECONDS) },
    );
  }
}
