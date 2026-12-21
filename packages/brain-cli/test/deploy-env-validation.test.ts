import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { parseEnvSchemaFile } from "@brains/deploy-support";
import { scaffold } from "../src/commands/init";

// The Deploy workflow's "Validate env via varlock" step, run against the
// scaffolded `.env.schema` the way CI runs it. varlock comes with
// @brains/app, which validates a brain's env at start.
const varlockCli = join(
  dirname(dirname(fileURLToPath(import.meta.resolve("varlock")))),
  "bin",
  "cli.js",
);

// Every value the deploy and provision steps need, and nothing optional.
const deployEnv: Record<string, string> = {
  OPENAI_API_KEY: "sk-test",
  BRAIN_ENCRYPTION_KEY: "k".repeat(32),
  // A content repo's credential is a separate question; this suite is
  // about the variables that are left.
  GIT_SYNC_TOKEN: "ghp-test",
  HCLOUD_TOKEN: "hcloud",
  HCLOUD_SSH_KEY_NAME: "brain-deploy",
  HCLOUD_SERVER_TYPE: "cx23",
  HCLOUD_LOCATION: "nbg1",
  KAMAL_SSH_PRIVATE_KEY: "ssh-key",
  KAMAL_REGISTRY_PASSWORD: "ghcr",
  CF_API_TOKEN: "cf",
  CF_ZONE_ID: "zone",
  CERTIFICATE_PEM: "cert",
  PRIVATE_KEY_PEM: "key",
};

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "brain-deploy-env-"));
  scaffold(dir, { recipe: "personal" });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function validate(env: Record<string, string>): {
  exitCode: number | null;
  output: string;
} {
  const result = Bun.spawnSync(
    [process.execPath, varlockCli, "load", "--path", ".env.schema"],
    {
      cwd: dir,
      env: {
        PATH: process.env["PATH"] ?? "",
        HOME: dir,
        NO_COLOR: "1",
        ...env,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  return {
    exitCode: result.exitCode,
    output: `${result.stdout.toString()}${result.stderr.toString()}`,
  };
}

describe("deploy env validation of a scaffolded brain", () => {
  it("passes without mail", () => {
    const { exitCode, output } = validate(deployEnv);
    expect(output).not.toContain("Value is required");
    expect(exitCode).toBe(0);
  });

  it("requires the owner's address and the sender once the mail API key is set", () => {
    const { exitCode, output } = validate({
      ...deployEnv,
      MAIL_API_KEY: "re_test",
    });
    expect(exitCode).not.toBe(0);
    expect(output).toContain("MAIL_TO");
    expect(output).toContain("MAIL_FROM");
  });

  it("passes with every mail variable set", () => {
    const { exitCode } = validate({
      ...deployEnv,
      MAIL_TO: "owner@example.com",
      MAIL_API_KEY: "re_test",
      MAIL_FROM: "brain@example.com",
    });
    expect(exitCode).toBe(0);
  });

  it("requires the encryption key the scaffolded Studio settings seal their secrets with", () => {
    const { BRAIN_ENCRYPTION_KEY: _key, ...withoutKey } = deployEnv;
    const { exitCode, output } = validate(withoutKey);
    expect(exitCode).not.toBe(0);
    expect(output).toContain("BRAIN_ENCRYPTION_KEY");
  });

  it("tells the deploy tooling which mail variables turn on with the key", () => {
    const entries = parseEnvSchemaFile(join(dir, ".env.schema"));
    const mail = entries.filter((entry) => entry.key.startsWith("MAIL_"));
    expect(mail).toEqual([
      {
        key: "MAIL_TO",
        required: false,
        requiredWhenSet: "MAIL_API_KEY",
        sensitive: true,
      },
      { key: "MAIL_API_KEY", required: false, sensitive: true },
      {
        key: "MAIL_FROM",
        required: false,
        requiredWhenSet: "MAIL_API_KEY",
        sensitive: true,
      },
    ]);
  });
});
