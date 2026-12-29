import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { rejects } from "node:assert/strict";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";

import { initPilotRepo } from "../src/init";
import { upgradePilotRepo, type UpgradeExec } from "../src/upgrade";

async function makeRepo(pinnedVersion: string): Promise<string> {
  const root = await createTempDir("brains-ops-upgrade-");
  const repo = join(root, "rover-pilot");
  await mkdir(repo, { recursive: true });
  await writeFile(
    join(repo, "package.json"),
    JSON.stringify(
      {
        name: "rover-pilot",
        private: true,
        devDependencies: { "@rizom/ops": pinnedVersion },
      },
      null,
      2,
    ) + "\n",
  );
  return repo;
}

function fakeExec(
  repo: string,
  bumpTo: string,
): { exec: UpgradeExec; calls: string[][] } {
  const calls: string[][] = [];
  const exec: UpgradeExec = async (command, cwd) => {
    expect(cwd).toBe(repo);
    calls.push(command);
    if (command[0] === "bun" && command[1] === "add") {
      await writeFile(
        join(repo, "package.json"),
        JSON.stringify(
          {
            name: "rover-pilot",
            private: true,
            devDependencies: { "@rizom/ops": bumpTo },
          },
          null,
          2,
        ) + "\n",
      );
    }
  };
  return { exec, calls };
}

describe("upgradePilotRepo", () => {
  it("bumps the pin then reruns init from the upgraded package", async () => {
    const repo = await makeRepo("0.2.0-alpha.1");
    const { exec, calls } = fakeExec(repo, "0.2.0-alpha.2");

    const result = await upgradePilotRepo(repo, { exec });

    expect(calls).toEqual([
      ["bun", "add", "--dev", "--exact", "@rizom/ops@latest"],
      ["bun", "x", "brains-ops", "init", "."],
    ]);
    expect(result).toEqual({ from: "0.2.0-alpha.1", to: "0.2.0-alpha.2" });
  });

  it("keeps the edits the operator made to deploy files", async () => {
    const root = await createTempDir("brains-ops-upgrade-");
    const repo = join(root, "rover-pilot");
    await initPilotRepo(repo);
    const paths = [
      "deploy/kamal/deploy.yml",
      "deploy/scripts/update-dns.ts",
      ".github/workflows/reconcile.yml",
    ].map((path) => join(repo, path));
    const edited = await Promise.all(
      paths.map(async (path) => {
        const content = `${await readFile(path, "utf8")}# operator edit\n`;
        await writeFile(path, content);
        return content;
      }),
    );

    await upgradePilotRepo(repo, {
      exec: async (command) => {
        if (command.includes("init")) await initPilotRepo(repo);
      },
    });

    expect(
      await Promise.all(paths.map((path) => readFile(path, "utf8"))),
    ).toEqual(edited);
  });

  it("targets an explicit version when one is given", async () => {
    const repo = await makeRepo("0.2.0-alpha.1");
    const { exec, calls } = fakeExec(repo, "0.2.0-alpha.5");

    const result = await upgradePilotRepo(repo, {
      exec,
      version: "0.2.0-alpha.5",
    });

    expect(calls[0]).toEqual([
      "bun",
      "add",
      "--dev",
      "--exact",
      "@rizom/ops@0.2.0-alpha.5",
    ]);
    expect(result).toEqual({ from: "0.2.0-alpha.1", to: "0.2.0-alpha.5" });
  });

  it("still reruns init when the pin is already current", async () => {
    const repo = await makeRepo("0.2.0-alpha.2");
    const { exec, calls } = fakeExec(repo, "0.2.0-alpha.2");

    const result = await upgradePilotRepo(repo, { exec });

    expect(calls).toHaveLength(2);
    expect(result).toEqual({ from: "0.2.0-alpha.2", to: "0.2.0-alpha.2" });
    expect(await readFile(join(repo, "package.json"), "utf8")).toContain(
      "0.2.0-alpha.2",
    );
  });

  it("refuses a receipt-gated fleet before installing packages or refreshing any starter file", async () => {
    const repo = await makeRepo("0.2.0-alpha.1");
    const workflows = join(repo, ".github/workflows");
    const scripts = join(repo, "deploy/scripts");
    await mkdir(workflows, { recursive: true });
    await mkdir(scripts, { recursive: true });
    const deploy = join(workflows, "deploy.yml");
    const helper = join(scripts, "helpers.ts");
    // Both files still contain generated fingerprints.
    const gate = `jobs:
  deploy:
    steps:
      - run: bun deploy/scripts/create-predeploy-backup.ts
        id: backup
      - env:
          SNAPSHOT_ID: \${{ steps.backup.outputs.snapshot_id }}
        run: test -n "$SNAPSHOT_ID"
      - run: bun deploy/scripts/install-health-watchdog.ts
`;
    const custom = 'export { prepareDeployHost } from "@rizom/ops/deploy";\n';
    await writeFile(deploy, gate);
    await writeFile(helper, custom);
    const before = await readdir(repo, { recursive: true });
    const { exec, calls } = fakeExec(repo, "0.2.0-alpha.2");
    await rejects(upgradePilotRepo(repo, { exec }), /snapshot receipt/);
    expect(calls).toHaveLength(0);
    await rejects(initPilotRepo(repo), /snapshot receipt/);
    expect((await readdir(repo, { recursive: true })).sort()).toEqual(
      before.sort(),
    );
    expect(await readFile(helper, "utf8")).toBe(custom);
    expect(await readFile(deploy, "utf8")).toBe(gate);
    expect(await readFile(join(repo, "package.json"), "utf8")).toContain(
      "0.2.0-alpha.1",
    );
  });

  it("does not treat a second Deploy spelling or a dangling link as a fresh scaffold", async () => {
    const repo = await makeRepo("0.2.0-alpha.1");
    const workflows = join(repo, ".github/workflows");
    await mkdir(workflows, { recursive: true });
    const alternate = join(workflows, "deploy.yaml");
    await writeFile(alternate, "# requires snapshot_id\n");
    await rejects(initPilotRepo(repo), /snapshot receipt/);
    await rename(alternate, join(repo, "saved"));
    await symlink("missing", join(workflows, "deploy.yml"));
    const { exec, calls } = fakeExec(repo, "0.2.0-alpha.2");
    await rejects(upgradePilotRepo(repo, { exec }), /regular file/);
    expect(calls).toHaveLength(0);
    await rejects(initPilotRepo(repo), /regular file/);
  });

  it("rejects a repo without an @rizom/ops pin", async () => {
    const root = await createTempDir("brains-ops-upgrade-");
    const repo = join(root, "rover-pilot");
    await mkdir(repo, { recursive: true });
    await writeFile(join(repo, "package.json"), '{"name":"not-a-pilot"}\n');

    await expect(
      upgradePilotRepo(repo, { exec: async () => {} }),
    ).rejects.toThrow(/@rizom\/ops/);
  });
});
