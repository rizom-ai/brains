import { describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runProcess } from "@brains/utils/run-process";
import { renderDeployWorkflow, renderKamalDeploy } from "../src";

const script = fileURLToPath(
  new URL("../src/deploy-scripts/write-kamal-secrets.ts", import.meta.url),
);

/**
 * Values that each break a naive dotenv line, and the line Kamal 2.12's
 * secrets parser (dotenv 3.2 with Kamal's command substitution) reads back
 * as exactly that value. Checked against the real parser in a Ruby
 * container: a single-quoted line keeps `\'` and `'\''` literally, and an
 * unquoted or double-quoted `$(...)` runs as a command on the runner.
 */
const cases = {
  QUOTE: ["it's", `QUOTE="it's"`],
  DOUBLE: ['say "hi"', `DOUBLE="say \\"hi\\""`],
  DOLLAR: ["a$HOME ${B} $(id)", `DOLLAR="a\\$HOME \\\${B} \\$(id)"`],
  BACKSLASH: ["back\\slash \\n", `BACKSLASH="back\\\\slash \\\\n"`],
  HASH: ["a # not a comment", `HASH="a # not a comment"`],
  SPACES: ["  padded  ", `SPACES="  padded  "`],
  EQUALS: ["a=b=c", `EQUALS="a=b=c"`],
  NEWLINE: ["line1\nline2\n", `NEWLINE="line1\nline2\n"`],
  MIXED: ['it\'s "$(id)" \\', `MIXED="it's \\"\\$(id)\\" \\\\"`],
} as const;

async function scratch(): Promise<string> {
  return mkdtemp(join(tmpdir(), "kamal-secrets-"));
}

async function run(
  cwd: string,
  env: Record<string, string>,
  args: string[] = [],
): Promise<{ exitCode: number; stderr: string; secrets: string }> {
  const result = await runProcess([process.execPath, script, ...args], {
    cwd,
    env: { PATH: process.env["PATH"] ?? "", ...env },
  });
  const secrets = await readFile(join(cwd, ".kamal/secrets"), "utf8").catch(
    () => "",
  );
  return { exitCode: result.exitCode, stderr: result.stderr, secrets };
}

const values = Object.fromEntries(
  Object.entries(cases).map(([name, [value]]) => [name, value]),
);
const lines = Object.values(cases).map(([, line]) => line);

describe("write-kamal-secrets", () => {
  it("writes the schema's sensitive values as lines Kamal reads back exactly", async () => {
    const dir = await scratch();
    await writeFile(
      join(dir, ".env.schema"),
      Object.keys(cases)
        .map((name) => `# @sensitive\n${name}=\n`)
        .join("\n") + "\n# @required\nPLAIN=\n",
    );

    const result = await run(dir, { ...values, PLAIN: "not secret" });

    expect(result.exitCode).toBe(0);
    expect(result.secrets).toBe(lines.join("\n") + "\n");
  });

  it("writes an unset sensitive value as empty", async () => {
    const dir = await scratch();
    await writeFile(join(dir, ".env.schema"), "# @sensitive\nUNSET=\n");

    const result = await run(dir, {});

    expect(result.exitCode).toBe(0);
    expect(result.secrets).toBe('UNSET=""\n');
  });

  it("writes Kamal's own secrets and the deploy config's env secrets, skipping unset ones", async () => {
    const dir = await scratch();
    await mkdir(join(dir, "config"));
    await writeFile(
      join(dir, "config/deploy.yml"),
      renderKamalDeploy({ serviceName: "brain" }),
    );

    const result = await run(
      dir,
      {
        KAMAL_REGISTRY_PASSWORD: "it's",
        CERTIFICATE_PEM: "-----BEGIN-----\nabc\n-----END-----\n",
        OPENAI_API_KEY: "sk-$(id)",
      },
      ["--deploy-config", "config/deploy.yml"],
    );

    expect(result.exitCode).toBe(0);
    expect(result.secrets).toBe(
      [
        `KAMAL_REGISTRY_PASSWORD="it's"`,
        `CERTIFICATE_PEM="-----BEGIN-----\nabc\n-----END-----\n"`,
        `OPENAI_API_KEY="sk-\\$(id)"`,
      ].join("\n") + "\n",
    );
  });

  it("normalizes CRLF line breaks, which Kamal's parser would anyway", async () => {
    const dir = await scratch();
    await writeFile(join(dir, ".env.schema"), "# @sensitive\nPEM=\n");

    const result = await run(dir, { PEM: "a\r\nb\r\n" });

    expect(result.exitCode).toBe(0);
    expect(result.secrets).toBe('PEM="a\nb\n"\n');
  });

  it("refuses a lone carriage return, which no .kamal/secrets line can carry", async () => {
    const dir = await scratch();
    await writeFile(join(dir, ".env.schema"), "# @sensitive\nODD=\n");

    const result = await run(dir, { ODD: "a\rb" });

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("ODD contains a carriage return");
    expect(result.secrets).toBe("");
  });

  it("is the one writer the standalone Deploy workflow runs", () => {
    const workflow = renderDeployWorkflow({
      secretNames: ["OPENAI_API_KEY"],
      bootstrapSecrets: [],
    });

    expect(workflow).toContain(
      "run: bun deploy/scripts/write-kamal-secrets.ts --deploy-config config/deploy.yml",
    );
    expect(workflow).not.toContain("writeFileSync('.kamal/secrets'");
  });
});
