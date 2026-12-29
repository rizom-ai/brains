import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function init(cwd: string, ...flags: string[]): Promise<string> {
  const result = await runCommand(
    parseArgs(["init", "mybrain", "--deploy", ...flags, "--no-interactive"]),
    cwd,
  );
  expect(result.success).toBe(true);
  return result.message ?? "";
}

async function deployableBrain(): Promise<{
  cwd: string;
  path: (file: string) => string;
}> {
  const cwd = mkdtempSync(join(tmpdir(), "brain-init-edits-"));
  dirs.push(cwd);
  await init(cwd, "--domain", "brain.example.com");
  return { cwd, path: (file) => join(cwd, "mybrain", file) };
}

/** What the deployment guide and an operator's own changes do to each file. */
const operatorEdits: Record<string, (content: string) => string> = {
  "config/deploy.yml": (content) =>
    content.replace(
      "    - OPENAI_API_KEY\n",
      "    - OPENAI_API_KEY\n    - LINKEDIN_ACCESS_TOKEN\n",
    ),
  "deploy/Dockerfile": (content) => `${content}\nRUN echo custom\n`,
  "deploy/scripts/helpers.ts": (content) =>
    `${content}export const region = "eu";\n`,
  "deploy/scripts/update-dns.ts": (content) =>
    `${content}\nconsole.log("operator note");\n`,
  ".github/workflows/deploy.yml": (content) => `${content}\n# operator edit\n`,
  ".kamal/hooks/pre-deploy": (content) => `${content}\n# operator edit\n`,
  "scripts/extract-brain-config.rb": (content) =>
    `${content}\n# operator edit\n`,
};

describe("a plain brain init --deploy on an edited brain", () => {
  it("keeps every edited deploy file and names each on its own line", async () => {
    const { cwd, path } = await deployableBrain();
    const edited = Object.entries(operatorEdits).map(([file, edit]) => {
      const before = readFileSync(path(file), "utf8");
      const content = edit(before);
      expect(content).not.toBe(before);
      writeFileSync(path(file), content);
      return { file, content };
    });

    const message = await init(cwd);

    for (const { file, content } of edited)
      expect({ file, content: readFileSync(path(file), "utf8") }).toEqual({
        file,
        content,
      });
    const kept = message.split("\n").filter((line) => line.startsWith("Kept "));
    expect(kept).toHaveLength(edited.length);
    for (const { file } of edited)
      expect(
        kept.filter(
          (line) => line.includes(`Kept ${file}:`) && line.includes("--regen"),
        ),
      ).toHaveLength(1);
  });

  it("keeps an earlier generated deploy.yml the operator added a secret to", async () => {
    const { cwd, path } = await deployableBrain();
    const file = path("config/deploy.yml");
    const edited = readFileSync(file, "utf8")
      .replace(/\nssh:\n {2}config: .*\n {2}forward_agent: false\n/, "")
      .replace("    - MAIL_FROM\n", "    - MAIL_FROM\n    - NOTION_TOKEN\n");
    expect(edited).toContain("NOTION_TOKEN");
    writeFileSync(file, edited);

    await init(cwd);

    expect(readFileSync(file, "utf8")).toBe(edited);
  });

  it("still upgrades a file exactly as an earlier version generated it", async () => {
    const { cwd, path } = await deployableBrain();
    const vintages = {
      "dockerfile.before-lockfile.txt": "deploy/Dockerfile",
      "install-health-watchdog.before-labels.txt":
        "deploy/scripts/install-health-watchdog.ts",
    };
    const files = Object.entries(vintages).map(([name, file]) => {
      const current = readFileSync(path(file), "utf8");
      const earlier = readFileSync(
        join(import.meta.dir, "fixtures", "deploy-vintages", name),
        "utf8",
      );
      expect(earlier).not.toBe(current);
      writeFileSync(path(file), earlier);
      return { file, current };
    });

    const message = await init(cwd);

    for (const { file, current } of files)
      expect(readFileSync(path(file), "utf8")).toBe(current);
    expect(message).not.toContain("Kept ");
  });

  it("replaces an edited file with --regen, and reports none kept", async () => {
    const { cwd, path } = await deployableBrain();
    const file = path("config/deploy.yml");
    const generated = readFileSync(file, "utf8");
    writeFileSync(file, `${generated}# operator edit\n`);

    const message = await init(cwd, "--regen");

    expect(readFileSync(file, "utf8")).toBe(generated);
    expect(message).not.toContain("Kept ");
  });

  it("upgrades every brain's earlier copies, whatever its name, domain and secrets", async () => {
    const names = ["ada-notes", "research-hub"];
    const domains = ["ada.example.com", "hub.example.net"];
    const backends = ["none", "bitwarden"];
    const brains = await Promise.all(
      names.map(async (name, index) => {
        const cwd = mkdtempSync(join(tmpdir(), "brain-init-two-"));
        dirs.push(cwd);
        const run = async (): Promise<string> => {
          const result = await runCommand(
            parseArgs([
              ...["init", name, "--deploy", "--no-interactive"],
              ...["--domain", domains[index] ?? ""],
              ...["--backend", backends[index] ?? ""],
            ]),
            cwd,
          );
          expect(result.success).toBe(true);
          return result.message ?? "";
        };
        await run();
        // What an operator adds to the schema reaches the workflows.
        const schema = join(cwd, name, ".env.schema");
        const token = `${name.toUpperCase().replace("-", "_")}_TOKEN`;
        writeFileSync(
          schema,
          `${readFileSync(schema, "utf8")}\n# @sensitive\n${token}=\n`,
        );
        const path = (file: string): string => join(cwd, name, file);
        rmSync(path(".github"), { recursive: true });
        await run();
        return { path, run };
      }),
    );
    const workflow = (brain: (typeof brains)[number]): string =>
      readFileSync(brain.path(".github/workflows/deploy.yml"), "utf8");
    const [ada, hub] = brains;
    if (!ada || !hub) throw new Error("Missing brain");
    expect(workflow(ada)).toContain("ADA_NOTES_TOKEN");
    expect(workflow(hub)).not.toContain("ADA_NOTES_TOKEN");

    for (const { path, run } of brains) {
      const upgraded = Object.entries({
        "provision-workflow.alpha-1110.txt": ".github/workflows/provision.yml",
        "deploy-workflow.alpha-1110.txt": ".github/workflows/deploy.yml",
        "extract-brain-config.alpha-1024.txt":
          "scripts/extract-brain-config.rb",
        "dockerfile.before-lockfile.txt": "deploy/Dockerfile",
      }).map(([fixture, file]) => {
        const current = readFileSync(path(file), "utf8");
        const secrets = current
          .split("\n")
          .filter((line) =>
            /^ {10}([A-Z]\w*): \$\{\{ secrets\.\1 \}\}$/.test(line),
          );
        const earlier = readFileSync(
          join(import.meta.dir, "fixtures", "deploy-vintages", fixture),
          "utf8",
        ).replaceAll("__SECRETS__", [...new Set(secrets)].join("\n"));
        expect(earlier).not.toBe(current);
        writeFileSync(path(file), earlier);
        return { file, current };
      });

      expect(await run()).not.toContain("Kept ");
      for (const { file, current } of upgraded)
        expect(readFileSync(path(file), "utf8")).toBe(current);
    }
  });

  it("keeps an earlier workflow passing a secret that .env.schema lacks", async () => {
    const { cwd, path } = await deployableBrain();
    const file = path(".github/workflows/provision.yml");
    const line = "          HCLOUD_TOKEN: ${{ secrets.HCLOUD_TOKEN }}\n";
    const edited = readFileSync(file, "utf8").replace(
      line,
      `${line}${line.replaceAll("HCLOUD_TOKEN", "NOTION_TOKEN")}`,
    );
    expect(edited).toContain("NOTION_TOKEN");
    writeFileSync(file, edited);

    expect(await init(cwd)).toContain("Kept .github/workflows/provision.yml:");
    expect(readFileSync(file, "utf8")).toBe(edited);
  });

  it("gives a workflow the secrets since added to .env.schema", async () => {
    const { cwd, path } = await deployableBrain();
    const schema = path(".env.schema");
    writeFileSync(
      schema,
      `${readFileSync(schema, "utf8")}\n# @sensitive\nNOTION_TOKEN=\n`,
    );

    expect(await init(cwd)).not.toContain("Kept ");

    expect(
      readFileSync(path(".github/workflows/deploy.yml"), "utf8"),
    ).toContain("NOTION_TOKEN: ${{ secrets.NOTION_TOKEN }}");
  });
});
