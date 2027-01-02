import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
  Decrypter,
  armor,
  generateIdentity,
  identityToRecipient,
} from "age-encryption";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";

import { encryptPilotSecrets } from "../src/secrets-encrypt";
import { addPilotUser } from "../src/user-add";

const secretsSchema = z.record(z.string(), z.string());

function parseSecretsYaml(content: string): Record<string, string> {
  const result = parseYamlDocument(content, secretsSchema);
  if (!result.ok)
    throw new Error(`expected a secrets mapping: ${result.error}`);
  return result.data;
}

async function createPilotRepo(files: Record<string, string>): Promise<string> {
  const root = await createTempDir("brains-ops-secrets-");

  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = join(root, relativePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content);
  }

  return root;
}

async function decryptYamlFile(
  path: string,
  identity: string,
): Promise<string> {
  const armored = await readFile(path, "utf8");
  const decoded = armor.decode(armored);
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity);
  return decrypter.decrypt(decoded, "text");
}

describe("encryptPilotSecrets", () => {
  it("encrypts per-user plaintext secrets and override-only secrets to an .age file", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: SHARED_AI_KEY
gitSyncToken: SHARED_GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/alice.yaml": `handle: alice
discord:
  enabled: true
openaiApiKeyOverride: ALICE_AI_KEY
`,
      "cohorts/canary.yaml": `gitSyncTokenOverride: CANARY_GIT_SYNC_TOKEN
members:
  - alice
`,
      ".env.local": [
        "ALICE_AI_KEY=alice-ai-key",
        "CANARY_GIT_SYNC_TOKEN=git-token",
        "",
      ].join("\n"),
      "users/alice.secrets.yaml": [
        "discordBotToken: discord-token",
        "discordPublicKey: discord-public-key",
        "discordApplicationId: discord-application-id",
        "",
      ].join("\n"),
    });

    const result = await encryptPilotSecrets(root, "alice");

    expect([...result.encryptedKeys].sort()).toEqual([
      "discordApplicationId",
      "discordBotToken",
      "discordPublicKey",
      "gitSyncToken",
      "openaiApiKey",
    ]);
    expect(result.deletedPlaintext).toBe(true);

    const decrypted = await decryptYamlFile(
      join(root, "users/alice.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).toContain("openaiApiKey: alice-ai-key");
    expect(decrypted).toContain("gitSyncToken: git-token");
    expect(decrypted).toContain("discordBotToken: discord-token");
    expect(decrypted).toContain("discordPublicKey: discord-public-key");
    expect(decrypted).toContain("discordApplicationId: discord-application-id");
    expect(decrypted).not.toContain("mcpAuthToken:");
  });

  it("encrypts optional certificate secrets when provided", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/rizom-ai.yaml": `handle: rizom-ai
domainOverride: rizom.ai
discord:
  enabled: false
`,
      "cohorts/rizom-ai.yaml": `members:
  - rizom-ai
`,
      "users/rizom-ai.secrets.yaml": [
        'certificatePem: "-----BEGIN CERTIFICATE-----\\nCERT\\n-----END CERTIFICATE-----\\n"',
        'privateKeyPem: "-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----\\n"',
        "",
      ].join("\n"),
    });

    const result = await encryptPilotSecrets(root, "rizom-ai");

    expect([...result.encryptedKeys].sort()).toEqual([
      "certificatePem",
      "privateKeyPem",
    ]);

    const decrypted = await decryptYamlFile(
      join(root, "users/rizom-ai.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).toContain("certificatePem:");
    expect(decrypted).toContain("CERT");
    expect(decrypted).toContain("privateKeyPem:");
    expect(decrypted).toContain("KEY");
  });

  it("keeps origin credentials together and scoped to the selected user", async () => {
    const identity = await generateIdentity();
    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: example
contentRepoPrefix: fleet-
domainSuffix: .example.invalid
bundles: [core]
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${await identityToRecipient(identity)}
`,
      "users/alice.yaml": "handle: alice\ndiscord: { enabled: false }\n",
      "cohorts/canary.yaml": "members: [alice]\n",
      "users/alice.secrets.yaml": "resendApiKey: newsletter\n",
    });
    const staged = join(root, "users/alice.secrets.yaml");
    const encrypted = `${staged}.age`;
    const env = {
      AGE_SECRET_KEY: identity,
      CERTIFICATE_PEM: "fleet-cert",
      PRIVATE_KEY_PEM: "fleet-key",
    };
    const encrypt = (): ReturnType<typeof encryptPilotSecrets> =>
      encryptPilotSecrets(root, "alice", { env });
    const failure = async (): Promise<string> =>
      String(await encrypt().catch((error: unknown) => error));
    expect(await failure()).toContain("per-user TLS");
    expect(await readFile(staged, "utf8")).toBe("resendApiKey: newsletter\n");
    await writeFile(
      join(root, ".env.local"),
      "CERTIFICATE_PEM_FILE=missing.pem\nPRIVATE_KEY_PEM_FILE=missing.key\n",
    );
    const error = await encryptPilotSecrets(root, "alice", { env: {} }).catch(
      (err: unknown) => err,
    );
    expect(String(error)).toContain("per-user TLS");
    const pair = "certificatePem: alice-cert\nprivateKeyPem: alice-key\n";
    await writeFile(staged, pair);
    await encrypt();
    await writeFile(staged, "resendApiKey: newsletter\n");
    await encrypt();
    expect(
      parseSecretsYaml(await decryptYamlFile(encrypted, identity)),
    ).toEqual({
      certificatePem: "alice-cert",
      privateKeyPem: "alice-key",
      resendApiKey: "newsletter",
    });
    const before = await readFile(encrypted, "utf8");
    for (const partial of [
      "certificatePem: next\n",
      "privateKeyPem: next\n",
      "certificatePem: next\nprivateKeyPem: '  '\n",
      "certificatePem: '\\n'\nprivateKeyPem: next\n",
    ]) {
      await writeFile(staged, partial);
      expect(await failure()).toContain(
        "both certificatePem and privateKeyPem",
      );
      expect(await readFile(staged, "utf8")).toBe(partial);
      expect(await readFile(encrypted, "utf8")).toBe(before);
    }
    await writeFile(staged, "certificatePem: 42\nprivateKeyPem: 23\n");
    expect(await failure()).toContain(
      "Expected a string for each per-user TLS value",
    );
    expect(await readFile(encrypted, "utf8")).toBe(before);
    await writeFile(staged, pair.replaceAll("alice-", "next-"));
    await encrypt();
    expect(
      parseSecretsYaml(await decryptYamlFile(encrypted, identity)),
    ).toEqual({
      certificatePem: "next-cert",
      privateKeyPem: "next-key",
      resendApiKey: "newsletter",
    });
  });

  it("encrypts optional ATProto app password when provided", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/smoke.yaml": `handle: smoke
discord:
  enabled: false
`,
      "cohorts/smoke.yaml": `members:
  - smoke
`,
      "users/smoke.secrets.yaml": "atprotoAppPassword: app-password\n",
    });

    const result = await encryptPilotSecrets(root, "smoke");

    expect(result.encryptedKeys).toEqual(["atprotoAppPassword"]);

    const decrypted = await decryptYamlFile(
      join(root, "users/smoke.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).toContain("atprotoAppPassword: app-password");
    expect(decrypted).not.toContain("atprotoIdentifier:");
  });

  it("merges existing encrypted secrets when adding a new per-user secret", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/smoke.yaml": `handle: smoke
discord:
  enabled: true
`,
      "cohorts/smoke.yaml": `members:
  - smoke
`,
      "users/smoke.secrets.yaml": [
        "discordBotToken: discord-token",
        "discordPublicKey: discord-public-key",
        "discordApplicationId: discord-application-id",
        "",
      ].join("\n"),
    });

    await encryptPilotSecrets(root, "smoke");
    await writeFile(
      join(root, "users/smoke.secrets.yaml"),
      "atprotoAppPassword: app-password\n",
    );

    const result = await encryptPilotSecrets(root, "smoke", {
      env: { AGE_SECRET_KEY: identity },
    });

    expect([...result.encryptedKeys].sort()).toEqual([
      "atprotoAppPassword",
      "discordApplicationId",
      "discordBotToken",
      "discordPublicKey",
    ]);

    const decrypted = await decryptYamlFile(
      join(root, "users/smoke.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).toContain("discordBotToken: discord-token");
    expect(decrypted).toContain("atprotoAppPassword: app-password");
  });

  it("round-trips long PEM secrets byte-identically through a merge", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    // Realistic single-line PEM with escaped newlines: long enough that a
    // YAML dump folds it across physical lines, and with no spaces to fold on.
    const certificatePem = `-----BEGIN CERTIFICATE-----\\n${"MIICmzCCAYMCBgGB".repeat(100)}\\n-----END CERTIFICATE-----\\n`;
    const privateKeyPem = `-----BEGIN PRIVATE KEY-----\\n${"MIIEvQIBADANBg".repeat(100)}\\n-----END PRIVATE KEY-----\\n`;

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/rizom-ai.yaml": `handle: rizom-ai
domainOverride: rizom.ai
discord:
  enabled: false
`,
      "cohorts/rizom-ai.yaml": `members:
  - rizom-ai
`,
      "users/rizom-ai.secrets.yaml": [
        `certificatePem: ${certificatePem}`,
        `privateKeyPem: ${privateKeyPem}`,
        "",
      ].join("\n"),
    });

    await encryptPilotSecrets(root, "rizom-ai");
    await writeFile(
      join(root, "users/rizom-ai.secrets.yaml"),
      "atprotoAppPassword: app-password\n",
    );

    const result = await encryptPilotSecrets(root, "rizom-ai", {
      env: { AGE_SECRET_KEY: identity },
    });

    expect([...result.encryptedKeys].sort()).toEqual([
      "atprotoAppPassword",
      "certificatePem",
      "privateKeyPem",
    ]);

    const decrypted = parseSecretsYaml(
      await decryptYamlFile(
        join(root, "users/rizom-ai.secrets.yaml.age"),
        identity,
      ),
    );
    expect(decrypted["certificatePem"]).toBe(certificatePem);
    expect(decrypted["privateKeyPem"]).toBe(privateKeyPem);
    expect(decrypted["atprotoAppPassword"]).toBe("app-password");
  });

  it("keeps long PEM secrets byte-identical across repeated re-encryption", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const certificatePem = `-----BEGIN CERTIFICATE-----\\n${"MIICmzCCAYMCBgGB".repeat(100)}\\n-----END CERTIFICATE-----\\n`;

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/rizom-ai.yaml": `handle: rizom-ai
domainOverride: rizom.ai
discord:
  enabled: false
`,
      "cohorts/rizom-ai.yaml": `members:
  - rizom-ai
`,
      "users/rizom-ai.secrets.yaml": `certificatePem: ${certificatePem}\nprivateKeyPem: ${certificatePem}\n`,
    });

    await encryptPilotSecrets(root, "rizom-ai");
    await encryptPilotSecrets(root, "rizom-ai", {
      env: { AGE_SECRET_KEY: identity },
    });
    await encryptPilotSecrets(root, "rizom-ai", {
      env: { AGE_SECRET_KEY: identity },
    });

    const decrypted = parseSecretsYaml(
      await decryptYamlFile(
        join(root, "users/rizom-ai.secrets.yaml.age"),
        identity,
      ),
    );
    expect(decrypted["certificatePem"]).toBe(certificatePem);
  });

  it("fails loudly when an existing plaintext staging file cannot be parsed", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/alice.yaml": `handle: alice
discord:
  enabled: false
`,
      "cohorts/canary.yaml": `members:
  - alice
`,
      "users/alice.secrets.yaml": 'atprotoAppPassword: "unterminated\n',
    });

    try {
      await encryptPilotSecrets(root, "alice");
      expect.unreachable("expected encryptPilotSecrets to fail");
    } catch (error) {
      expect(String(error)).toContain("users/alice.secrets.yaml");
      expect(String(error)).toContain("Unable to parse");
    }
  });

  it("encrypts zero per-user secrets for a Discord-disabled user", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
    });
    await addPilotUser(root, "alice", { cohort: "canary" });

    const result = await encryptPilotSecrets(root, "alice");

    expect(result.encryptedKeys).toEqual([]);
    expect(
      parseSecretsYaml(
        await decryptYamlFile(
          join(root, "users/alice.secrets.yaml.age"),
          identity,
        ),
      ),
    ).toEqual({});
  });

  it("supports dry-run without writing files", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/alice.yaml": `handle: alice
discord:
  enabled: false
`,
      "cohorts/canary.yaml": `members:
  - alice
`,
      ".env.local": "OPENAI_API_KEY=shared-ai\n",
    });

    const logs: string[] = [];
    const result = await encryptPilotSecrets(root, "alice", {
      dryRun: true,
      logger: (message) => logs.push(message),
    });

    expect(result.dryRun).toBe(true);
    expect(result.encryptedKeys).toEqual([]);
    expect(logs[0]).toContain("would encrypt 0 secrets");
    expect(logs[1]).toContain("shared defaults only");
  });

  it("autogenerates a plaintext per-user secrets template when required secrets are missing", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: SHARED_AI_KEY
gitSyncToken: SHARED_GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/alice.yaml": `handle: alice
discord:
  enabled: true
openaiApiKeyOverride: ALICE_AI_KEY
`,
      "cohorts/canary.yaml": `members:
  - alice
`,
    });

    try {
      await encryptPilotSecrets(root, "alice");
      expect.unreachable("expected encryptPilotSecrets to fail");
    } catch (error) {
      expect(String(error)).toContain(
        "Created users/alice.secrets.yaml; fill it in and rerun secrets:encrypt",
      );
    }

    const plaintextTemplate = await readFile(
      join(root, "users/alice.secrets.yaml"),
      "utf8",
    );
    expect(plaintextTemplate).toContain("# local per-user secret staging file");
    expect(plaintextTemplate).toContain("openaiApiKey: ");
    expect(plaintextTemplate).toContain("discordBotToken: ");
    expect(plaintextTemplate).toContain("discordPublicKey: ");
    expect(plaintextTemplate).toContain("discordApplicationId: ");
    expect(plaintextTemplate).not.toContain("gitSyncToken: ");
  });

  describe("with one user's credentials in the operator's environment", () => {
    /** A fleet whose users each have a bot, and the operator's own shell. */
    async function fleet(envLocal: string): Promise<{
      root: string;
      encrypt: (
        handle: string,
        staged?: string,
      ) => Promise<{ secrets: Record<string, string>; said: string[] }>;
    }> {
      const identity = await generateIdentity();
      const root = await createPilotRepo({
        "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${await identityToRecipient(identity)}
`,
        "users/alice.yaml": "handle: alice\ndiscord:\n  enabled: true\n",
        "users/bob.yaml": "handle: bob\ndiscord:\n  enabled: true\n",
        "cohorts/canary.yaml": "members:\n  - alice\n  - bob\n",
        ".env.local": envLocal,
      });
      return {
        root,
        encrypt: async (
          handle,
          staged,
        ): Promise<{ secrets: Record<string, string>; said: string[] }> => {
          if (staged !== undefined)
            await writeFile(join(root, `users/${handle}.secrets.yaml`), staged);
          const said: string[] = [];
          await encryptPilotSecrets(root, handle, {
            env: { AGE_SECRET_KEY: identity },
            logger: (line) => said.push(line),
          });
          const secrets = await decryptYamlFile(
            join(root, `users/${handle}.secrets.yaml.age`),
            identity,
          );
          return { secrets: parseSecretsYaml(secrets), said };
        },
      };
    }

    const bots = (user: string): Record<string, string> => ({
      discordBotToken: `${user}-bot`,
      discordPublicKey: `${user}-public-key`,
      discordApplicationId: `${user}-application`,
      atprotoAppPassword: `${user}-app-password`,
    });
    const staged = (user: string): string =>
      Object.entries(bots(user))
        .map(([key, value]) => `${key}: ${value}\n`)
        .join("");
    const alicesInTheShell = [
      "DISCORD_BOT_TOKEN=alice-bot",
      "DISCORD_PUBLIC_KEY=alice-public-key",
      "DISCORD_APPLICATION_ID=alice-application",
      "ATPROTO_APP_PASSWORD=alice-app-password",
      "",
    ].join("\n");

    it("keeps another user's own when something else of theirs changes", async () => {
      const { encrypt } = await fleet(alicesInTheShell);
      await encrypt("bob", staged("bob"));

      const { secrets, said } = await encrypt(
        "bob",
        "resendApiKey: bob-resend\n",
      );

      expect(secrets).toEqual({ ...bots("bob"), resendApiKey: "bob-resend" });
      // Somebody who changes a token there has to hear that it did nothing.
      expect(said).toContain(
        "Not used: DISCORD_BOT_TOKEN, DISCORD_PUBLIC_KEY, DISCORD_APPLICATION_ID, ATPROTO_APP_PASSWORD from your environment or .env.local. Each belongs to one user: to change one, put it in users/bob.secrets.yaml.",
      );
    });

    it("gives a new user none of them, and says where theirs go", async () => {
      const { root, encrypt } = await fleet(alicesInTheShell);

      await expect(encrypt("bob")).rejects.toThrow(
        "Created users/bob.secrets.yaml; fill it in and rerun secrets:encrypt. Missing required secret value for discordBotToken. Set it in users/<handle>.secrets.yaml before running secrets:encrypt.",
      );
      expect(
        await readFile(join(root, "users/bob.secrets.yaml"), "utf8"),
      ).toContain(
        "discordBotToken: \ndiscordPublicKey: \ndiscordApplicationId: ",
      );
    });

    it("says nothing of them when there are none, or the user's are staged", async () => {
      const quiet = await fleet("");
      const { said } = await quiet.encrypt("bob", staged("bob"));
      expect(said.join("\n")).not.toContain("Not used");

      const { encrypt } = await fleet(alicesInTheShell);
      const alice = await encrypt("alice", staged("alice"));
      expect(alice.said.join("\n")).not.toContain("Not used");
      expect(alice.secrets).toEqual(bots("alice"));
    });
  });

  it("encrypts an optional Resend API key from the user's secrets file and keeps it on later merges", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/smoke.yaml": `handle: smoke
discord:
  enabled: false
`,
      "cohorts/smoke.yaml": `members:
  - smoke
`,
      "users/smoke.secrets.yaml": "resendApiKey: re_newsletter\n",
    });

    const first = await encryptPilotSecrets(root, "smoke");
    expect(first.encryptedKeys).toEqual(["resendApiKey"]);

    await writeFile(
      join(root, "users/smoke.secrets.yaml"),
      "atprotoAppPassword: app-password\n",
    );
    const second = await encryptPilotSecrets(root, "smoke", {
      env: { AGE_SECRET_KEY: identity },
    });
    expect([...second.encryptedKeys].sort()).toEqual([
      "atprotoAppPassword",
      "resendApiKey",
    ]);

    const decrypted = await decryptYamlFile(
      join(root, "users/smoke.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).toContain("resendApiKey: re_newsletter");
  });

  it("never takes a user's Resend API key from the operator's environment", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);

    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/alice.yaml": `handle: alice
discord:
  enabled: false
`,
      "cohorts/canary.yaml": `members:
  - alice
`,
      ".env.local": "RESEND_API_KEY=re_operator\n",
    });

    const result = await encryptPilotSecrets(root, "alice", {
      env: { RESEND_API_KEY: "re_operator_shell" },
    });

    expect(result.encryptedKeys).toEqual([]);
    const decrypted = await decryptYamlFile(
      join(root, "users/alice.secrets.yaml.age"),
      identity,
    );
    expect(decrypted).not.toContain("re_operator");
  });

  it("keeps a brain's encryption key when it re-encrypts its secrets", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/smoke.yaml": "handle: smoke\ndiscord:\n  enabled: false\n",
      "cohorts/smoke.yaml": "members:\n  - smoke\n",
      "users/smoke.secrets.yaml":
        "brainEncryptionKey: the-brains-own-encryption-key-0123456789\n",
    });
    await encryptPilotSecrets(root, "smoke");

    await writeFile(
      join(root, "users/smoke.secrets.yaml"),
      "resendApiKey: re_newsletter\n",
    );
    await encryptPilotSecrets(root, "smoke", {
      env: { AGE_SECRET_KEY: identity },
    });

    const decrypted = parseSecretsYaml(
      await decryptYamlFile(
        join(root, "users/smoke.secrets.yaml.age"),
        identity,
      ),
    );
    expect(decrypted["brainEncryptionKey"]).toBe(
      "the-brains-own-encryption-key-0123456789",
    );
    expect(decrypted["resendApiKey"]).toBe("re_newsletter");
  });

  it("refuses to replace secrets it cannot read, which would lose the brain's encryption key", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await createPilotRepo({
      "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
      "users/smoke.yaml": "handle: smoke\ndiscord:\n  enabled: false\n",
      "cohorts/smoke.yaml": "members:\n  - smoke\n",
      "users/smoke.secrets.yaml":
        "brainEncryptionKey: the-brains-own-encryption-key-0123456789\n",
    });
    await encryptPilotSecrets(root, "smoke");
    const before = await readFile(
      join(root, "users/smoke.secrets.yaml.age"),
      "utf8",
    );
    await writeFile(
      join(root, "users/smoke.secrets.yaml"),
      "resendApiKey: re_newsletter\n",
    );

    const error = await encryptPilotSecrets(root, "smoke").then(
      () => undefined,
      (failure: unknown) => failure,
    );

    expect(String(error)).toContain("age identity");
    expect(
      await readFile(join(root, "users/smoke.secrets.yaml.age"), "utf8"),
    ).toBe(before);
  });
});
