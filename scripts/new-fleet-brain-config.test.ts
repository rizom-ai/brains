import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseYamlDocument } from "@brains/utils/yaml";
import brainPackage from "../packages/brain-cli/package.json";
import { parseBrainYaml } from "../packages/brain-cli/src/lib/brain-yaml";
import { canonicalBundles } from "../packages/brain-cli/src/model/canonical-bundles";
import { runCommand } from "../packages/brains-ops/src/run-command";
import { pilotSchema } from "../packages/brains-ops/src/schema";

/**
 * `brains-ops` writes two things that have to agree: the Brain version a
 * fleet's images hold, and the `brain.yaml` that version reads. Only this
 * repository has both sides, so they meet here.
 */
describe("a new fleet", () => {
  const roots: string[] = [];

  afterEach(async () => {
    await Promise.all(
      roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
    );
  });

  async function newFleet(): Promise<{
    root: string;
    ops: (command: string, ...args: string[]) => Promise<void>;
  }> {
    const root = await mkdtemp(join(tmpdir(), "new-fleet-"));
    roots.push(root);
    const ops = async (command: string, ...args: string[]): Promise<void> => {
      const result = await runCommand(
        {
          command,
          args: [root, ...args],
          flags: command === "user:add" ? { cohort: "cohort-1" } : {},
        },
        // No token, so no content repository is contacted.
        { env: {} },
      );
      expect(result).toMatchObject({ success: true });
    };
    await ops("init");
    return { root, ops };
  }

  it("is pinned to the Brain version of this checkout", async () => {
    const { root } = await newFleet();

    expect(
      parseYamlDocument(
        await readFile(join(root, "pilot.yaml"), "utf8"),
        pilotSchema,
      ),
    ).toMatchObject({ ok: true, data: { brainVersion: brainPackage.version } });
  });

  it("generates a brain.yaml that Brain version accepts", async () => {
    const { root, ops } = await newFleet();
    // The scaffold's example user, and one added as the checklist says.
    await ops("user:add", "bob");
    await ops("onboard", "alice");
    await ops("onboard", "bob");

    const configs = ["alice", "bob"].map((handle) =>
      parseBrainYaml(join(root, "users", handle)),
    );

    expect(configs.map(({ brain, domain }) => ({ brain, domain }))).toEqual([
      { brain: "brain", domain: "alice.example.com" },
      { brain: "brain", domain: "bob.example.com" },
    ]);
    const known = canonicalBundles.map(({ id }) => id);
    expect(
      configs
        .flatMap(({ bundles }) => bundles ?? [])
        .filter((bundle) => !known.includes(bundle)),
    ).toEqual([]);
  });
});
