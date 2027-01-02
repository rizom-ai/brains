import { readFileSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

import { Decrypter, Encrypter, armor } from "age-encryption";
import {
  readLocalEnvValues,
  resolveLocalEnvValue,
  resolveLocalPath,
} from "@brains/deploy-support";
import { fromYaml, toYaml } from "@brains/utils/yaml";
import { objectKeys } from "@brains/utils/object-keys";
import { isNotFoundError } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";

import { extractAgeIdentity } from "./age-key-bootstrap";
import { findUser } from "./reconcile-lib";
import { getErrorMessage } from "@brains/utils/error";
import { fileExists, normalizePath } from "./fs-paths";

const encryptedUserSecretsSchema: z.ZodObject<{
  gitSyncToken: z.ZodOptional<z.ZodString>;
  discordBotToken: z.ZodOptional<z.ZodString>;
  discordPublicKey: z.ZodOptional<z.ZodString>;
  discordApplicationId: z.ZodOptional<z.ZodString>;
  openaiApiKey: z.ZodOptional<z.ZodString>;
  atprotoAppPassword: z.ZodOptional<z.ZodString>;
  resendApiKey: z.ZodOptional<z.ZodString>;
  certificatePem: z.ZodOptional<z.ZodString>;
  privateKeyPem: z.ZodOptional<z.ZodString>;
  brainEncryptionKey: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  gitSyncToken: z.string().min(1).optional(),
  discordBotToken: z.string().min(1).optional(),
  discordPublicKey: z.string().min(1).optional(),
  discordApplicationId: z.string().min(1).optional(),
  openaiApiKey: z.string().min(1).optional(),
  atprotoAppPassword: z.string().min(1).optional(),
  resendApiKey: z.string().min(1).optional(),
  certificatePem: z.string().min(1).optional(),
  privateKeyPem: z.string().min(1).optional(),
  /**
   * The brain's own encryption key, for account settings and the Matrix keys
   * it holds. `secrets:ensure-keys` generates it; nothing here ever replaces
   * it, since data the brain encrypted with it would be lost.
   */
  brainEncryptionKey: z.string().min(32).optional(),
});

export type EncryptedUserSecrets = z.output<typeof encryptedUserSecretsSchema>;

export interface SecretsEncryptOptions {
  env?: NodeJS.ProcessEnv | undefined;
  logger?: ((message: string) => void) | undefined;
  dryRun?: boolean | undefined;
}

export interface SecretsEncryptResult {
  encryptedPath: string;
  plaintextPath: string;
  deletedPlaintext: boolean;
  encryptedKeys: Array<keyof EncryptedUserSecrets>;
  dryRun?: boolean | undefined;
}

export async function encryptPilotSecrets(
  rootDir: string,
  handle: string,
  options: SecretsEncryptOptions = {},
): Promise<SecretsEncryptResult> {
  const { registry, user } = await findUser(rootDir, handle);
  const env = options.env ?? process.env;
  const logger = options.logger ?? console.log;
  const localEnvValues = readLocalEnvValues(rootDir);
  const encryptedPath = join(rootDir, "users", `${handle}.secrets.yaml.age`);
  const plaintextPath = join(rootDir, "users", `${handle}.secrets.yaml`);
  const encryptedDisplayPath = normalizePath(relative(rootDir, encryptedPath));
  const plaintextDisplayPath = normalizePath(relative(rootDir, plaintextPath));
  const plaintextSecrets = readPlaintextUserSecrets(plaintextPath);
  const existingSecrets = await readExistingEncryptedUserSecrets(
    encryptedPath,
    rootDir,
    env,
    localEnvValues,
  );
  const deletedPlaintext = await fileExists(plaintextPath);
  const secretResolutionOptions = {
    sharedOpenaiApiKeySelector: registry.pilot.openaiApiKey,
    sharedGitSyncTokenSelector: registry.pilot.gitSyncToken,
    effectiveOpenaiApiKeySelector: user.effectiveOpenaiApiKey,
    effectiveGitSyncTokenSelector: user.effectiveGitSyncToken,
    discordEnabled: user.discordEnabled,
  };

  let secrets: EncryptedUserSecrets;
  try {
    secrets = buildEncryptedUserSecrets(
      rootDir,
      env,
      localEnvValues,
      plaintextSecrets,
      existingSecrets,
      secretResolutionOptions,
    );
  } catch (error) {
    if (
      !options.dryRun &&
      plaintextSecrets === undefined &&
      error instanceof Error
    ) {
      const templateKeys = listExpectedSecretKeys(secretResolutionOptions);
      if (templateKeys.length > 0) {
        await writePlaintextSecretsTemplate(plaintextPath, templateKeys);
        throw new Error(
          `Missing required secrets for ${handle}. Created ${plaintextDisplayPath}; fill it in and rerun secrets:encrypt. ${error.message}`,
          { cause: error },
        );
      }
    }
    throw error;
  }

  const unused = unusedUserOnlyEnvKeys(
    env,
    localEnvValues,
    plaintextSecrets,
    secrets,
    user.discordEnabled,
  );
  if (unused.length > 0) {
    logger(
      `Not used: ${unused.join(", ")} from your environment or .env.local. Each belongs to one user: to change one, put it in ${plaintextDisplayPath}.`,
    );
  }

  const plaintext = `${toYaml(secrets).trimEnd()}\n`;
  assertPlaintextRoundTrip(plaintext, secrets);
  const encryptedKeys = objectKeys(secrets);

  if (options.dryRun) {
    logger(
      `Dry run: would encrypt ${encryptedKeys.length} secrets to ${encryptedDisplayPath}.`,
    );
    logger(
      encryptedKeys.length > 0
        ? `Keys: ${encryptedKeys.join(", ")}`
        : "Keys: (none — shared defaults only)",
    );
    if (deletedPlaintext) {
      logger(`Would remove plaintext file ${plaintextDisplayPath}.`);
    }
    return {
      encryptedPath: encryptedDisplayPath,
      plaintextPath: plaintextDisplayPath,
      deletedPlaintext,
      encryptedKeys,
      dryRun: true,
    };
  }

  const encrypter = new Encrypter();
  encrypter.addRecipient(registry.pilot.agePublicKey);
  const ciphertext = await encrypter.encrypt(plaintext);
  const armored = armor.encode(ciphertext);

  await writeFile(encryptedPath, armored);
  await rm(plaintextPath, { force: true });

  logger(
    `Encrypted ${encryptedKeys.length} secrets to ${encryptedDisplayPath}.`,
  );
  if (deletedPlaintext) {
    logger(`Removed plaintext file ${plaintextDisplayPath}.`);
  }

  return {
    encryptedPath: encryptedDisplayPath,
    plaintextPath: plaintextDisplayPath,
    deletedPlaintext,
    encryptedKeys,
  };
}

function buildEncryptedUserSecrets(
  rootDir: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  options: {
    sharedOpenaiApiKeySelector: string;
    sharedGitSyncTokenSelector: string;
    effectiveOpenaiApiKeySelector: string;
    effectiveGitSyncTokenSelector: string;
    discordEnabled: boolean;
  },
): EncryptedUserSecrets {
  const openaiApiKey = resolveOverrideSecretValue(
    rootDir,
    env,
    localEnvValues,
    plaintextSecrets,
    existingSecrets,
    "openaiApiKey",
    options.effectiveOpenaiApiKeySelector,
    options.sharedOpenaiApiKeySelector,
  );
  const gitSyncToken = resolveOverrideSecretValue(
    rootDir,
    env,
    localEnvValues,
    plaintextSecrets,
    existingSecrets,
    "gitSyncToken",
    options.effectiveGitSyncTokenSelector,
    options.sharedGitSyncTokenSelector,
  );
  const discordBotToken = options.discordEnabled
    ? requireUserOnlySecretValue(
        plaintextSecrets,
        existingSecrets,
        "discordBotToken",
      )
    : undefined;
  const discordPublicKey = options.discordEnabled
    ? requireUserOnlySecretValue(
        plaintextSecrets,
        existingSecrets,
        "discordPublicKey",
      )
    : undefined;
  const discordApplicationId = options.discordEnabled
    ? requireUserOnlySecretValue(
        plaintextSecrets,
        existingSecrets,
        "discordApplicationId",
      )
    : undefined;
  const atprotoAppPassword = resolveUserOnlySecretValue(
    plaintextSecrets,
    existingSecrets,
    "atprotoAppPassword",
  );
  // A newsletter's Resend key grants its whole account, so it is only ever
  // the user's own: no fallback to the operator's RESEND_API_KEY, which the
  // operator keeps for fleet-wide contact syncs.
  const resendApiKey = resolveUserOnlySecretValue(
    plaintextSecrets,
    existingSecrets,
    "resendApiKey",
  );
  // A TLS override is a pair, never two independently resolved defaults.
  // An unrelated edit keeps the user's pair even in a fleet operator shell.
  const tls =
    plaintextSecrets?.certificatePem !== undefined ||
    plaintextSecrets?.privateKeyPem !== undefined
      ? plaintextSecrets
      : existingSecrets;
  const certificatePem = normalizePemSecret(tls?.certificatePem);
  const privateKeyPem = normalizePemSecret(tls?.privateKeyPem);
  if (certificatePem !== undefined || privateKeyPem !== undefined) {
    if (
      !certificatePem?.replaceAll("\\n", "").trim() ||
      !privateKeyPem?.replaceAll("\\n", "").trim()
    ) {
      throw new Error(
        "Stage both certificatePem and privateKeyPem in the user's secrets file.",
      );
    }
  } else if (
    [
      "CERTIFICATE_PEM",
      "PRIVATE_KEY_PEM",
      "CERTIFICATE_PEM_FILE",
      "PRIVATE_KEY_PEM_FILE",
    ].some((key) => resolveLocalEnvValue(key, env, localEnvValues)?.trim())
  ) {
    throw new Error(
      "Fleet credentials are not per-user TLS inputs. Clear the certificate and key variables (including _FILE) or stage both values in the user's secrets file.",
    );
  }

  const brainEncryptionKey = resolveUserOnlySecretValue(
    plaintextSecrets,
    existingSecrets,
    "brainEncryptionKey",
  );

  return encryptedUserSecretsSchema.parse({
    ...(openaiApiKey ? { openaiApiKey } : {}),
    ...(gitSyncToken ? { gitSyncToken } : {}),
    ...(discordBotToken ? { discordBotToken } : {}),
    ...(discordPublicKey ? { discordPublicKey } : {}),
    ...(discordApplicationId ? { discordApplicationId } : {}),
    ...(atprotoAppPassword ? { atprotoAppPassword } : {}),
    ...(resendApiKey ? { resendApiKey } : {}),
    ...(certificatePem ? { certificatePem } : {}),
    ...(privateKeyPem ? { privateKeyPem } : {}),
    ...(brainEncryptionKey ? { brainEncryptionKey } : {}),
  });
}

function resolveOverrideSecretValue(
  rootDir: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  plaintextKey: keyof EncryptedUserSecrets,
  effectiveSelector: string,
  sharedSelector: string,
): string | undefined {
  if (effectiveSelector === sharedSelector) {
    return undefined;
  }

  return resolveRequiredSecretValue(
    rootDir,
    env,
    localEnvValues,
    plaintextSecrets,
    existingSecrets,
    plaintextKey,
    effectiveSelector,
  );
}

function resolveRequiredSecretValue(
  rootDir: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  plaintextKey: keyof EncryptedUserSecrets,
  fallbackEnvKey: string,
): string {
  const value = resolveSecretValue(
    plaintextSecrets,
    existingSecrets,
    plaintextKey,
    fallbackEnvKey,
    env,
    localEnvValues,
    rootDir,
  );
  if (value === undefined || value.trim().length === 0) {
    throw new Error(
      `Missing required secret value for ${String(plaintextKey)}. Set it in users/<handle>.secrets.yaml or fall back to ${fallbackEnvKey}/${fallbackEnvKey}_FILE before running secrets:encrypt.`,
    );
  }

  return value;
}

function normalizePemSecret(value: string | undefined): string | undefined {
  return value?.replace(/\r\n?|\n/g, "\\n");
}

/** The user's staged value, else the one already encrypted; never the environment. */
function resolveUserOnlySecretValue(
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  key: keyof EncryptedUserSecrets,
): string | undefined {
  return [plaintextSecrets?.[key], existingSecrets?.[key]].find(
    (value): value is string => value !== undefined && value.trim().length > 0,
  );
}

function requireUserOnlySecretValue(
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  key: keyof EncryptedUserSecrets,
): string {
  const value = resolveUserOnlySecretValue(
    plaintextSecrets,
    existingSecrets,
    key,
  );
  if (value === undefined) {
    throw new Error(
      `Missing required secret value for ${key}. Set it in users/<handle>.secrets.yaml before running secrets:encrypt.`,
    );
  }
  return value;
}

/**
 * What belongs to one user's brain, by the name it has in that brain's
 * environment. The operator's shell can hold another user's, and two brains
 * with one Discord bot both answer as it.
 */
const USER_ONLY_ENV_KEYS = {
  discordBotToken: "DISCORD_BOT_TOKEN",
  discordPublicKey: "DISCORD_PUBLIC_KEY",
  discordApplicationId: "DISCORD_APPLICATION_ID",
  atprotoAppPassword: "ATPROTO_APP_PASSWORD",
} as const satisfies Partial<Record<keyof EncryptedUserSecrets, string>>;

/** Those of them the operator's environment has and this user did not get. */
function unusedUserOnlyEnvKeys(
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  secrets: EncryptedUserSecrets,
  discordEnabled: boolean,
): string[] {
  return objectKeys(USER_ONLY_ENV_KEYS)
    .filter((key) => discordEnabled || key === "atprotoAppPassword")
    .filter((key) => !plaintextSecrets?.[key]?.trim())
    .flatMap((key) =>
      [USER_ONLY_ENV_KEYS[key], `${USER_ONLY_ENV_KEYS[key]}_FILE`].filter(
        (name) => {
          const value = resolveLocalEnvValue(name, env, localEnvValues)?.trim();
          return Boolean(value) && value !== secrets[key];
        },
      ),
    );
}

function resolveSecretValue(
  plaintextSecrets: Partial<EncryptedUserSecrets> | undefined,
  existingSecrets: Partial<EncryptedUserSecrets> | undefined,
  plaintextKey: keyof EncryptedUserSecrets,
  fallbackEnvKey: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
  cwd: string,
): string | undefined {
  const plaintextValue = plaintextSecrets?.[plaintextKey];
  if (plaintextValue !== undefined && plaintextValue.trim().length > 0) {
    return plaintextValue;
  }

  const filePath = resolveLocalEnvValue(
    `${fallbackEnvKey}_FILE`,
    env,
    localEnvValues,
  );
  if (filePath && filePath.trim().length > 0) {
    return readFileSync(resolveLocalPath(filePath, cwd), "utf8");
  }

  const value = resolveLocalEnvValue(fallbackEnvKey, env, localEnvValues);
  if (value !== undefined && value.trim().length > 0) {
    return value;
  }

  const existingValue = existingSecrets?.[plaintextKey];
  if (existingValue !== undefined && existingValue.trim().length > 0) {
    return existingValue;
  }

  return undefined;
}

function readPlaintextUserSecrets(
  plaintextPath: string,
): Partial<EncryptedUserSecrets> | undefined {
  let contents: string;
  try {
    contents = readFileSync(plaintextPath, "utf8");
  } catch (error) {
    if (isNotFoundError(error)) return undefined;
    throw error;
  }

  try {
    return parseUserSecrets(contents);
  } catch (error) {
    throw new Error(
      `Unable to parse plaintext secrets file ${plaintextPath}: ${getErrorMessage(error)}`,
      { cause: error },
    );
  }
}

async function readExistingEncryptedUserSecrets(
  encryptedPath: string,
  rootDir: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
): Promise<Partial<EncryptedUserSecrets> | undefined> {
  if (!(await fileExists(encryptedPath))) {
    return undefined;
  }

  // Re-encrypting without the secrets already stored would drop them, the
  // brain's own encryption key among them, and with it what the brain
  // encrypted.
  const unreadable = new Error(
    `${encryptedPath} exists but cannot be read without the pilot's age identity (AGE_SECRET_KEY, AGE_SECRET_KEY_FILE or .brains-ops/age/identity.txt); refusing to replace it`,
  );
  const identity = readAgeIdentity(rootDir, env, localEnvValues);
  if (!identity) {
    throw unreadable;
  }

  let plaintext: string;
  try {
    const armored = readFileSync(encryptedPath, "utf8");
    const decoded = armor.decode(armored);
    plaintext = await ageDecrypter(identity).decrypt(decoded, "text");
  } catch (error) {
    throw new Error(unreadable.message, { cause: error });
  }

  // The file decrypted, so we hold the right identity: a parse failure here
  // means the stored payload is corrupt. Returning undefined would silently
  // drop the existing secrets from the re-encrypted result.
  try {
    return parseUserSecrets(plaintext);
  } catch (error) {
    throw new Error(
      `Unable to parse decrypted secrets from ${encryptedPath}: ${getErrorMessage(error)}`,
      { cause: error },
    );
  }
}

export function readAgeIdentity(
  rootDir: string,
  env: NodeJS.ProcessEnv,
  localEnvValues: Record<string, string>,
): string | undefined {
  const filePath = resolveLocalEnvValue(
    "AGE_SECRET_KEY_FILE",
    env,
    localEnvValues,
  );
  if (filePath && filePath.trim().length > 0) {
    return extractAgeIdentity(
      readFileSync(resolveLocalPath(filePath, rootDir), "utf8"),
    );
  }

  const value = resolveLocalEnvValue("AGE_SECRET_KEY", env, localEnvValues);
  if (value && value.trim().length > 0) {
    return extractAgeIdentity(value);
  }

  try {
    return extractAgeIdentity(
      readFileSync(join(rootDir, ".brains-ops", "age", "identity.txt"), "utf8"),
    );
  } catch {
    return undefined;
  }
}

/** A decrypter for an age identity, which is never shown when it is refused. */
export function ageDecrypter(identity: string): Decrypter {
  const decrypter = new Decrypter();
  try {
    decrypter.addIdentity(identity);
  } catch {
    // The library's own error repeats the whole key.
    throw new Error("The age identity is not a valid AGE-SECRET-KEY");
  }
  return decrypter;
}

export function parseUserSecrets(
  contents: string,
): Partial<EncryptedUserSecrets> {
  const parsed = fromYaml(contents);
  const mapping: Record<string, string> = {};
  if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
    for (const [key, value] of Object.entries(parsed)) {
      // Tolerate template keys left blank (`key: ` parses to null).
      if (typeof value === "string") {
        mapping[key] = value;
      } else if (
        value !== null &&
        (key === "certificatePem" || key === "privateKeyPem")
      ) {
        throw new Error("Expected a string for each per-user TLS value");
      }
    }
  }

  return encryptedUserSecretsSchema.partial().parse(mapping);
}

// A writer/reader format mismatch here once truncated stored PEM secrets to
// stubs, which only surfaced later as a failed deploy. Refuse to write any
// payload whose emitted YAML does not parse back to the exact same values.
export function assertPlaintextRoundTrip(
  plaintext: string,
  secrets: EncryptedUserSecrets,
): void {
  const expected: Record<string, string | undefined> = { ...secrets };
  const reread: Record<string, string | undefined> = {
    ...parseUserSecrets(plaintext),
  };
  const keys = new Set([...Object.keys(expected), ...Object.keys(reread)]);
  for (const key of keys) {
    if (expected[key] !== reread[key]) {
      throw new Error(
        `secrets:encrypt round-trip verification failed for ${key}; refusing to write a corrupted encrypted payload`,
      );
    }
  }
}

function listExpectedSecretKeys(options: {
  sharedOpenaiApiKeySelector: string;
  sharedGitSyncTokenSelector: string;
  effectiveOpenaiApiKeySelector: string;
  effectiveGitSyncTokenSelector: string;
  discordEnabled: boolean;
}): Array<keyof EncryptedUserSecrets> {
  return [
    ...(options.effectiveOpenaiApiKeySelector !==
    options.sharedOpenaiApiKeySelector
      ? ["openaiApiKey" as const]
      : []),
    ...(options.effectiveGitSyncTokenSelector !==
    options.sharedGitSyncTokenSelector
      ? ["gitSyncToken" as const]
      : []),
    ...(options.discordEnabled
      ? ([
          "discordBotToken",
          "discordPublicKey",
          "discordApplicationId",
        ] as const)
      : []),
  ];
}

async function writePlaintextSecretsTemplate(
  plaintextPath: string,
  keys: Array<keyof EncryptedUserSecrets>,
): Promise<void> {
  const template = [
    "# local per-user secret staging file",
    "# fill values, run `bunx brains-ops secrets:encrypt . <handle>`, then the plaintext file will be removed",
    ...keys.map((key) => `${key}: `),
    "",
  ].join("\n");
  await writeFile(plaintextPath, template, { flag: "wx" });
}
