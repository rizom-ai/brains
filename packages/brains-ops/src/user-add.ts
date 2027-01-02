import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { isNotFoundError } from "@brains/utils/predicates";
import { capitalize } from "@brains/utils/string-utils";
import { parseYamlDocument, toYaml } from "@brains/utils/yaml";
import type { z } from "@brains/utils/zod";
import {
  type CohortConfig,
  cohortSchema,
  handleSchema,
  userSchema,
} from "./schema";
import { fileExists } from "./fs-paths";
import { loadCohortFiles } from "./load-registry";

export interface AddPilotUserOptions {
  cohort: string;
  discord?: boolean | undefined;
  anchorId?: string | undefined;
  /** Operator-reviewed first setup and default notification recipient. */
  hosted?: { anchorKind: string; email: string };
}

export interface AddPilotUserResult {
  handle: string;
  cohort: string;
  userPath: string;
  secretsTemplatePath: string;
  cohortPath: string;
  createdUser: boolean;
  createdSecretsTemplate: boolean;
  addedToCohort: boolean;
}

export async function addPilotUser(
  rootDir: string,
  handle: string,
  options: AddPilotUserOptions,
): Promise<AddPilotUserResult> {
  const parsedHandle = handleSchema.parse(handle);
  const parsedCohort = handleSchema.parse(options.cohort);
  const usersDir = join(rootDir, "users");
  const cohortsDir = join(rootDir, "cohorts");
  const userPath = join(usersDir, `${parsedHandle}.yaml`);
  const secretsTemplatePath = join(usersDir, `${parsedHandle}.secrets.yaml`);
  const encryptedSecretsPath = join(
    usersDir,
    `${parsedHandle}.secrets.yaml.age`,
  );
  const cohortPath = join(cohortsDir, `${parsedCohort}.yaml`);

  const hosted = options.hosted && hostedSetup(options.hosted);
  await mkdir(cohortsDir, { recursive: true });
  if (hosted) {
    // Never attach a new setup address to an existing or partially staged user.
    for (const path of [
      userPath,
      secretsTemplatePath,
      encryptedSecretsPath,
      join(usersDir, parsedHandle),
      join(rootDir, "deploy", "hosts", `rover-${parsedHandle}.json`),
      cohortPath,
    ]) {
      try {
        const entry = await lstat(path);
        if (path === cohortPath && entry.isFile()) continue;
      } catch (error) {
        if (isNotFoundError(error)) continue;
        throw error;
      }
      throw new Error("Hosted setup requires a new handle");
    }
    const cohorts = await loadCohortFiles(rootDir);
    if (cohorts.some(({ data }) => data.members.includes(parsedHandle)))
      throw new Error("Hosted setup requires a new handle");
  }

  await mkdir(usersDir, { recursive: true });

  const discordEnabled = options.discord === true || Boolean(options.anchorId);
  const createdUser = await writeFileIfMissing(
    userPath,
    formatUserFile(parsedHandle, discordEnabled, options.anchorId, hosted),
  );
  if (hosted && !createdUser)
    throw new Error("Hosted setup requires a new handle");

  const hasEncryptedSecrets = await fileExists(encryptedSecretsPath);
  const createdSecretsTemplate = hasEncryptedSecrets
    ? false
    : await writeFileIfMissing(
        secretsTemplatePath,
        formatSecretsTemplate(parsedHandle, discordEnabled),
      );

  const { addedToCohort } = await addUserToCohort(cohortPath, parsedHandle);

  return {
    handle: parsedHandle,
    cohort: parsedCohort,
    userPath,
    secretsTemplatePath,
    cohortPath,
    createdUser,
    createdSecretsTemplate,
    addedToCohort,
  };
}

async function addUserToCohort(
  cohortPath: string,
  handle: string,
): Promise<{ addedToCohort: boolean }> {
  const existing = await readExistingCohort(cohortPath);

  if (existing.members.includes(handle)) {
    return { addedToCohort: false };
  }

  const next = {
    ...existing,
    members: [...existing.members, handle].sort(),
  };
  await writeFile(cohortPath, formatCohortFile(next));
  return { addedToCohort: true };
}

async function readExistingCohort(cohortPath: string): Promise<CohortConfig> {
  try {
    const content = await readFile(cohortPath, "utf8");
    const result = parseYamlDocument(content, cohortSchema);
    if (!result.ok) {
      throw new Error(`${basename(cohortPath)}: ${result.error}`);
    }
    return result.data;
  } catch (error) {
    if (isNotFoundError(error)) {
      return { members: [] };
    }
    throw error;
  }
}

const hostedSetupSchema = userSchema
  .pick({ anchorKind: true, setup: true })
  .required();
type HostedSetup = z.output<typeof hostedSetupSchema>;

function hostedSetup({
  anchorKind,
  email,
}: NonNullable<AddPilotUserOptions["hosted"]>): HostedSetup {
  const result = hostedSetupSchema.safeParse({
    anchorKind,
    setup: { delivery: "email", email },
  });
  if (!result.success)
    throw new Error(
      "Expected person, team or organization ownership and a valid setup email",
    );
  return result.data;
}

function formatUserFile(
  handle: string,
  discordEnabled: boolean,
  anchorId: string | undefined,
  hosted: HostedSetup | undefined,
): string {
  return [
    `handle: ${toYaml(handle).trimEnd()}`,
    // Written out: a user file without it gets a repository named after it.
    "contentRepoOverride: false",
    ...(hosted
      ? [
          `anchorKind: ${hosted.anchorKind}`,
          "setup:",
          "  delivery: email",
          `  email: ${JSON.stringify(hosted.setup.email)}`,
        ]
      : []),
    "anchorProfile:",
    `  name: ${toYaml(handleToDisplayName(handle)).trimEnd()}`,
    "discord:",
    `  enabled: ${String(discordEnabled)}`,
    ...(discordEnabled && anchorId
      ? [`  anchorUserId: ${JSON.stringify(anchorId)}`]
      : []),
    "",
  ].join("\n");
}

function formatSecretsTemplate(
  handle: string,
  discordEnabled: boolean,
): string {
  return [
    "# local per-user secret staging file",
    `# fill values, run \`bunx brains-ops secrets:encrypt . ${handle}\`, then the plaintext file will be removed`,
    ...(discordEnabled
      ? ["discordBotToken: ", "discordPublicKey: ", "discordApplicationId: "]
      : []),
    "atprotoAppPassword: ",
    "# For custom-domain sites, paste PEMs with literal \\n escapes.",
    "certificatePem: ",
    "privateKeyPem: ",
    "",
  ].join("\n");
}

function formatCohortFile(cohort: CohortConfig): string {
  return [
    "members:",
    ...cohort.members.map((member) => `  - ${toYaml(member).trimEnd()}`),
    ...(cohort.brainVersionOverride
      ? [`brainVersionOverride: ${cohort.brainVersionOverride}`]
      : []),
    ...(cohort.bundlesOverride
      ? [
          "bundlesOverride:",
          ...cohort.bundlesOverride.map((bundle) => `  - ${bundle}`),
        ]
      : []),
    ...(cohort.addOverride
      ? ["addOverride:", ...cohort.addOverride.map((id) => `  - ${id}`)]
      : []),
    ...(cohort.removeOverride
      ? ["removeOverride:", ...cohort.removeOverride.map((id) => `  - ${id}`)]
      : []),
    ...(cohort.openaiApiKeyOverride
      ? [`openaiApiKeyOverride: ${cohort.openaiApiKeyOverride}`]
      : []),
    ...(cohort.gitSyncTokenOverride
      ? [`gitSyncTokenOverride: ${cohort.gitSyncTokenOverride}`]
      : []),
    "",
  ].join("\n");
}

async function writeFileIfMissing(
  path: string,
  content: string,
): Promise<boolean> {
  try {
    await writeFile(path, content, { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if (isAlreadyExistsError(error)) {
      return false;
    }
    throw error;
  }
}

function isAlreadyExistsError(error: unknown): boolean {
  return hasErrorCode(error, "EEXIST");
}

function hasErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

function handleToDisplayName(handle: string): string {
  return handle
    .split("-")
    .filter((part) => part.length > 0)
    .map(capitalize)
    .join(" ");
}
