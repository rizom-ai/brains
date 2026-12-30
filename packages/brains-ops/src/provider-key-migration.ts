import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { Encrypter, armor } from "age-encryption";
import { readLocalEnvValues } from "@brains/deploy-support";
import { getErrorMessage } from "@brains/utils/error";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import { isMap, isScalar, parseDocument, type Document } from "yaml";
import { fileExists } from "./fs-paths";
import { ageDecrypter, readAgeIdentity } from "./secrets-encrypt";

/**
 * Offline migration of a pilot repo from the legacy single AI key to the
 * OpenAI key the fleet's canonical models run on. Active desired-state
 * loading never calls it.
 */

/** The legacy shared selector, and the variable the brain now reads. */
const LEGACY_SHARED_SELECTOR = "AI_API_KEY";
const OPENAI_SELECTOR = "OPENAI_API_KEY";

/** Legacy field → its OpenAI field, in desired state and encrypted secrets. */
const FIELD_RENAMES: Readonly<Record<string, string>> = {
  aiApiKey: "openaiApiKey",
  aiApiKeyOverride: "openaiApiKeyOverride",
};

/**
 * Rename a desired-state file's legacy AI key fields in place, keeping their
 * position and comments. The shared selector follows the variable rename;
 * an override keeps the operator secret it names.
 */
export function migrateProviderKeyFieldsYaml(input: string): string {
  const document = parseDocument(input, { keepSourceTokens: true });
  return renameProviderKeyFields(document)
    ? document.toString({ lineWidth: 0 })
    : input;
}

/**
 * The legacy AI key fields of a desired-state document, renamed in place. A
 * document that has a field under both names is refused: which value holds is
 * for a person to say.
 */
export function renameProviderKeyFields(document: Document): boolean {
  if (!isMap(document.contents)) return false;
  const { contents } = document;
  const both = Object.entries(FIELD_RENAMES).find((names) =>
    names.every((name) => contents.has(name)),
  );
  if (both) throw new Error(`it has both ${both.join(" and ")}; keep one`);
  const renamed = contents.items.filter((pair) => {
    if (!isScalar(pair.key) || typeof pair.key.value !== "string") {
      return false;
    }
    const target = FIELD_RENAMES[pair.key.value];
    if (!target) return false;
    if (
      pair.key.value === "aiApiKey" &&
      isScalar(pair.value) &&
      pair.value.value === LEGACY_SHARED_SELECTOR
    ) {
      pair.value.value = OPENAI_SELECTOR;
    }
    pair.key.value = target;
    return true;
  });
  return renamed.length > 0;
}

/** The OpenAI selector for a legacy shared AI key selector. */
export function openaiSelectorFor(legacySelector: string): string {
  return legacySelector === LEGACY_SHARED_SELECTOR
    ? OPENAI_SELECTOR
    : legacySelector;
}

/** Pass the OpenAI key to the container where the deploy passed the legacy key. */
export function migratePilotDeploySecrets(input: string): string {
  return input.replace(
    new RegExp(`^(\\s+- )${LEGACY_SHARED_SELECTOR}$`, "m"),
    `$1${OPENAI_SELECTOR}`,
  );
}

/** Rename the legacy shared key's variable, keeping where its value comes from. */
export function migratePilotEnvSchema(input: string): string {
  return input.replace(
    new RegExp(`^${LEGACY_SHARED_SELECTOR}=`, "m"),
    `${OPENAI_SELECTOR}=`,
  );
}

/** An override under either name: the desired state may be renamed already. */
const overrideSchema = z.looseObject({
  aiApiKeyOverride: z.string().optional(),
  openaiApiKeyOverride: z.string().optional(),
});
const cohortMembersSchema = overrideSchema.extend({
  members: z.array(z.string()).default([]),
});
const agePublicKeySchema = z.looseObject({ agePublicKey: z.string() });

async function listYaml(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir);
    return entries.filter((name) => name.endsWith(".yaml")).sort();
  } catch {
    // A pilot without cohorts or users has nothing to migrate there.
    return [];
  }
}

/** A file's text, or none for a file the pilot does not have. */
async function readOptional(path: string): Promise<string | undefined> {
  return (await fileExists(path)) ? readFile(path, "utf8") : undefined;
}

/** A desired-state file, refused when it cannot be read as one. */
async function readDesiredState<T extends z.ZodType>(
  rootDir: string,
  file: string,
  schema: T,
): Promise<z.output<T>> {
  const parsed = parseYamlDocument(
    await readFile(join(rootDir, file), "utf8"),
    schema,
  );
  if (!parsed.ok) throw new Error(`${file} cannot be read: ${parsed.error}`);
  return parsed.data;
}

const overrides = (state: z.output<typeof overrideSchema>): boolean =>
  Boolean(state.aiApiKeyOverride ?? state.openaiApiKeyOverride);

/**
 * Handles whose encrypted secrets can hold the legacy key: those overriding
 * the shared one. An override under the new name counts too, since a run that
 * stopped halfway may have renamed it and not the key in the secrets.
 */
async function overridingHandles(
  rootDir: string,
  cohortFiles: string[],
  userFiles: string[],
): Promise<string[]> {
  const cohorts = await Promise.all(
    cohortFiles.map((file) =>
      readDesiredState(rootDir, file, cohortMembersSchema),
    ),
  );
  const users = await Promise.all(
    userFiles.map(async (file) => ({
      handle: basename(file, ".yaml"),
      state: await readDesiredState(rootDir, file, overrideSchema),
    })),
  );
  return [
    ...new Set([
      ...cohorts.flatMap((cohort) => (overrides(cohort) ? cohort.members : [])),
      ...users.flatMap(({ handle, state }) =>
        overrides(state) ? [handle] : [],
      ),
    ]),
  ];
}

/** A file of the pilot and what the migration makes of it. */
interface Rewrite {
  file: string;
  contents: string;
}

/** Name the file a step was refused for; what the file holds is not told. */
async function forFile<T>(file: string, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (error) {
    throw new Error(`${file}: ${getErrorMessage(error)}`, { cause: error });
  }
}

/** One file's rewrite, or none when it is absent or migrated already. */
async function rewriteFile(
  rootDir: string,
  file: string,
  migrate: (input: string) => string,
): Promise<Rewrite[]> {
  const input = await readOptional(join(rootDir, file));
  if (input === undefined) return [];
  const contents = await forFile(file, async () => migrate(input));
  return contents === input ? [] : [{ file, contents }];
}

/** One overriding user's secrets, encrypted again with the OpenAI field name. */
async function rewriteSecrets(
  rootDir: string,
  handle: string,
  identity: string | undefined,
): Promise<Rewrite[]> {
  const file = `users/${handle}.secrets.yaml.age`;
  const armored = await readOptional(join(rootDir, file));
  if (armored === undefined) return [];
  if (!identity) {
    throw new Error(
      `${file} may hold the legacy AI key; set AGE_SECRET_KEY or AGE_SECRET_KEY_FILE to migrate it`,
    );
  }
  return forFile(file, async () => {
    const plaintext = await ageDecrypter(identity).decrypt(
      armor.decode(armored),
      "text",
    );
    const migrated = migrateProviderKeyFieldsYaml(plaintext);
    if (migrated === plaintext) return [];
    const pilot = await readDesiredState(
      rootDir,
      "pilot.yaml",
      agePublicKeySchema,
    );
    const encrypter = new Encrypter();
    encrypter.addRecipient(pilot.agePublicKey);
    return [
      { file, contents: armor.encode(await encrypter.encrypt(migrated)) },
    ];
  });
}

/**
 * Migrate a pilot checkout in place; returns the files it changed. Every
 * file's new contents are worked out before the first is written, so a
 * migration that is refused changes nothing. One that stopped between two
 * writes is finished by running it again: each file says by its field names
 * whether it is done. Running it after that changes nothing.
 */
export async function migratePilotRepoProviderKeys(
  rootDir: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  const cohortFiles = (await listYaml(join(rootDir, "cohorts"))).map(
    (name) => `cohorts/${name}`,
  );
  const userFiles = (await listYaml(join(rootDir, "users")))
    .filter((name) => !name.endsWith(".secrets.yaml"))
    .map((name) => `users/${name}`);
  const handles = await overridingHandles(rootDir, cohortFiles, userFiles);
  const identity = readAgeIdentity(rootDir, env, readLocalEnvValues(rootDir));

  const rewrites = (
    await Promise.all([
      ...["pilot.yaml", ...cohortFiles, ...userFiles].map((file) =>
        rewriteFile(rootDir, file, migrateProviderKeyFieldsYaml),
      ),
      rewriteFile(rootDir, ".env.schema", migratePilotEnvSchema),
      rewriteFile(
        rootDir,
        "deploy/kamal/deploy.yml",
        migratePilotDeploySecrets,
      ),
      ...handles.map((handle) => rewriteSecrets(rootDir, handle, identity)),
    ])
  ).flat();

  await Promise.all(
    rewrites.map(({ file, contents }) =>
      writeFile(join(rootDir, file), contents),
    ),
  );
  return rewrites.map(({ file }) => file);
}
