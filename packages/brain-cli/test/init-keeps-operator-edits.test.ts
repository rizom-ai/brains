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
});
