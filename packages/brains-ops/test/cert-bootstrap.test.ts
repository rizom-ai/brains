import { createTempDirSync } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { runProcessOrThrow } from "@brains/utils/run-process";
import { X509Certificate, createPrivateKey } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

import {
  bootstrapPilotOriginCertificate,
  runPilotCertBootstrap,
} from "../src/cert-bootstrap";
import {
  createOriginCertificateRequest,
  generateOriginKeyPair,
} from "@brains/deploy-support/origin-ca";
import { type FetchLike } from "@brains/utils/fetch-like";

const originCertificateRequestBodySchema = z.strictObject({
  hostnames: z.array(z.string()),
  requested_validity: z.number(),
  request_type: z.string(),
  csr: z.string(),
});

const cloudflareSslSettingBodySchema = z.strictObject({
  value: z.string(),
});

describe("pilot origin CA bootstrap", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = createTempDirSync("brains-ops-cert-bootstrap-");
    mkdirSync(join(testDir, "users"), { recursive: true });
    mkdirSync(join(testDir, "cohorts"), { recursive: true });
    writeFileSync(
      join(testDir, "pilot.yaml"),
      [
        "brainVersion: 0.2.0-alpha.3",
        "bundleContract: capability-bundles-v1",
        "bundles:",
        "  - core",
        "githubOrg: rizom-ai",
        "contentRepoPrefix: rover-",
        "domainSuffix: .rizom.ai",
        "openaiApiKey: OPENAI_API_KEY",
        "gitSyncToken: GIT_SYNC_TOKEN",
        "contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN",
        "agePublicKey: age1testpublickey",
        "",
      ].join("\n"),
    );
    writeFileSync(
      join(testDir, "users", "smoke.yaml"),
      ["handle: smoke", "discord:", "  enabled: false", ""].join("\n"),
    );
    writeFileSync(
      join(testDir, "cohorts", "cohort-1.yaml"),
      ["members:", "  - smoke", ""].join("\n"),
    );
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  it("generates a verifiable CSR via the shared origin helper", () => {
    const keyPair = generateOriginKeyPair();
    const request = createOriginCertificateRequest("rizom.ai", keyPair);

    expect(request.csrPem).toContain("BEGIN CERTIFICATE REQUEST");
    expect(request.certificationRequestInfoDer.byteLength).toBeGreaterThan(0);
    expect(request.signature.byteLength).toBeGreaterThan(0);
  });

  it("creates shared files under the repo-local operator directory and calls Cloudflare APIs", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];

    const fetchImpl: FetchLike = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({ url, init });

      if (url.endsWith("/certificates")) {
        const body = originCertificateRequestBodySchema.parse(
          JSON.parse(String(init?.body)),
        );

        expect(body.hostnames).toEqual(["rizom.ai", "*.rizom.ai"]);
        expect(body.requested_validity).toBe(5475);
        expect(body.request_type).toBe("origin-rsa");
        expect(body.csr).toContain("BEGIN CERTIFICATE REQUEST");

        return new Response(
          JSON.stringify({
            success: true,
            result: {
              certificate:
                "-----BEGIN CERTIFICATE-----\nFAKECERT\n-----END CERTIFICATE-----\n",
              expires_on: "2041-04-09T00:00:00Z",
            },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith("/settings/ssl")) {
        const body = cloudflareSslSettingBodySchema.parse(
          JSON.parse(String(init?.body)),
        );
        expect(body.value).toBe("strict");
        return new Response(JSON.stringify({ success: true, result: {} }), {
          status: 200,
        });
      }

      throw new Error(`Unexpected request: ${url}`);
    };

    const result = await bootstrapPilotOriginCertificate(testDir, {
      cfApiToken: "cf-token",
      cfZoneId: "zone-id",
      fetchImpl,
      logger: () => {},
    });

    expect(result.domain).toBe("rizom.ai");
    expect(result.certificatePath).toBe(
      join(testDir, ".brains-ops", "certs", "shared", "origin.pem"),
    );
    expect(result.privateKeyPath).toBe(
      join(testDir, ".brains-ops", "certs", "shared", "origin.key"),
    );
    expect(existsSync(result.certificatePath)).toBe(true);
    expect(existsSync(result.privateKeyPath)).toBe(true);
    expect(readFileSync(result.certificatePath, "utf-8")).toContain("FAKECERT");
    expect(readFileSync(result.secretsSnippetPath, "utf-8")).toContain(
      'certificatePem: "-----BEGIN CERTIFICATE-----\\nFAKECERT\\n-----END CERTIFICATE-----\\n"',
    );
    expect(calls).toHaveLength(2);
    const firstCall = calls[0];
    const secondCall = calls[1];
    expect(firstCall).toBeDefined();
    expect(secondCall).toBeDefined();
    expect(new Headers(firstCall?.init?.headers).get("Authorization")).toBe(
      "Bearer cf-token",
    );
    expect(new Headers(secondCall?.init?.headers).get("Authorization")).toBe(
      "Bearer cf-token",
    );

    const mode = statSync(result.privateKeyPath).mode & 0o777;
    expect(mode).toBe(0o600);
    expect(statSync(result.secretsSnippetPath).mode & 0o777).toBe(0o600);
  });

  async function fixture(): Promise<NodeJS.ProcessEnv> {
    const file = join(testDir, "pilot.yaml");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(".rizom.ai", ".example.invalid"),
    );
    await runProcessOrThrow(
      [
        "openssl",
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "90",
        "-subj",
        "/CN=Fixture CA",
        "-addext",
        "basicConstraints=critical,CA:TRUE",
        "-out",
        "ca.pem",
        "-keyout",
        "ca.key",
      ],
      { cwd: testDir },
    );
    const ca = join(testDir, "ca.pem");
    return {
      ORIGIN_CA_FILE: ca,
      ORIGIN_CA_SHA256: new X509Certificate(readFileSync(ca)).fingerprint256,
      CF_ZONE_ID: "shared-zone",
      CF_API_TOKEN: "fixture-token",
    };
  }

  async function issue(
    csr: string,
    names: string[],
    usage = "serverAuth",
    days = 60,
  ): Promise<Response> {
    writeFileSync(
      join(testDir, "ext"),
      `basicConstraints=CA:FALSE\nextendedKeyUsage=${usage}\nsubjectAltName=${names.map((name) => `DNS:${name}`).join(",")}\n`,
    );
    const certificate = await runProcessOrThrow(
      [
        "openssl",
        "x509",
        "-req",
        "-CA",
        "ca.pem",
        "-CAkey",
        "ca.key",
        "-set_serial",
        "21",
        "-days",
        String(days),
        "-extfile",
        "ext",
      ],
      { cwd: testDir, stdin: csr },
    );
    return Response.json({ success: true, result: { certificate } });
  }

  it("issues only the resolved pilot names, records the verified leaf and never changes the zone", async () => {
    const env = await fixture();
    const requested: string[][] = [];
    const fetchImpl: FetchLike = async (input, init) => {
      expect(String(input)).toBe(
        "https://api.cloudflare.com/client/v4/certificates",
      );
      expect(init?.redirect).toBe("error");
      expect(init?.method).toBe("POST");
      const { hostnames, csr } = originCertificateRequestBodySchema.parse(
        JSON.parse(String(init?.body)),
      );
      requested.push(hostnames);
      return issue(csr, [...hostnames].reverse());
    };
    const scopes: [string, string, ...string[]][] = [
      ["smoke.example.invalid", "smoke-preview.example.invalid"],
      [
        "project.example.invalid",
        "project-preview.example.invalid",
        "www.project.example.invalid",
      ],
      ["foreign.invalid", "preview.foreign.invalid", "www.foreign.invalid"],
      ["example.invalid", "preview.example.invalid", "www.example.invalid"],
    ];
    for (const [index, names] of scopes.entries()) {
      const handle = index === 0 ? "smoke" : `site-${index}`;
      if (index) {
        writeFileSync(
          join(testDir, "users", `${handle}.yaml`),
          `handle: ${handle}\ndomainOverride: ${names[0]}\ncloudflareZoneId: delegated-zone\ndiscord: {enabled: false}\n`,
        );
        writeFileSync(
          join(testDir, "cohorts", `${handle}.yaml`),
          `members: [${handle}]\n`,
        );
      }
      const opts = { handle, env, fetchImpl, logger: (): void => {} };
      const result = await bootstrapPilotOriginCertificate(testDir, opts);
      const dir = join(testDir, ".brains-ops", "certs", handle);
      const leaf = new X509Certificate(readFileSync(join(dir, "origin.pem")));
      expect(result.domain).toBe(names[0]);
      expect(
        leaf.checkPrivateKey(
          createPrivateKey(readFileSync(join(dir, "origin.key"))),
        ),
      ).toBe(true);
      expect(statSync(dir).mode & 0o777).toBe(0o700);
      for (const name of ["secrets.yaml", "origin.key", "issuance.json"])
        expect(statSync(join(dir, name)).mode & 0o777).toBe(0o600);
      expect(readFileSync(result.secretsSnippetPath, "utf8")).toContain(
        'privateKeyPem: "-----BEGIN PRIVATE KEY-----\\n',
      );
      expect(
        JSON.parse(readFileSync(join(dir, "issuance.json"), "utf8")),
      ).toEqual({
        handle,
        names,
        serial: leaf.serialNumber,
        leafSha256: leaf.fingerprint256,
        caSha256: env["ORIGIN_CA_SHA256"],
        expiresOn: new Date(leaf.validTo).toISOString(),
        caExpiresOn: new Date(
          new X509Certificate(readFileSync(join(testDir, "ca.pem"))).validTo,
        ).toISOString(),
      });
      expect((await runPilotCertBootstrap(testDir, opts)).success).toBe(false);
    }
    expect(requested).toEqual(scopes);
  }, 20000);

  it("rejects invalid names, collisions and unknown roots before requesting a certificate", async () => {
    const env = await fixture();
    let calls = 0;
    const opts = {
      handle: "smoke",
      env,
      fetchImpl: async (): Promise<never> => {
        calls++;
        throw new Error("Unexpected request");
      },
    };
    for (const pin of ["", "unapproved"]) {
      const result = await runPilotCertBootstrap(testDir, {
        ...opts,
        env: { ...env, ORIGIN_CA_SHA256: pin },
      });
      expect(result.success).toBe(false);
    }
    writeFileSync(join(testDir, "cohorts", "other.yaml"), "members: [other]\n");
    for (const name of [
      "*.example.invalid",
      "smoke-preview.example.invalid",
      "UPPER.invalid",
      "a".repeat(58) + ".example.invalid",
    ]) {
      writeFileSync(
        join(testDir, "users", "other.yaml"),
        `handle: other\ndomainOverride: '${name}'\ndiscord: {enabled: false}\n`,
      );
      expect((await runPilotCertBootstrap(testDir, opts)).message).toContain(
        "overlapping",
      );
    }
    expect(calls).toBe(0);
    expect(existsSync(join(testDir, ".brains-ops"))).toBe(false);
  });

  it.each([
    "extra",
    "missing",
    "wildcard",
    "wrong-key",
    "wrong-issuer",
    "client",
    "short",
    "lost",
  ])(
    "retains a failed %s attempt without accepting or reissuing",
    async (mode) => {
      const env = await fixture();
      let calls = 0;
      const fetchImpl: FetchLike = async (_, init) => {
        calls++;
        const { hostnames, csr } = originCertificateRequestBodySchema.parse(
          JSON.parse(String(init?.body)),
        );
        if (mode === "lost") throw new Error("fixture-token");
        // The caller has already pinned and loaded the original CA. Sign with
        // a fresh key under the same subject to exercise signature validation.
        if (mode === "wrong-issuer") await fixture();
        if (mode === "extra") hostnames.push("other.invalid");
        if (mode === "missing") hostnames.pop();
        if (mode === "wildcard") hostnames[1] = "*.example.invalid";
        const request =
          mode === "wrong-key"
            ? createOriginCertificateRequest(
                "smoke.example.invalid",
                generateOriginKeyPair(),
              ).csrPem
            : csr;
        return issue(
          request,
          hostnames,
          mode === "client" ? "clientAuth" : "serverAuth",
          mode === "short" ? 30 : 60,
        );
      };
      const opts = { handle: "smoke", env, fetchImpl, logger: (): void => {} };
      const result = await runPilotCertBootstrap(testDir, opts);
      expect(result.success).toBe(false);
      expect(result.message).toContain("Inspect the provider");
      expect(result.message).not.toContain("fixture-token");
      expect((await runPilotCertBootstrap(testDir, opts)).success).toBe(false);
      expect(calls).toBe(1);
      const dir = join(testDir, ".brains-ops", "certs", "smoke");
      expect(existsSync(dir)).toBe(true);
      for (const name of [
        "origin.pem",
        "origin.key",
        "secrets.yaml",
        "issuance.json",
      ])
        expect(existsSync(join(dir, name))).toBe(false);
    },
  );

  it("refuses to publish a user's certificate to the entire pilot before issuance", async () => {
    const calls: string[] = [];
    for (const pushTo of ["gh", "github", "bw", "bitwarden"]) {
      const result = await runPilotCertBootstrap(testDir, {
        cfApiToken: "cf-token",
        cfZoneId: "zone-id",
        handle: "smoke",
        pushTo,
        fetchImpl: async () => {
          calls.push("provider");
          throw new Error("Unexpected issuance");
        },
        runCommand: async () => {
          calls.push("publish");
        },
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("--handle");
    }
    for (const handle of ["", "shared"]) {
      const result = await runPilotCertBootstrap(testDir, { handle, env: {} });
      expect(result.success).toBe(false);
      expect(result.message).toContain(
        "distinct from the shared certificate directory",
      );
    }
    expect(calls).toEqual([]);
    expect(existsSync(join(testDir, ".brains-ops"))).toBe(false);
  });

  it("returns a friendly failure result when pilot.yaml has an invalid domain suffix", async () => {
    writeFileSync(
      join(testDir, "pilot.yaml"),
      [
        "brainVersion: 0.2.0-alpha.3",
        "bundleContract: capability-bundles-v1",
        "bundles:",
        "  - core",
        "githubOrg: rizom-ai",
        "contentRepoPrefix: rover-",
        'domainSuffix: "*.rizom.ai"',
        "openaiApiKey: OPENAI_API_KEY",
        "gitSyncToken: GIT_SYNC_TOKEN",
        "contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN",
        "agePublicKey: age1testpublickey",
        "",
      ].join("\n"),
    );

    const result = await runPilotCertBootstrap(testDir, {
      cfApiToken: "cf-token",
      cfZoneId: "zone-id",
      fetchImpl: async () => new Response(null, { status: 200 }),
      logger: () => {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain("Invalid pilot domainSuffix");
  });

  it("pushes certs to GitHub secrets when --push-to gh is used", async () => {
    const calls: Array<{
      command: string;
      args: string[];
      stdin?: string | undefined;
      env?: NodeJS.ProcessEnv | undefined;
    }> = [];

    const fetchImpl: FetchLike = async (input) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.endsWith("/certificates")) {
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              certificate:
                "-----BEGIN CERTIFICATE-----\nFAKECERT\n-----END CERTIFICATE-----\n",
            },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith("/settings/ssl")) {
        return new Response(JSON.stringify({ success: true, result: {} }), {
          status: 200,
        });
      }

      throw new Error(`Unexpected request: ${url}`);
    };

    const result = await bootstrapPilotOriginCertificate(testDir, {
      cfApiToken: "cf-token",
      cfZoneId: "zone-id",
      fetchImpl,
      logger: () => {},
      pushTo: "gh",
      runCommand: async (command, args, options) => {
        calls.push({ command, args, stdin: options?.stdin, env: options?.env });
      },
    });

    expect(result.domain).toBe("rizom.ai");
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      command: "gh",
      args: ["secret", "set", "CERTIFICATE_PEM"],
      stdin: result.certificatePem,
      env: undefined,
    });
    expect(calls[1]).toMatchObject({
      command: "gh",
      args: ["secret", "set", "PRIVATE_KEY_PEM"],
      env: undefined,
    });
    expect(calls[1]?.stdin).toContain("BEGIN PRIVATE KEY");
  });
});
