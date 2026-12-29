import type {
  AuthAccountAppPasswordSecret,
  AuthAccountMutation,
  AuthAccountPluginSettingsMutation,
  AuthAccountSnapshot,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { isRecord } from "@brains/utils/is-record";
import type { FetchLike } from "@brains/utils/fetch-like";
import { jsonWrite } from "../api-request";

export interface AccountMutationResponse {
  account?: AuthAccountSnapshot;
  /** Present once, in the answer to creating an app password. */
  appPassword?: AuthAccountAppPasswordSecret;
  revoked?: { sessions: number; refreshTokens?: number };
  signedOut?: boolean;
}

interface RegistrationOptionsJSON {
  challenge: string;
  rp: PublicKeyCredentialRpEntity;
  user: Omit<PublicKeyCredentialUserEntity, "id"> & { id: string };
  pubKeyCredParams: PublicKeyCredentialParameters[];
  timeout?: number;
  excludeCredentials?: Array<
    Omit<PublicKeyCredentialDescriptor, "id"> & { id: string }
  >;
  authenticatorSelection?: AuthenticatorSelectionCriteria;
  attestation?: AttestationConveyancePreference;
  extensions?: AuthenticationExtensionsClientInputs;
}

const rawAccountSnapshotSchema = z.object({
  displayName: z.string(),
  role: z.enum(["admin", "trusted", "public"]),
  profileEntityId: z.string().optional(),
  passkeys: z.array(
    z.object({
      id: z.string(),
      name: z.string().optional(),
      transports: z.array(z.string()).optional(),
      credentialDeviceType: z.string().optional(),
      credentialBackedUp: z.boolean(),
      createdAt: z.number(),
      updatedAt: z.number(),
    }),
  ),
  appPasswords: z.array(
    z.object({
      id: z.string(),
      username: z.string(),
      label: z.string(),
      access: z.enum(["read", "write"]),
      createdAt: z.number(),
      expiresAt: z.number(),
      lastUsedAt: z.number().optional(),
    }),
  ),
  connectedChannels: z.array(
    z.object({
      type: z.string(),
      label: z.string(),
      verifiedAt: z.number(),
    }),
  ),
  linkedBrains: z.array(
    z.object({
      id: z.string(),
      issuer: z.string(),
      host: z.string(),
      label: z.string(),
      linkedAt: z.number(),
    }),
  ),
  signInApprovals: z.array(
    z.object({
      clientId: z.string(),
      host: z.string(),
      approvedAt: z.number(),
    }),
  ),
  pluginSettings: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().optional(),
      configured: z.boolean(),
      revision: z.number().nullable(),
      fields: z.array(
        z.object({
          name: z.string(),
          label: z.string(),
          control: z.enum(["text", "url", "number", "checkbox"]),
          secret: z.boolean(),
          required: z.boolean(),
          value: z
            .union([z.string(), z.number(), z.boolean(), z.null()])
            .optional(),
          set: z.boolean().optional(),
        }),
      ),
    }),
  ),
  sessions: z.array(
    z.object({
      id: z.string(),
      current: z.boolean(),
      createdAt: z.number(),
      expiresAt: z.number(),
      device: z.string().optional(),
      notificationsOnly: z.boolean().optional(),
    }),
  ),
});

function isAccountSnapshot(value: unknown): value is AuthAccountSnapshot {
  return rawAccountSnapshotSchema.safeParse(value).success;
}

const accountSnapshotSchema = z.custom<AuthAccountSnapshot>(isAccountSnapshot, {
  message: "Invalid account response",
});
const accountResponseSchema = z.object({
  account: accountSnapshotSchema,
});

const rawAccountMutationResponseSchema = z.object({
  account: accountSnapshotSchema.optional(),
  appPassword: z
    .object({ username: z.string(), password: z.string() })
    .optional(),
  revoked: z
    .object({
      sessions: z.number(),
      refreshTokens: z.number().optional(),
    })
    .optional(),
  signedOut: z.boolean().optional(),
});

function isAccountMutationResponse(
  value: unknown,
): value is AccountMutationResponse {
  return rawAccountMutationResponseSchema.safeParse(value).success;
}

const accountMutationResponseSchema = z.custom<AccountMutationResponse>(
  isAccountMutationResponse,
  { message: "Invalid account mutation response" },
);

const registrationOptionsSchema = z.custom<RegistrationOptionsJSON>(
  (value) => {
    if (!isRecord(value)) return false;
    return (
      typeof value["challenge"] === "string" &&
      isRecord(value["rp"]) &&
      isRecord(value["user"]) &&
      Array.isArray(value["pubKeyCredParams"])
    );
  },
  { message: "Invalid passkey registration options" },
);

export class AccountApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AccountApiError";
    this.status = status;
  }
}

async function parseResponse<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  if (!response.ok) {
    const description =
      typeof body === "object" &&
      body !== null &&
      "error_description" in body &&
      typeof body.error_description === "string"
        ? body.error_description
        : undefined;
    const error =
      description ??
      (typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "Account request failed");
    throw new AccountApiError(error, response.status);
  }
  return schema.parse(body);
}

function decodeBase64Url(value: string): ArrayBuffer {
  const base64 = value
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
    .buffer;
}

function encodeBase64Url(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function prepareCreationOptions(
  options: RegistrationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  return {
    challenge: decodeBase64Url(options.challenge),
    rp: options.rp,
    user: { ...options.user, id: decodeBase64Url(options.user.id) },
    pubKeyCredParams: options.pubKeyCredParams,
    ...(options.timeout !== undefined ? { timeout: options.timeout } : {}),
    ...(options.excludeCredentials
      ? {
          excludeCredentials: options.excludeCredentials.map((credential) => ({
            ...credential,
            id: decodeBase64Url(credential.id),
          })),
        }
      : {}),
    ...(options.authenticatorSelection
      ? { authenticatorSelection: options.authenticatorSelection }
      : {}),
    ...(options.attestation ? { attestation: options.attestation } : {}),
    ...(options.extensions ? { extensions: options.extensions } : {}),
  };
}

/**
 * The account endpoints, on an injected transport. Production leaves fetch
 * unset and the client uses the global; a test hands in a fake.
 */
export interface AccountClientDeps {
  fetch?: FetchLike | undefined;
}

const globalFetch: FetchLike = (input, init) => fetch(input, init);

export class AccountClient {
  private readonly fetchFn: FetchLike;

  constructor(deps: AccountClientDeps = {}) {
    this.fetchFn = deps.fetch ?? globalFetch;
  }

  /** A JSON write on the account's own credentials. */
  private postJson(path: string, body: unknown): Promise<Response> {
    return this.fetchFn(path, jsonWrite(body, { credentials: "same-origin" }));
  }

  async fetchAccount(): Promise<AuthAccountSnapshot> {
    const response = await parseResponse(
      await this.fetchFn("/auth/account", {
        credentials: "same-origin",
        cache: "no-store",
      }),
      accountResponseSchema,
    );
    return response.account;
  }

  async mutatePluginSettings(
    mutation: AuthAccountPluginSettingsMutation,
  ): Promise<AuthAccountSnapshot> {
    const response = await parseResponse(
      await this.postJson("/auth/account/plugin-settings", mutation),
      accountResponseSchema,
    );
    return response.account;
  }

  async mutateAccount(
    mutation: AuthAccountMutation,
  ): Promise<AccountMutationResponse> {
    return parseResponse(
      await this.postJson("/auth/account/mutations", mutation),
      accountMutationResponseSchema,
    );
  }

  /**
   * Starts linking the brain at a domain: answers where to send the browser,
   * which comes back to returnTo once the other brain signed the person in.
   */
  async startBrainLink(domain: string, returnTo: string): Promise<string> {
    const answer = await parseResponse(
      await this.postJson("/auth/brain-sign-in/start", {
        mode: "link",
        domain,
        returnTo,
      }),
      z.object({ location: z.url() }),
    );
    return answer.location;
  }

  async registerPasskey(): Promise<AuthAccountSnapshot> {
    const options = await parseResponse(
      await this.postJson("/auth/account/passkeys/options", {}),
      registrationOptionsSchema,
    );
    const created = await navigator.credentials.create({
      publicKey: prepareCreationOptions(options),
    });
    if (!(created instanceof PublicKeyCredential)) {
      throw new Error("Passkey registration was cancelled");
    }
    if (!(created.response instanceof AuthenticatorAttestationResponse)) {
      throw new Error("Authenticator returned an invalid passkey response");
    }
    const response = created.response;
    const payload = {
      id: created.id,
      rawId: encodeBase64Url(created.rawId),
      type: created.type,
      ...(created.authenticatorAttachment
        ? { authenticatorAttachment: created.authenticatorAttachment }
        : {}),
      clientExtensionResults: created.getClientExtensionResults(),
      response: {
        clientDataJSON: encodeBase64Url(response.clientDataJSON),
        attestationObject: encodeBase64Url(response.attestationObject),
        transports:
          typeof response.getTransports === "function"
            ? response.getTransports()
            : [],
      },
    };
    const result = await parseResponse(
      await this.postJson("/auth/account/passkeys/verify", payload),
      accountResponseSchema.extend({ verified: z.literal(true) }),
    );
    return result.account;
  }
}
