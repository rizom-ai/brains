import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  type WebAuthnCredential,
} from "@simplewebauthn/server";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { bytesToBase64Url } from "./base64url";
import {
  RuntimePasskeyStore,
  type AddPasskeyInput,
  type StoredPasskey,
} from "./credential-store";
import { AuthKeyStore } from "./key-store";
import type { AuthRuntimeDatabase } from "./runtime-db";
import { SignInChallenges } from "./sign-in-challenge";

const DEFAULT_USER_NAME = "Anchor";
const DEFAULT_RP_NAME = "Brain";

const clientDataSchema = z.looseObject({
  challenge: z.string().optional(),
});

export interface PasskeyServiceOptions {
  runtimeDatabase: AuthRuntimeDatabase;
  keyStore?: Pick<AuthKeyStore, "getPrivateJwk">;
  rpName?: string;
  logger?: Logger;
}

export interface WebAuthnRequestContext {
  origin: string;
  rpID: string;
}

export interface PasskeyRegistrationUser {
  subject: string;
  userName?: string;
  userDisplayName?: string;
}

/** A verified passkey is not stored yet: that belongs to what it completes. */
export type RegistrationVerifyResult =
  | { verified: true; subject: string; passkey: AddPasskeyInput }
  | { verified: false };

export type AuthenticationVerifyResult =
  { verified: true; subject: string } | { verified: false };

export class PasskeyService {
  private readonly store: RuntimePasskeyStore;
  private readonly signInChallenges: SignInChallenges;
  private readonly rpName: string;
  private readonly logger: Logger | undefined;

  constructor(options: PasskeyServiceOptions) {
    this.store = new RuntimePasskeyStore(options.runtimeDatabase);
    this.signInChallenges = new SignInChallenges(
      options.keyStore ?? new AuthKeyStore(options.runtimeDatabase),
    );
    this.rpName = options.rpName ?? DEFAULT_RP_NAME;
    this.logger = options.logger;
  }

  async hasCredentials(): Promise<boolean> {
    return this.store.hasCredentials();
  }

  async generateRegistrationOptions(
    context: WebAuthnRequestContext,
    user: PasskeyRegistrationUser,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const existingCredentials = await this.store.listCredentials(user.subject);
    const userName = user.userName ?? DEFAULT_USER_NAME;
    const userDisplayName = user.userDisplayName ?? userName;
    const options = await generateRegistrationOptions({
      rpName: this.rpName,
      rpID: context.rpID,
      userName,
      userDisplayName,
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      excludeCredentials: existingCredentials.map((credential) => ({
        id: credential.id,
        ...(credential.transports ? { transports: credential.transports } : {}),
      })),
    });

    await this.store.saveRegistrationChallenge(options.challenge, user.subject);
    return options;
  }

  async verifyRegistrationResponse(
    response: RegistrationResponseJSON,
    context: WebAuthnRequestContext,
    expectedSubject?: string,
  ): Promise<RegistrationVerifyResult> {
    const challenge = response.response.clientDataJSON
      ? getChallengeFromClientData(response.response.clientDataJSON)
      : undefined;
    if (!challenge) {
      return { verified: false };
    }

    const storedChallenge =
      await this.store.consumeRegistrationChallenge(challenge);
    const subject = storedChallenge?.userId;
    if (
      subject === undefined ||
      (expectedSubject !== undefined && subject !== expectedSubject)
    ) {
      return { verified: false };
    }

    // The library answers false for a wrong signature only. It throws for
    // everything else that is wrong: another origin, or data it cannot read.
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: context.origin,
      expectedRPID: context.rpID,
      requireUserVerification: true,
    }).catch((error: unknown) => {
      this.logger?.warn("Passkey registration refused", {
        reason: getErrorMessage(error),
      });
      return { verified: false } as const;
    });

    if (!result.verified) {
      return { verified: false };
    }

    const credential = result.registrationInfo.credential;
    this.logger?.info("Verified new passkey credential", {
      credentialId: credential.id,
    });
    return {
      verified: true,
      subject,
      passkey: {
        id: credential.id,
        userId: subject,
        publicKey: bytesToBase64Url(credential.publicKey),
        counter: credential.counter,
        ...(credential.transports ? { transports: credential.transports } : {}),
        credentialDeviceType: result.registrationInfo.credentialDeviceType,
        credentialBackedUp: result.registrationInfo.credentialBackedUp,
      },
    };
  }

  /** Stores a verified passkey for someone who can already sign in. */
  addPasskey(passkey: AddPasskeyInput): Promise<void> {
    return this.store.addCredential(passkey);
  }

  async listCredentials(): Promise<StoredPasskey[]> {
    return this.store.listCredentials();
  }

  async generateAuthenticationOptions(
    context: WebAuthnRequestContext,
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    return generateAuthenticationOptions({
      rpID: context.rpID,
      challenge: await this.signInChallenges.issue(),
      userVerification: "required",
      // Local brains share a relying party even on different ports. Limit the
      // picker there without listing credential IDs on a public login page.
      ...(context.rpID === "localhost"
        ? {
            allowCredentials: (await this.store.listCredentials()).map(
              ({ id }) => ({ id }),
            ),
          }
        : {}),
    });
  }

  async verifyAuthenticationResponse(
    response: AuthenticationResponseJSON,
    context: WebAuthnRequestContext,
  ): Promise<AuthenticationVerifyResult> {
    const challenge = response.response.clientDataJSON
      ? getChallengeFromClientData(response.response.clientDataJSON)
      : undefined;
    if (!challenge) {
      return { verified: false };
    }

    const expiresAt = await this.signInChallenges.expiresAt(challenge);
    if (expiresAt === undefined) {
      return { verified: false };
    }

    const credential = await this.store.getCredential(response.id);
    if (!credential) {
      return { verified: false };
    }

    // The library answers false for a wrong signature only. It throws for
    // everything else that is wrong: another origin, or data it cannot read.
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: context.origin,
      expectedRPID: context.rpID,
      credential: toWebAuthnCredential(credential),
      requireUserVerification: true,
    }).catch((error: unknown) => {
      this.logger?.warn("Passkey sign-in refused", {
        reason: getErrorMessage(error),
      });
      return { verified: false } as const;
    });

    if (!result.verified) {
      return { verified: false };
    }

    // Only an answer that is right uses its challenge up, and is written down.
    if (!(await this.store.useSignInChallenge(challenge, expiresAt))) {
      return { verified: false };
    }

    await this.store.updateCredentialCounter(
      result.authenticationInfo.credentialID,
      result.authenticationInfo.newCounter,
    );
    return { verified: true, subject: credential.userId };
  }
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const buffer = Buffer.from(value, "base64url");
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  );
  return new Uint8Array(arrayBuffer);
}

function toWebAuthnCredential(credential: StoredPasskey): WebAuthnCredential {
  return {
    id: credential.id,
    publicKey: base64UrlToBytes(credential.publicKey),
    counter: credential.counter,
    ...(credential.transports ? { transports: credential.transports } : {}),
  };
}

function getChallengeFromClientData(
  clientDataJSON: string,
): string | undefined {
  try {
    return clientDataSchema.parse(
      JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")),
    ).challenge;
  } catch {
    return undefined;
  }
}
