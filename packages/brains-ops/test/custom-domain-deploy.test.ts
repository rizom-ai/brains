import { createTempDir } from "@brains/test-utils";
import { beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { runProcess, runProcessOrThrow } from "@brains/utils/run-process";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
  Encrypter,
  armor,
  generateIdentity,
  identityToRecipient,
} from "age-encryption";

import { initPilotRepo } from "../src/init";
import { encryptPilotSecrets } from "../src/secrets-encrypt";

const opsPackageDir = dirname(import.meta.dir);

async function linkPilotDependencies(repoDir: string): Promise<void> {
  const opsTarget = join(repoDir, "node_modules", "@rizom", "ops");
  await mkdir(dirname(opsTarget), { recursive: true });
  await symlink(opsPackageDir, opsTarget, "dir");

  const ageTarget = join(repoDir, "node_modules", "age-encryption");
  await mkdir(ageTarget, { recursive: true });
  await Promise.all([
    writeFile(
      join(ageTarget, "package.json"),
      '{"name":"age-encryption","type":"module","exports":"./index.js"}\n',
    ),
    writeFile(
      join(ageTarget, "index.js"),
      `export * from ${JSON.stringify(import.meta.resolve("age-encryption"))};\n`,
    ),
  ]);
}

function parseGitHubOutput(content: string): Record<string, string> {
  return Object.fromEntries(
    content
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
}

async function encryptForRecipient(
  plaintext: string,
  recipient: string,
): Promise<string> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient);
  return armor.encode(await encrypter.encrypt(plaintext));
}

async function writeCloudflareFetchMock(preloadPath: string): Promise<void> {
  await writeFile(
    preloadPath,
    `import { appendFileSync } from "node:fs";

const fetchLogPath = process.env.FETCH_LOG;
if (!fetchLogPath) throw new Error("FETCH_LOG is required");

globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  const method = init.method ?? "GET";
  appendFileSync(fetchLogPath, method + " " + url + "\\n");

  const payload = url.includes("?")
    ? { success: true, result: [{ id: "existing-record" }] }
    : {
        success: true,
        result: {
          id: "existing-record",
          name: "docs.rizom.ai",
          type: "A",
          content: "192.0.2.1",
        },
        errors: [],
        messages: [],
      };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
`,
  );
}

/** A new pilot repo with one user, alice, and what her config resolves to. */
async function resolveAlice(files: {
  user: string;
  brain: string;
}): Promise<Record<string, string>> {
  const root = await createTempDir("brains-ops-resolve-user-");
  const repo = join(root, "rover-pilot");
  const outputPath = join(root, "github-output.txt");

  await initPilotRepo(repo);
  await linkPilotDependencies(repo);
  await mkdir(join(repo, "users", "alice"), { recursive: true });
  await writeFile(
    join(repo, "users", "alice", ".env"),
    "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=example/content\n",
  );
  await writeFile(join(repo, "users", "alice.yaml"), files.user);
  await writeFile(join(repo, "users", "alice", "brain.yaml"), files.brain);
  await writeFile(outputPath, "");

  await runProcessOrThrow(
    [process.execPath, "deploy/scripts/resolve-user-config.ts"],
    {
      cwd: repo,
      env: {
        ...process.env,
        HANDLE: "alice",
        GITHUB_REPOSITORY: "rizom-ai/rover-pilot",
        GITHUB_OUTPUT: outputPath,
        CF_ZONE_ID: "shared-zone",
      },
    },
  );
  return parseGitHubOutput(await readFile(outputPath, "utf8"));
}

const plainUser = "handle: alice\ndiscord:\n  enabled: false\n";

// Each case starts the deploy script in a process of its own, so each is a
// test of its own: one test for all of them takes as long as their sum.
describe("rover-pilot custom-domain deploy scripts", () => {
  it.each([
    {
      label: "fleet domain",
      domain: "alice.example.com",
      expectedPreview: "alice-preview.example.com",
      expectedWww: "",
      expectedZoneId: "shared-zone",
    },
    {
      label: "shared-zone subdomain different from the handle",
      domain: "team.example.com",
      expectedPreview: "team-preview.example.com",
      expectedWww: "",
      expectedZoneId: "shared-zone",
    },
    {
      label: "pilot-zone apex",
      domain: "example.com",
      expectedPreview: "preview.example.com",
      expectedWww: "www.example.com",
      expectedZoneId: "shared-zone",
    },
    {
      label: "subdomain with its own delegated zone",
      domain: "project.example.com",
      expectedPreview: "project-preview.example.com",
      expectedWww: "www.project.example.com",
      expectedZoneId: "alice-zone",
    },
    {
      label: "foreign domain",
      domain: "yeehaa.io",
      expectedPreview: "preview.yeehaa.io",
      expectedWww: "www.yeehaa.io",
      expectedZoneId: "alice-zone",
    },
    {
      label: "custom apex beginning with the user handle",
      domain: "alice.io",
      expectedPreview: "preview.alice.io",
      expectedWww: "www.alice.io",
      expectedZoneId: "alice-zone",
    },
  ])("resolves the aliases of a $label", async (testCase) => {
    const output = await resolveAlice({
      user: [
        "handle: alice",
        ...(testCase.domain === "alice.example.com"
          ? []
          : [`domainOverride: ${testCase.domain}`]),
        ...(testCase.expectedZoneId === "shared-zone"
          ? []
          : ["cloudflareZoneId: alice-zone"]),
        "discord:",
        "  enabled: false",
        "",
      ].join("\n"),
      brain: `brain: brain\ndomain: ${testCase.domain}\nbundles:\n  - core\n`,
    });

    expect(output["preview_domain"]).toBe(testCase.expectedPreview);
    expect(output["www_domain"]).toBe(testCase.expectedWww);
    expect(output["cloudflare_zone_id"]).toBe(testCase.expectedZoneId);
  });

  it.each([
    { bundles: ["core", "chat"], enabled: "false" },
    { bundles: ["core", "chat", "matrix"], enabled: "true" },
  ])(
    "answers $enabled to the homeserver for bundles $bundles",
    async ({ bundles, enabled }) => {
      const output = await resolveAlice({
        user: plainUser,
        brain: [
          "brain: brain",
          "domain: alice.example.com",
          "bundles:",
          ...bundles.map((bundle) => `  - ${bundle}`),
          "",
        ].join("\n"),
      });
      expect(output["matrix_enabled"]).toBe(enabled);
    },
  );

  it.each([
    { label: "none without a local model", models: [], expected: "" },
    {
      label: "the only one",
      models: [
        "model: gpt-6-luna",
        "embeddingModel: local:embeddinggemma-2:270m",
      ],
      expected: "embeddinggemma-2:270m",
    },
    {
      label: "each of several",
      models: [
        "model: local:qwen3:30b-a3b",
        "answerModel: local:qwen3:30b-a3b-instruct-2507-q4_K_M",
        "embeddingModel: local:embeddinggemma-2:270m",
      ],
      expected:
        "qwen3:30b-a3b,qwen3:30b-a3b-instruct-2507-q4_K_M,embeddinggemma-2:270m",
    },
  ])(
    "names the local models brain.yaml opts into: $label",
    async ({ models, expected }) => {
      const output = await resolveAlice({
        user: plainUser,
        brain: ["brain: brain", "domain: alice.rizom.ai", ...models, ""].join(
          "\n",
        ),
      });
      expect(output["local_models"]).toBe(expected);
    },
  );

  it("loads the generated predeploy backup without private workspace dependencies", async () => {
    const root = await createTempDir("brains-ops-predeploy-import-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);
    const output = await runProcessOrThrow(
      [
        process.execPath,
        "-e",
        'await import("./deploy/scripts/create-predeploy-backup.ts")',
      ],
      { cwd: repo },
    );

    expect(output).toBe("");
  });

  it("accepts Cloudflare's object result for a successful DNS upsert", async () => {
    const root = await createTempDir("brains-ops-cloudflare-dns-");
    const repo = join(root, "rover-pilot");
    const preloadPath = join(root, "mock-cloudflare.mjs");
    const fetchLogPath = join(root, "fetch.log");

    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await writeCloudflareFetchMock(preloadPath);

    const result = await runProcess(
      [
        process.execPath,
        "--preload",
        preloadPath,
        "deploy/scripts/update-dns.ts",
      ],
      {
        cwd: repo,
        env: {
          ...process.env,
          CF_API_TOKEN: "cloudflare-token",
          CF_ZONE_ID: "cloudflare-zone",
          BRAIN_DOMAIN: "docs.rizom.ai",
          SERVER_IP: "192.0.2.1",
          FETCH_LOG: fetchLogPath,
        },
      },
    );
    if (result.exitCode !== 0) {
      throw new Error(result.stderr);
    }

    expect(await readFile(fetchLogPath, "utf8")).toContain(
      "PUT https://api.cloudflare.com/client/v4/zones/cloudflare-zone/dns_records/existing-record",
    );
  });
});

describe("rover-pilot custom-domain TLS", () => {
  interface Pems {
    certificatePem: string;
    privateKeyPem: string;
    wrongKey: string;
  }
  let pems: Pems;
  let repo: string;
  let envPath: string;
  let outputPath: string;
  let identity: string;
  let recipient: string;

  beforeAll(async () => {
    const root = await createTempDir("brains-ops-tls-pems-");
    const certificatePath = join(root, "origin.pem");
    const privateKeyPath = join(root, "origin.key");
    const otherKeyPath = join(root, "other.key");
    await runProcessOrThrow([
      "openssl",
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-subj",
      "/CN=alice.example.invalid",
      "-days",
      "60",
      "-addext",
      "basicConstraints=critical,CA:FALSE",
      "-keyout",
      privateKeyPath,
      "-out",
      certificatePath,
    ]);
    await runProcessOrThrow([
      "openssl",
      "genpkey",
      "-algorithm",
      "RSA",
      "-out",
      otherKeyPath,
    ]);
    pems = {
      certificatePem: await readFile(certificatePath, "utf8"),
      privateKeyPem: await readFile(privateKeyPath, "utf8"),
      wrongKey: await readFile(otherKeyPath, "utf8"),
    };
    identity = await generateIdentity();
    recipient = await identityToRecipient(identity);
  });

  beforeEach(async () => {
    const root = await createTempDir("brains-ops-tls-decrypt-");
    repo = join(root, "rover-pilot");
    envPath = join(root, "github-env.txt");
    outputPath = join(root, "github-output.txt");
    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await writeFile(
      join(repo, "pilot.yaml"),
      (await readFile(join(repo, "pilot.yaml"), "utf8")).replace(
        /^agePublicKey: .*$/m,
        `agePublicKey: ${recipient}`,
      ),
    );
    await writeFile(join(repo, "users", "alice.yaml"), plainUser);
  });

  const writeSecrets = async (plaintext: string): Promise<void> =>
    writeFile(
      join(repo, "users", "alice.secrets.yaml.age"),
      await encryptForRecipient(plaintext, recipient),
    );

  const runDecrypt = async (
    expectedError?: string,
    ageSecretKey: string = identity,
  ): Promise<string> => {
    await Promise.all([writeFile(envPath, ""), writeFile(outputPath, "")]);

    const result = await runProcess(
      [process.execPath, "deploy/scripts/decrypt-user-secrets.ts", "alice"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_ACTIONS: "true",
          AGE_SECRET_KEY: ageSecretKey,
          GITHUB_ENV: envPath,
          GITHUB_OUTPUT: outputPath,
          CERTIFICATE_PEM: "shared-certificate",
          PRIVATE_KEY_PEM: "shared-private-key",
        },
      },
    );
    expect(result.exitCode).toBe(expectedError ? 1 : 0);
    if (expectedError) {
      expect(result.stdout.length).toBe(0);
      expect(result.stderr.includes(expectedError)).toBe(true);
      expect(
        /BEGIN (?:CERTIFICATE|PRIVATE KEY)|secret-sentinel/.test(result.stderr),
      ).toBe(false);
      expect(result.stderr.includes(ageSecretKey)).toBe(false);
    }

    return readFile(envPath, "utf8");
  };

  it("never shows an age key it cannot use", async () => {
    await writeSecrets("atprotoAppPassword: app-password\n");
    const lastCharacter = identity.endsWith("Q") ? "P" : "Q";
    const passedOn = await runDecrypt(
      "AGE_SECRET_KEY is not a valid age key",
      identity.slice(0, -1) + lastCharacter,
    );
    expect(passedOn).toBe("");
  });

  it("round-trips real PEM files", async () => {
    const { certificatePem, privateKeyPem } = pems;
    await writeFile(
      join(repo, "users", "alice.secrets.yaml"),
      JSON.stringify({ certificatePem, privateKeyPem }),
    );
    await encryptPilotSecrets(repo, "alice", { logger: () => {} });
    const customTlsEnv = await runDecrypt();

    expect(customTlsEnv.includes("CERTIFICATE_PEM<<EOF_CERTIFICATE_PEM_")).toBe(
      true,
    );
    expect(customTlsEnv.includes(certificatePem.trim())).toBe(true);
    expect(customTlsEnv.includes("PRIVATE_KEY_PEM<<EOF_PRIVATE_KEY_PEM_")).toBe(
      true,
    );
    expect(customTlsEnv.includes(privateKeyPem.trim())).toBe(true);
  });

  it("accepts a certificate chain with escaped line breaks", async () => {
    const chain = pems.certificatePem + pems.certificatePem;
    await writeSecrets(
      JSON.stringify({
        certificatePem: chain.replaceAll("\n", "\\n"),
        privateKeyPem: pems.privateKeyPem,
      }),
    );
    expect((await runDecrypt()).includes(chain.trim())).toBe(true);
  });

  it("leaves shared TLS env untouched when absent", async () => {
    await writeSecrets("atprotoAppPassword: app-password\n");
    const sharedTlsEnv = await runDecrypt();

    expect(sharedTlsEnv).toContain("ATPROTO_APP_PASSWORD=app-password");
    expect(sharedTlsEnv).not.toContain("CERTIFICATE_PEM");
    expect(sharedTlsEnv).not.toContain("PRIVATE_KEY_PEM");
  });

  const invalidBlock =
    "-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----";

  type Pair = Record<string, unknown>;
  it.each<[label: string, pair: (pems: Pems) => Pair]>([
    [
      "a blank key",
      ({ certificatePem }): Pair => ({ certificatePem, privateKeyPem: "  " }),
    ],
    [
      "a certificate of only a line break",
      ({ privateKeyPem }): Pair => ({ certificatePem: "\\n", privateKeyPem }),
    ],
    [
      "values that are not text",
      (): Pair => ({ certificatePem: null, privateKeyPem: false }),
    ],
    [
      "two empty values",
      (): Pair => ({ certificatePem: "", privateKeyPem: "" }),
    ],
    ["no key", ({ certificatePem }): Pair => ({ certificatePem })],
    ["an empty key and no certificate", (): Pair => ({ privateKeyPem: "" })],
    [
      "another certificate's key",
      ({ certificatePem, wrongKey }): Pair => ({
        certificatePem,
        privateKeyPem: wrongKey,
      }),
    ],
    [
      "two keys",
      ({ certificatePem, privateKeyPem, wrongKey }): Pair => ({
        certificatePem,
        privateKeyPem: privateKeyPem + wrongKey,
      }),
    ],
    [
      "a key among the certificates",
      ({ certificatePem, privateKeyPem, wrongKey }): Pair => ({
        certificatePem: certificatePem + wrongKey,
        privateKeyPem,
      }),
    ],
    [
      "an invalid certificate in the chain",
      ({ certificatePem, privateKeyPem }): Pair => ({
        certificatePem: certificatePem + invalidBlock,
        privateKeyPem,
      }),
    ],
    [
      "an invalid certificate",
      ({ privateKeyPem }): Pair => ({
        certificatePem: invalidBlock,
        privateKeyPem,
      }),
    ],
  ])("refuses %s", async (_label, pair) => {
    await writeSecrets(
      JSON.stringify({ atprotoAppPassword: "secret-sentinel", ...pair(pems) }),
    );
    expect((await runDecrypt("Custom-domain TLS")).length).toBe(0);
    expect((await readFile(outputPath)).length).toBe(0);
  });
});
