import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Decrypter, Encrypter, armor } from "age-encryption";
import { readLocalEnvValues } from "@brains/deploy-support";
import { toYaml } from "@brains/utils/yaml";

import { fileExists } from "./fs-paths";
import { loadPilotRegistry } from "./load-registry";
import {
  EARLIER_SECRET_NAMES,
  assertPlaintextRoundTrip,
  parseUserSecrets,
  readAgeIdentity,
  type EncryptedUserSecrets,
} from "./secrets-encrypt";

export interface EnsureKeysOptions {
  env?: NodeJS.ProcessEnv | undefined;
  logger?: ((message: string) => void) | undefined;
}

/**
 * Gives every brain in the pilot its own encryption key, for its account
 * settings and the Matrix keys it holds, kept in its encrypted secrets file.
 * A brain that has one keeps it untouched: replacing it would lose what the
 * brain encrypted. Runs in the Reconcile workflow, which holds the pilot's age
 * identity and commits the files it changed. Returns the handles it changed.
 */
export async function ensureBrainEncryptionKeys(
  rootDir: string,
  options: EnsureKeysOptions = {},
): Promise<string[]> {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console.log;
  const identity = readAgeIdentity(rootDir, env, readLocalEnvValues(rootDir));
  if (!identity) {
    throw new Error(
      "secrets:ensure-keys needs the pilot's age identity (AGE_SECRET_KEY, AGE_SECRET_KEY_FILE or .brains-ops/age/identity.txt)",
    );
  }
  const registry = await loadPilotRegistry(rootDir);
  const updated: string[] = [];
  for (const { handle } of registry.users) {
    const path = join(rootDir, "users", `${handle}.secrets.yaml.age`);
    const stored = (await fileExists(path))
      ? await decrypt(path, identity)
      : "";
    const secrets: Partial<EncryptedUserSecrets> = parseUserSecrets(stored);
    // A key stored under an earlier name keeps its value under the current one.
    const earlierName = Object.keys(EARLIER_SECRET_NAMES).some((name) =>
      new RegExp(`^${name}:`, "m").test(stored),
    );
    if (secrets.brainEncryptionKey && !earlierName) continue;
    const next: EncryptedUserSecrets = {
      ...secrets,
      brainEncryptionKey:
        secrets.brainEncryptionKey ?? randomBytes(32).toString("base64url"),
    };
    const plaintext = `${toYaml(next).trimEnd()}\n`;
    assertPlaintextRoundTrip(plaintext, next);
    const encrypter = new Encrypter();
    encrypter.addRecipient(registry.pilot.agePublicKey);
    await writeFile(path, armor.encode(await encrypter.encrypt(plaintext)));
    logger(`Gave ${handle} its encryption key.`);
    updated.push(handle);
  }
  return updated;
}

async function decrypt(path: string, identity: string): Promise<string> {
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity);
  return decrypter.decrypt(armor.decode(await readFile(path, "utf8")), "text");
}
