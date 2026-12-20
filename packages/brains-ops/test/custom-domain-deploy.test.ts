import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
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

describe("rover-pilot custom-domain deploy scripts", () => {
  it("resolves fleet and custom domain aliases without confusing matching handles", async () => {
    const root = await createTempDir("brains-ops-domains-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", ".env"),
      "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=example/content\n",
    );

    const cases = [
      {
        label: "fleet domain",
        domain: "alice.rizom.ai",
        expectedPreview: "alice-preview.rizom.ai",
        expectedWww: "",
        expectedZoneId: "shared-zone",
      },
      {
        label: "shared-zone subdomain different from the handle",
        domain: "team.rizom.ai",
        expectedPreview: "team-preview.rizom.ai",
        expectedWww: "",
        expectedZoneId: "shared-zone",
      },
      {
        label: "pilot-zone apex",
        domain: "rizom.ai",
        expectedPreview: "preview.rizom.ai",
        expectedWww: "www.rizom.ai",
        expectedZoneId: "shared-zone",
      },
      {
        label: "subdomain with its own delegated zone",
        domain: "project.rizom.ai",
        expectedPreview: "project-preview.rizom.ai",
        expectedWww: "www.project.rizom.ai",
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
    ] as const;

    for (const testCase of cases) {
      await writeFile(
        join(repo, "users", "alice.yaml"),
        [
          "handle: alice",
          ...(testCase.domain === "alice.rizom.ai"
            ? []
            : [`domainOverride: ${testCase.domain}`]),
          ...(testCase.expectedZoneId === "shared-zone"
            ? []
            : ["cloudflareZoneId: alice-zone"]),
          "discord:",
          "  enabled: false",
          "",
        ].join("\n"),
      );
      await writeFile(
        join(repo, "users", "alice", "brain.yaml"),
        `brain: brain\ndomain: ${testCase.domain}\nbundles:\n  - core\n`,
      );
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

      const output = parseGitHubOutput(await readFile(outputPath, "utf8"));
      expect(output["preview_domain"], testCase.label).toBe(
        testCase.expectedPreview,
      );
      expect(output["www_domain"], testCase.label).toBe(testCase.expectedWww);
      expect(output["cloudflare_zone_id"], testCase.label).toBe(
        testCase.expectedZoneId,
      );
    }
  });

  it("turns the homeserver on when brain.yaml's bundles include matrix", async () => {
    const root = await createTempDir("brains-ops-matrix-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", ".env"),
      "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=example/content\n",
    );
    await writeFile(
      join(repo, "users", "alice.yaml"),
      "handle: alice\ndiscord:\n  enabled: false\n",
    );

    const matrixFor = async (brainYaml: string): Promise<string> => {
      await writeFile(join(repo, "users", "alice", "brain.yaml"), brainYaml);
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
      return (
        parseGitHubOutput(await readFile(outputPath, "utf8"))[
          "matrix_enabled"
        ] ?? "missing"
      );
    };

    expect(
      await matrixFor(
        "brain: brain\ndomain: alice.rizom.ai\nbundles:\n  - core\n  - chat\n",
      ),
    ).toBe("false");
    expect(
      await matrixFor(
        "brain: brain\ndomain: alice.rizom.ai\nbundles:\n  - core\n  - chat\n  - matrix\n",
      ),
    ).toBe("true");
  });

  it("names the local models brain.yaml opts into, and none otherwise", async () => {
    const root = await createTempDir("brains-ops-local-models-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", ".env"),
      "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=example/content\n",
    );
    await writeFile(
      join(repo, "users", "alice.yaml"),
      "handle: alice\ndiscord:\n  enabled: false\n",
    );

    const localModelsFor = async (brainYaml: string): Promise<string> => {
      await writeFile(join(repo, "users", "alice", "brain.yaml"), brainYaml);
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
      return (
        parseGitHubOutput(await readFile(outputPath, "utf8"))["local_models"] ??
        "missing"
      );
    };

    expect(await localModelsFor("brain: brain\ndomain: alice.rizom.ai\n")).toBe(
      "",
    );
    expect(
      await localModelsFor(
        [
          "brain: brain",
          "domain: alice.rizom.ai",
          "model: gpt-6-luna",
          "embeddingModel: local:embeddinggemma-2:270m",
          "",
        ].join("\n"),
      ),
    ).toBe("embeddinggemma-2:270m");
    expect(
      await localModelsFor(
        [
          "brain: brain",
          "domain: alice.rizom.ai",
          "model: local:qwen3:30b-a3b",
          "answerModel: local:qwen3:30b-a3b-instruct-2507-q4_K_M",
          "embeddingModel: local:embeddinggemma-2:270m",
          "",
        ].join("\n"),
      ),
    ).toBe(
      "qwen3:30b-a3b,qwen3:30b-a3b-instruct-2507-q4_K_M,embeddinggemma-2:270m",
    );
  });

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

  it("round-trips real PEM files and leaves shared TLS env untouched when absent", async () => {
    const root = await createTempDir("brains-ops-tls-decrypt-");
    const repo = join(root, "rover-pilot");
    const envPath = join(root, "github-env.txt");
    const outputPath = join(root, "github-output.txt");
    const certificatePath = join(root, "origin.pem");
    const privateKeyPath = join(root, "origin.key");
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
    const certificatePem = await readFile(certificatePath, "utf8");
    const privateKeyPem = await readFile(privateKeyPath, "utf8");
    const identity = await generateIdentity();
    const recipient = await identityToRecipient(identity);

    await initPilotRepo(repo);
    await linkPilotDependencies(repo);
    await writeFile(
      join(repo, "pilot.yaml"),
      (await readFile(join(repo, "pilot.yaml"), "utf8")).replace(
        /^agePublicKey: .*$/m,
        `agePublicKey: ${recipient}`,
      ),
    );
    await writeFile(
      join(repo, "users", "alice.yaml"),
      "handle: alice\ndiscord:\n  enabled: false\n",
    );
    const runDecrypt = async (expectedError?: string): Promise<string> => {
      await Promise.all([writeFile(envPath, ""), writeFile(outputPath, "")]);

      const result = await runProcess(
        [process.execPath, "deploy/scripts/decrypt-user-secrets.ts", "alice"],
        {
          cwd: repo,
          env: {
            ...process.env,
            GITHUB_ACTIONS: "true",
            AGE_SECRET_KEY: identity,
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
          /BEGIN (?:CERTIFICATE|PRIVATE KEY)|secret-sentinel/.test(
            result.stderr,
          ),
        ).toBe(false);
      }

      return readFile(envPath, "utf8");
    };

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

    const chain = certificatePem + certificatePem;
    await writeFile(
      join(repo, "users", "alice.secrets.yaml.age"),
      await encryptForRecipient(
        JSON.stringify({
          certificatePem: chain.replaceAll("\n", "\\n"),
          privateKeyPem,
        }),
        recipient,
      ),
    );
    expect((await runDecrypt()).includes(chain.trim())).toBe(true);

    await writeFile(
      join(repo, "users", "alice.secrets.yaml.age"),
      await encryptForRecipient(
        "atprotoAppPassword: app-password\n",
        recipient,
      ),
    );
    const sharedTlsEnv = await runDecrypt();

    expect(sharedTlsEnv).toContain("ATPROTO_APP_PASSWORD=app-password");
    expect(sharedTlsEnv).not.toContain("CERTIFICATE_PEM");
    expect(sharedTlsEnv).not.toContain("PRIVATE_KEY_PEM");

    const otherKey = join(root, "other.key");
    await runProcessOrThrow([
      "openssl",
      "genpkey",
      "-algorithm",
      "RSA",
      "-out",
      otherKey,
    ]);
    const wrongKey = await readFile(otherKey, "utf8");
    for (const pair of [
      { certificatePem, privateKeyPem: "  " },
      { certificatePem: "\\n", privateKeyPem },
      { certificatePem: null, privateKeyPem: false },
      { certificatePem: "", privateKeyPem: "" },
      { certificatePem },
      { privateKeyPem: "" },
      { certificatePem, privateKeyPem: wrongKey },
      { certificatePem, privateKeyPem: privateKeyPem + wrongKey },
      { certificatePem: certificatePem + wrongKey, privateKeyPem },
      {
        certificatePem:
          certificatePem +
          "-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----",
        privateKeyPem,
      },
      {
        certificatePem:
          "-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----",
        privateKeyPem,
      },
    ]) {
      await writeFile(
        join(repo, "users", "alice.secrets.yaml.age"),
        await encryptForRecipient(
          JSON.stringify({ atprotoAppPassword: "secret-sentinel", ...pair }),
          recipient,
        ),
      );
      expect((await runDecrypt("Custom-domain TLS")).length).toBe(0);
      expect((await readFile(outputPath)).length).toBe(0);
    }
  });
});
