import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoCBOR } from "@simplewebauthn/server/helpers";

const USER_PRESENT_VERIFIED_WITH_CREDENTIAL = 0x45;

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

/** A passkey as a browser would answer these options with, freshly made. */
export async function createPasskey(
  options: Pick<PublicKeyCredentialCreationOptionsJSON, "challenge">,
  origin: string,
): Promise<RegistrationResponseJSON> {
  const { publicKey } = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const point = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  const coseKey = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, point.slice(1, 33)],
      [-3, point.slice(33, 65)],
    ]),
  );
  const credentialId = crypto.getRandomValues(new Uint8Array(16));
  const relyingParty = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(new URL(origin).hostname),
  );
  const authData = Uint8Array.from([
    ...new Uint8Array(relyingParty),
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
  const id = base64Url(credentialId);
  return {
    id,
    rawId: id,
    type: "public-key",
    clientExtensionResults: {},
    response: {
      clientDataJSON: base64Url(
        new TextEncoder().encode(
          JSON.stringify({
            type: "webauthn.create",
            challenge: options.challenge,
            origin,
          }),
        ),
      ),
      attestationObject: base64Url(attestationObject),
    },
  };
}
