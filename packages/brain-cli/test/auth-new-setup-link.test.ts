import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService } from "@brains/auth-service";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";
import { resetBootFn, setBootFn, type BootedBrain } from "../src/lib/boot";
import {
  resetCanonicalDefinition,
  setCanonicalDefinition,
} from "../src/lib/definition-registry";

const LINK = /https:\/\/brain\.example\.com\/setup\?token=setup_[\w-]+/;

describe("brain auth new-setup-link", () => {
  let dir: string;
  let running: AuthService;
  let modes: (string | undefined)[];
  let stopped: number;

  const makeService = (): AuthService =>
    new AuthService({
      storageDir: join(dir, "data", "auth"),
      issuer: "https://brain.example.com",
      issuesSetupLinks: false,
    });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "brain-new-setup-link-"));
    await writeFile(
      join(dir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\n",
    );
    modes = [];
    stopped = 0;
    running = makeService();
    setCanonicalDefinition({
      name: "brain",
      model: "gpt-6-luna",
      version: "1.0.0",
      capabilities: [],
      interfaces: [],
    });
    setBootFn(async (_cwd, _definition, flags): Promise<BootedBrain> => {
      modes.push(flags.mode);
      const service = makeService();
      return {
        getShell: (): ReturnType<BootedBrain["getShell"]> => ({
          getMCPService: (): {
            getCliTools: () => [];
            listTools: () => [];
          } => ({
            getCliTools: (): [] => [],
            listTools: (): [] => [],
          }),
          getAuthRegistry: (): { get: () => AuthService } => ({
            get: (): AuthService => service,
          }),
        }),
        stop: async (): Promise<void> => {
          stopped += 1;
          await service.close();
        },
      };
    });
  });

  afterEach(async () => {
    resetBootFn();
    resetCanonicalDefinition();
    await running.close();
    await rm(dir, { recursive: true, force: true });
  });

  const opens = async (link: string): Promise<boolean> =>
    (await running.handleRequest(new Request(link))).status === 200;

  it("prints a link that replaces the mailed one, without starting the brain", async () => {
    const mailed = await running.getPasskeySetupRequired();
    if (!mailed) throw new Error("expected a setup link");
    await running.recordSetupEmailDelivery(
      mailed.setupTokenId,
      "ownre@example.com",
    );

    const result = await runCommand(parseArgs(["auth", "new-setup-link"]), dir);

    expect(result.success).toBe(true);
    const [link = ""] = LINK.exec(result.message ?? "") ?? [];
    expect(await opens(link)).toBe(true);
    expect(await opens(mailed.setupUrl)).toBe(false);
    expect(modes).toEqual(["register-only"]);
    expect(stopped).toBe(1);
  });

  it("runs only on the machine the brain is on", async () => {
    const result = await runCommand(
      parseArgs([
        "auth",
        "new-setup-link",
        "--remote",
        "https://brain.example.com",
      ]),
      dir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("does not support --remote");
    expect(modes).toEqual([]);
  });
});
