import { describe, expect, it } from "bun:test";
import type {
  CreateAuthSessionOptions,
  CreateAuthSessionResult,
} from "../src/session-store";
import {
  WebAuthnEndpoints,
  type EndpointPasskeys,
  type EndpointSessions,
  type EndpointSetupFlow,
  type WebAuthnEndpointsOptions,
} from "../src/webauthn-endpoints";
import type { RegistrationVerifyResult } from "../src/passkey-service";
import { TargetedSetupError } from "../src/targeted-setup-service";

/** A new passkey of this person, verified and not stored yet. */
function verifiedPasskey(subject: string): RegistrationVerifyResult {
  return {
    verified: true,
    subject,
    passkey: {
      id: "cred-id",
      userId: subject,
      publicKey: "public-key",
      counter: 0,
      credentialBackedUp: false,
    },
  };
}

/**
 * Well-formed credential envelopes.
 *
 * The endpoints validate the posted body before handing it to the passkey
 * service, so these tests — which exercise session binding and audit
 * behaviour, not credential parsing — must post something a browser could
 * actually have produced.
 */
const registrationCredential = JSON.stringify({
  id: "cred-id",
  rawId: "cred-id",
  type: "public-key",
  clientExtensionResults: {},
  response: {
    clientDataJSON: "client-data",
    attestationObject: "attestation",
  },
});

const authenticationCredential = JSON.stringify({
  id: "cred-id",
  rawId: "cred-id",
  type: "public-key",
  clientExtensionResults: {},
  response: {
    clientDataJSON: "client-data",
    authenticatorData: "auth-data",
    signature: "signature",
  },
});

/**
 * A passkey surface for one flow.
 *
 * Each test drives a single endpoint, so it supplies the two or three
 * methods that flow calls. The rest throw rather than being quietly absent:
 * if an endpoint ever starts calling one, the test says so instead of
 * passing on a stub that returned undefined.
 */
function passkeys(overrides: Partial<EndpointPasskeys>): EndpointPasskeys {
  const unexpected = (name: string) => (): never => {
    throw new Error(name + " was not expected in this flow");
  };
  return {
    hasCredentials: unexpected("hasCredentials"),
    generateRegistrationOptions: unexpected("generateRegistrationOptions"),
    verifyRegistrationResponse: unexpected("verifyRegistrationResponse"),
    generateAuthenticationOptions: unexpected("generateAuthenticationOptions"),
    verifyAuthenticationResponse: unexpected("verifyAuthenticationResponse"),
    ...overrides,
  };
}

/**
 * A setup-flow surface for one flow, for the same reason as {@link passkeys}:
 * each test supplies what its endpoint calls, and the rest throw if reached.
 */
function setup(overrides: Partial<EndpointSetupFlow>): EndpointSetupFlow {
  const unexpected = (name: string) => (): never => {
    throw new Error(name + " was not expected in this flow");
  };
  return {
    resolveSetupToken: unexpected("resolveSetupToken"),
    hasConflictingAccountSession: unexpected("hasConflictingAccountSession"),
    registerFirstPasskey: unexpected("registerFirstPasskey"),
    isSetUp: unexpected("isSetUp"),
    ...overrides,
  };
}

/** For flows where no passkey sign-in fails. */
const failedSignIns: WebAuthnEndpointsOptions["failedSignIns"] = {
  record: (): never => {
    throw new Error("A failed sign-in was not expected in this flow");
  },
};

describe("WebAuthnEndpoints", () => {
  it("completes targeted invited-user registration before creating a session", async () => {
    const calls: string[] = [];
    const endpoints = new WebAuthnEndpoints({
      failedSignIns,
      passkeyService: passkeys({
        hasCredentials: async () => true,
        verifyRegistrationResponse: async () => verifiedPasskey("usr_invited"),
      }),
      sessionStore: {
        createSession: async (
          subject: string,
          options?: CreateAuthSessionOptions,
        ): Promise<CreateAuthSessionResult> => {
          calls.push(
            `session:${subject}:${options?.userAgent ?? "none"}:secure=${options?.secure}`,
          );
          return {
            subject,
            cookie: "__Host-brains_auth_session=session-token",
            expiresAt: Date.now() + 60_000,
          };
        },
      } satisfies EndpointSessions,
      setupFlow: setup({
        resolveSetupToken: async () => ({
          token: "setup-token",
          targetUserId: "usr_invited",
          deliveryClaimId: "aid_email",
        }),
        hasConflictingAccountSession: async () => false,
      }),
      registrationUserProvider: async (): Promise<{
        subject: string;
        userName: string;
        userDisplayName: string;
      }> => ({
        subject: "usr_invited",
        userName: "Mira",
        userDisplayName: "Mira",
      }),
      validateTargetedRegistration: async (setup): Promise<void> => {
        calls.push(`validate:${setup.targetUserId}:${setup.deliveryClaimId}`);
      },
      completeTargetedRegistration: async (setup, passkey): Promise<void> => {
        calls.push(
          `complete:${setup.targetUserId}:${setup.deliveryClaimId}:${passkey.id}`,
        );
      },
    });

    const response = await endpoints.handleRegistrationVerify(
      new Request(
        "https://brain.example.com/webauthn/register/verify?setup_token=setup-token",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "Firefox/133.0",
          },
          body: registrationCredential,
        },
      ),
    );

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      "validate:usr_invited:aid_email",
      "complete:usr_invited:aid_email:cred-id",
      "session:usr_invited:Firefox/133.0:secure=true",
    ]);
  });

  for (const [reason, description] of [
    [
      "delivery-unconfirmed",
      "This setup link has not been confirmed as delivered; ask an admin to confirm it",
    ],
    ["token-invalid", "Invalid setup token"],
    [
      "delivery-identity-unavailable",
      "This setup link's delivery address is no longer valid; ask an admin for a new link",
    ],
  ] as const) {
    it(`says why a targeted setup link cannot register a passkey: ${reason}`, async () => {
      const endpoints = new WebAuthnEndpoints({
        failedSignIns,
        passkeyService: passkeys({ hasCredentials: async () => true }),
        sessionStore: {
          createSession: async (): Promise<CreateAuthSessionResult> => {
            throw new Error("No session for a refused setup");
          },
        } satisfies EndpointSessions,
        setupFlow: setup({
          resolveSetupToken: async () => ({
            token: "setup-token",
            targetUserId: "usr_invited",
            deliveryClaimId: "aid_email",
          }),
          hasConflictingAccountSession: async () => false,
        }),
        registrationUserProvider: async (): Promise<{
          subject: string;
          userName: string;
          userDisplayName: string;
        }> => ({
          subject: "usr_invited",
          userName: "Mira",
          userDisplayName: "Mira",
        }),
        validateTargetedRegistration: async (): Promise<never> => {
          throw new TargetedSetupError(reason, "internal detail");
        },
        completeTargetedRegistration: async (): Promise<void> => {},
        recordAuditEvent: async (): Promise<void> => {},
      });

      const options = await endpoints.handleRegistrationOptions(
        new Request(
          "https://brain.example.com/webauthn/register/options?setup_token=setup-token",
          { method: "POST" },
        ),
      );
      expect(options.status).toBe(400);
      expect(await options.json()).toEqual({
        error: "access_denied",
        error_description: description,
      });

      const response = await endpoints.handleRegistrationVerify(
        new Request(
          "https://brain.example.com/webauthn/register/verify?setup_token=setup-token",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: registrationCredential,
          },
        ),
      );

      expect(await response.json()).toEqual({
        error: "access_denied",
        error_description: description,
      });
    });
  }

  it("rejects a suspended or mismatched delivery before persisting a passkey", async () => {
    const calls: string[] = [];
    const endpoints = new WebAuthnEndpoints({
      failedSignIns,
      passkeyService: passkeys({
        hasCredentials: async () => true,
        verifyRegistrationResponse: async () => {
          calls.push("verify");
          return verifiedPasskey("usr_invited");
        },
      }),
      sessionStore: {
        createSession: async (): Promise<CreateAuthSessionResult> => ({
          subject: "usr_invited",
          cookie: "__Host-brains_auth_session=session-token",
          expiresAt: Date.now() + 60_000,
        }),
      } satisfies EndpointSessions,
      setupFlow: setup({
        resolveSetupToken: async () => ({
          token: "setup-token",
          targetUserId: "usr_invited",
          deliveryClaimId: "aid_wrong_person",
        }),
        hasConflictingAccountSession: async () => false,
      }),
      registrationUserProvider: async (): Promise<{
        subject: string;
        userName: string;
        userDisplayName: string;
      }> => ({
        subject: "usr_invited",
        userName: "Mira",
        userDisplayName: "Mira",
      }),
      validateTargetedRegistration: async (): Promise<never> => {
        calls.push("validate");
        throw new Error("Passkey registration user is unavailable");
      },
      completeTargetedRegistration: async (): Promise<void> => {
        calls.push("complete");
      },
      recordAuditEvent: async (event): Promise<void> => {
        calls.push(`audit:${event.action}:${event.targetId}`);
      },
    });

    const response = await endpoints.handleRegistrationVerify(
      new Request(
        "https://brain.example.com/webauthn/register/verify?setup_token=setup-token",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: registrationCredential,
        },
      ),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "access_denied",
      error_description: "Passkey registration user is unavailable",
    });
    expect(calls).toEqual([
      "validate",
      "audit:auth.passkey.registration_failed:usr_invited",
    ]);
  });

  it("binds the authenticated session to the verified passkey subject", async () => {
    const calls: string[] = [];
    const endpoints = new WebAuthnEndpoints({
      failedSignIns,
      passkeyService: passkeys({
        hasCredentials: async () => true,
        verifyAuthenticationResponse: async () => ({
          verified: true,
          subject: "usr_member",
        }),
      }),
      sessionStore: {
        createSession: async (
          subject: string,
          options?: CreateAuthSessionOptions,
        ): Promise<CreateAuthSessionResult> => {
          calls.push(
            `session:${subject}:${options?.userAgent ?? "none"}:secure=${options?.secure}`,
          );
          return {
            subject,
            cookie: "__Host-brains_auth_session=session-token",
            expiresAt: Date.now() + 60_000,
          };
        },
      } satisfies EndpointSessions,
      setupFlow: setup({}),
      registrationUserProvider: async (): Promise<{
        subject: string;
        userName: string;
        userDisplayName: string;
      }> => ({
        subject: "usr_member",
        userName: "Mira",
        userDisplayName: "Mira",
      }),
      validateTargetedRegistration: async (): Promise<void> => {},
      completeTargetedRegistration: async (): Promise<void> => {},
    });

    const response = await endpoints.handleAuthenticationVerify(
      new Request("https://brain.example.com/webauthn/authenticate/verify", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "Firefox/133.0",
        },
        body: authenticationCredential,
      }),
    );

    expect(response.status).toBe(200);
    expect(calls).toEqual(["session:usr_member:Firefox/133.0:secure=true"]);
  });

  /**
   * Both registration endpoints sit behind the same setup gate. Each case
   * leaves out the setup-flow methods it must not reach, so a gate that
   * checked in a different order would fail on the throwing stub.
   */
  describe("registration setup gate", () => {
    const bootstrapSetup = {
      token: "setup-token",
      targetUserId: null,
      deliveryClaimId: null,
    };
    const targetedSetup = {
      token: "setup-token",
      targetUserId: "usr_invited",
      deliveryClaimId: "aid_email",
    };

    function gatedEndpoints(gate: {
      hasCredentials: boolean;
      setup: typeof bootstrapSetup | typeof targetedSetup | undefined;
      conflictingSession?: boolean;
    }): WebAuthnEndpoints {
      return new WebAuthnEndpoints({
        failedSignIns,
        passkeyService: passkeys({
          generateRegistrationOptions: async () => ({
            rp: { name: "Brain" },
            user: { id: "user-id", name: "Mira", displayName: "Mira" },
            challenge: "challenge",
            pubKeyCredParams: [],
          }),
          verifyRegistrationResponse: async () =>
            verifiedPasskey(gate.setup?.targetUserId ?? "usr_anchor"),
        }),
        sessionStore: {
          createSession: async (
            subject: string,
          ): Promise<CreateAuthSessionResult> => ({
            subject,
            cookie: "__Host-brains_auth_session=session-token",
            expiresAt: Date.now() + 60_000,
          }),
        } satisfies EndpointSessions,
        setupFlow: setup({
          isSetUp: async () => gate.hasCredentials,
          resolveSetupToken: async () => gate.setup,
          ...(gate.conflictingSession !== undefined && {
            hasConflictingAccountSession: async () =>
              gate.conflictingSession === true,
          }),
          registerFirstPasskey: async () => true,
        }),
        registrationUserProvider: async (): Promise<{
          subject: string;
          userName: string;
          userDisplayName: string;
        }> => ({
          subject: gate.setup?.targetUserId ?? "usr_anchor",
          userName: "Mira",
          userDisplayName: "Mira",
        }),
        validateTargetedRegistration: async (): Promise<void> => {},
        completeTargetedRegistration: async (): Promise<void> => {},
        recordAuditEvent: async (): Promise<void> => {},
      });
    }

    const refusals = [
      {
        name: "no setup token once a passkey exists",
        gate: { hasCredentials: true, setup: undefined },
        description: "Passkey setup already completed",
      },
      {
        name: "a bootstrap setup token once a passkey exists",
        gate: { hasCredentials: true, setup: bootstrapSetup },
        description: "Passkey setup already completed",
      },
      {
        name: "no setup token before any passkey exists",
        gate: { hasCredentials: false, setup: undefined },
        description: "Invalid setup token",
      },
      {
        name: "a setup token used while signed in as another account",
        gate: {
          hasCredentials: true,
          setup: targetedSetup,
          conflictingSession: true,
        },
        description: "Sign out before using a setup link for another account",
      },
    ];
    const admissions = [
      {
        name: "a bootstrap setup token before any passkey exists",
        gate: {
          hasCredentials: false,
          setup: bootstrapSetup,
          conflictingSession: false,
        },
      },
      {
        name: "a targeted setup token once a passkey exists",
        gate: {
          hasCredentials: true,
          setup: targetedSetup,
          conflictingSession: false,
        },
      },
    ];

    for (const endpoint of ["options", "verify"] as const) {
      const handle = (
        endpoints: WebAuthnEndpoints,
        request: Request,
      ): Promise<Response> =>
        endpoint === "options"
          ? endpoints.handleRegistrationOptions(request)
          : endpoints.handleRegistrationVerify(request);
      const request = (): Request =>
        new Request(
          `https://brain.example.com/webauthn/register/${endpoint}?setup_token=setup-token`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: registrationCredential,
          },
        );

      for (const { name, gate, description } of refusals) {
        it(`${endpoint} refuses ${name}`, async () => {
          const response = await handle(gatedEndpoints(gate), request());

          expect(response.status).toBe(400);
          expect(await response.json()).toEqual({
            error: "access_denied",
            error_description: description,
          });
        });
      }

      for (const { name, gate } of admissions) {
        it(`${endpoint} admits ${name}`, async () => {
          const response = await handle(gatedEndpoints(gate), request());

          expect(response.status).toBe(200);
        });
      }
    }
  });
});
