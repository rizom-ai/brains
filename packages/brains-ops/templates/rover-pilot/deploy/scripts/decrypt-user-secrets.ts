import { createPrivateKey, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";

import { Decrypter, armor } from "age-encryption";

import { requireEnv, writeGitHubEnv, writeGitHubOutput } from "./helpers";

const handle = process.argv[2] ?? requireEnv("HANDLE");
const ageSecretKey = extractAgeIdentity(requireEnv("AGE_SECRET_KEY"));
const encryptedPath = `users/${handle}.secrets.yaml.age`;

const armored = readFileSync(encryptedPath, "utf8");
const decoded = armor.decode(armored);

const plaintext = await decrypterFor(ageSecretKey).decrypt(decoded, "text");
const secrets = parseStringYamlMapping(plaintext);
const pilot = parseStringYamlMapping(readFileSync("pilot.yaml", "utf8"));
// Validate the entire override before emitting even an unrelated secret.
// Only omission of both fields permits the shared deployment defaults.
const tls = tlsOverride(secrets["certificatePem"], secrets["privateKeyPem"]);

writeSecretGitHubEnv("OPENAI_API_KEY", secrets["openaiApiKey"]);
writeSecretGitHubEnv("GIT_SYNC_TOKEN", secrets["gitSyncToken"]);
writeSecretGitHubEnv(
  "STUDIO_CONTENT_REPO_PAT",
  secrets["studioContentRepoPat"] ?? secrets["gitSyncToken"],
);
writeSecretGitHubEnv("DISCORD_BOT_TOKEN", secrets["discordBotToken"]);
writeSecretGitHubEnv("DISCORD_PUBLIC_KEY", secrets["discordPublicKey"]);
writeSecretGitHubEnv("DISCORD_APPLICATION_ID", secrets["discordApplicationId"]);
// Per-user AT Protocol publishing credential (optional; from the user's
// encrypted secrets file). The scaffold wires this so a pilot can publish its
// brain's agent card to its PDS; a deployment that doesn't publish simply
// leaves it unset.
writeSecretGitHubEnv("ATPROTO_APP_PASSWORD", secrets["atprotoAppPassword"]);
// Per-user Resend key for the newsletter (optional; from the user's encrypted
// secrets file). It grants its whole Resend account, so it is never shared.
writeSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);
// The brain's own encryption key, which secrets:ensure-keys generates.
writeSecretGitHubEnv("BRAIN_ENCRYPTION_KEY", secrets["brainEncryptionKey"]);
writeSecretGitHubEnv("CERTIFICATE_PEM", tls?.certificatePem);
writeSecretGitHubEnv("PRIVATE_KEY_PEM", tls?.privateKeyPem);

function tlsOverride(
  certificate: string | undefined,
  key: string | undefined,
): { certificatePem: string; privateKeyPem: string } | undefined {
  if (certificate === undefined && key === undefined) return undefined;
  if (!certificate || !key) {
    throw new Error(
      "Custom-domain TLS secrets require both certificatePem and privateKeyPem",
    );
  }
  const certificatePem = decodeEscapedSecret(certificate);
  const privateKeyPem = decodeEscapedSecret(key);
  // The crypto readers accept the first PEM object and ignore trailing data.
  // Allow a certificate chain, but never send another key alongside the pair.
  const invalid =
    "Custom-domain TLS requires a certificate and its matching private key";
  const chain = certificatePem
    .trim()
    .split(/(?=-----BEGIN CERTIFICATE-----)/)
    .map((pem) => pem.trim());
  if (
    !chain.every((pem) =>
      /^-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----$/.test(
        pem,
      ),
    ) ||
    !/^-----BEGIN ((?:RSA |EC )?PRIVATE KEY)-----[A-Za-z0-9+/=\s]+-----END \1-----$/.test(
      privateKeyPem.trim(),
    )
  )
    throw new Error(invalid);
  try {
    const [leaf] = chain.map((pem) => new X509Certificate(pem));
    if (
      leaf &&
      !leaf.ca &&
      leaf.checkPrivateKey(createPrivateKey(privateKeyPem))
    ) {
      return { certificatePem, privateKeyPem };
    }
  } catch {
    // Do not include decrypted values or crypto diagnostics in Actions logs.
    throw new Error(invalid);
  }
  throw new Error(invalid);
}

writeGitHubOutput(
  "shared_openai_api_key_secret_name",
  requireFlatValue(pilot, "openaiApiKey", "pilot.yaml"),
);
writeGitHubOutput(
  "shared_git_sync_token_secret_name",
  requireFlatValue(pilot, "gitSyncToken", "pilot.yaml"),
);
writeGitHubOutput(
  "shared_content_repo_admin_token_secret_name",
  requireFlatValue(pilot, "contentRepoAdminToken", "pilot.yaml"),
);

function writeSecretGitHubEnv(name: string, value: string | undefined): void {
  if (!value || value.trim().length === 0) {
    return;
  }

  maskGitHubSecret(value);
  writeGitHubEnv(name, value);
}

function maskGitHubSecret(value: string): void {
  const escaped = value
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
  if (escaped.length > 0 && process.env["GITHUB_ACTIONS"] === "true") {
    console.log(`::add-mask::${escaped}`);
  }
}

function extractAgeIdentity(contents: string): string {
  const line = contents
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("AGE-SECRET-KEY-"));

  if (!line) {
    throw new Error("Missing AGE-SECRET-KEY in AGE_SECRET_KEY");
  }

  return line;
}

function decrypterFor(identity: string): Decrypter {
  const decrypter = new Decrypter();
  try {
    decrypter.addIdentity(identity);
  } catch {
    // The library's own error repeats the whole key.
    throw new Error("AGE_SECRET_KEY is not a valid age key");
  }
  return decrypter;
}

function parseStringYamlMapping(contents: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(contents);
  } catch {
    // The parser can include plaintext excerpts in its diagnostics.
    throw new Error("Invalid deployment YAML");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Expected a YAML mapping");
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (key === "certificatePem" || key === "privateKeyPem") {
      throw new Error("Custom-domain TLS secrets must be strings");
    }
  }
  return result;
}

function decodeEscapedSecret(value: string): string {
  return value.replace(/\\n/g, "\n");
}

function requireFlatValue(
  values: Record<string, string>,
  key: string,
  label: string,
): string {
  const value = values[key];
  if (!value) {
    throw new Error(`Missing ${key} in ${label}`);
  }
  return value;
}
