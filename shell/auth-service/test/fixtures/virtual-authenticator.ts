import { generateKeyPairSync, sign } from "node:crypto";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { z } from "@brains/utils/zod";

const USER_PRESENT_VERIFIED_WITH_CREDENTIAL = 0x45;
const USER_PRESENT_VERIFIED = 0x05;

const publicKeySchema = z.object({ x: z.string(), y: z.string() });

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

function relyingParty(origin: string): Promise<Uint8Array> {
  return sha256(new TextEncoder().encode(new URL(origin).hostname));
}

function clientData(
  type: "webauthn.create" | "webauthn.get",
  challenge: string,
  origin: string,
): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(JSON.stringify({ type, challenge, origin }));
}

/** One passkey, kept by the device that made it. */
export interface Authenticator {
  /** Answers the options a brain gives for registering it. */
  register(
    options: Pick<PublicKeyCredentialCreationOptionsJSON, "challenge">,
    origin: string,
  ): Promise<RegistrationResponseJSON>;
  /** Answers the options a brain gives for signing in with it. */
  signIn(
    options: Pick<PublicKeyCredentialRequestOptionsJSON, "challenge">,
    origin: string,
  ): Promise<AuthenticationResponseJSON>;
}

export function createAuthenticator(): Authenticator {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const point = publicKeySchema.parse(publicKey.export({ format: "jwk" }));
  const credentialId = crypto.getRandomValues(new Uint8Array(16));
  const id = base64Url(credentialId);
  const envelope = {
    id,
    rawId: id,
    type: "public-key",
    clientExtensionResults: {},
  } as const;

  return {
    register: async (
      { challenge },
      origin,
    ): Promise<RegistrationResponseJSON> => {
      const coseKey = isoCBOR.encode(
        new Map<number, number | Uint8Array>([
          [1, 2],
          [3, -7],
          [-1, 1],
          [-2, new Uint8Array(Buffer.from(point.x, "base64url"))],
          [-3, new Uint8Array(Buffer.from(point.y, "base64url"))],
        ]),
      );
      const authData = Uint8Array.from([
        ...(await relyingParty(origin)),
        USER_PRESENT_VERIFIED_WITH_CREDENTIAL,
        ...[0, 0, 0, 0],
        ...new Uint8Array(16),
        ...[0, credentialId.length],
        ...credentialId,
        ...coseKey,
      ]);
      const attestationObject = isoCBOR.encode(
        new Map<string, string | Uint8Array | Map<string, never>>([
          ["fmt", "none"],
          ["attStmt", new Map<string, never>()],
          ["authData", authData],
        ]),
      );
      return {
        ...envelope,
        response: {
          clientDataJSON: base64Url(
            clientData("webauthn.create", challenge, origin),
          ),
          attestationObject: base64Url(attestationObject),
        },
      };
    },
    signIn: async (
      { challenge },
      origin,
    ): Promise<AuthenticationResponseJSON> => {
      const clientDataJSON = clientData("webauthn.get", challenge, origin);
      const authenticatorData = Uint8Array.from([
        ...(await relyingParty(origin)),
        USER_PRESENT_VERIFIED,
        ...[0, 0, 0, 0],
      ]);
      const signed = Buffer.concat([
        authenticatorData,
        await sha256(clientDataJSON),
      ]);
      return {
        ...envelope,
        response: {
          clientDataJSON: base64Url(clientDataJSON),
          authenticatorData: base64Url(authenticatorData),
          signature: base64Url(sign("sha256", signed, privateKey)),
        },
      };
    },
  };
}

/** A passkey as a browser would answer these options with, freshly made. */
export function createPasskey(
  options: Pick<PublicKeyCredentialCreationOptionsJSON, "challenge">,
  origin: string,
): Promise<RegistrationResponseJSON> {
  return createAuthenticator().register(options, origin);
}
