import { createTempDir } from "@brains/test-utils";
import { parseYamlDocument } from "@brains/utils/yaml";
import { describe, expect, it } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import packageJson from "../package.json";
import { runCommand } from "../src/run-command";
import { pilotSchema } from "../src/schema";

/** A fleet repository as `brains-ops init` leaves it, not edited by anyone. */
async function newFleet(): Promise<string> {
  const repo = join(await createTempDir("brains-ops-new-fleet-"), "fleet");
  const result = await runCommand({ command: "init", args: [repo], flags: {} });
  expect(result.success).toBe(true);
  return repo;
}

describe("a new fleet repository", () => {
  it("starts on the Brain version released with this tool", async () => {
    const repo = await newFleet();

    const pilot = parseYamlDocument(
      await readFile(join(repo, "pilot.yaml"), "utf8"),
      pilotSchema,
    );

    expect(pilot).toMatchObject({
      ok: true,
      data: { brainVersion: packageJson.version },
    });
  });

  it("names nobody's domain", async () => {
    const repo = await newFleet();

    const entries = await readdir(repo, {
      recursive: true,
      withFileTypes: true,
    });
    const files = entries
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    const contents = await Promise.all(
      files.map(async (path) => ({
        path: path.slice(repo.length + 1),
        text: await readFile(path, "utf8"),
      })),
    );

    expect(contents.length).toBeGreaterThan(40);
    expect(
      contents
        .filter(({ text }) => text.includes("rizom.ai"))
        .map(({ path }) => path),
    ).toEqual([]);
  });

  it("is rendered without contacting anything", async () => {
    const repo = await newFleet();
    const contacted: string[] = [];

    const result = await runCommand(
      { command: "render", args: [repo], flags: {} },
      {
        lookupHost: (hostname) => {
          contacted.push(hostname);
          return Promise.reject(new Error("no such host"));
        },
        fetchImpl: (input) => {
          contacted.push(input instanceof Request ? input.url : String(input));
          return Promise.reject(new Error("unreachable"));
        },
      },
    );

    expect(result.success).toBe(true);
    expect(contacted).toEqual([]);
    expect(await readFile(join(repo, "views", "users.md"), "utf8")).toContain(
      "| alice.example.com | rover-alice-content | on | unknown | unknown | unknown | unknown |",
    );
  });
});
