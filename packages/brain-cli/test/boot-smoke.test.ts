import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

/**
 * Boots the built artifact, not the source graph. The runtime ships as
 * separate bundles (brain.js loading dist/model.js at runtime), and two boot
 * regressions have shipped invisibly because only the built binary exercises
 * that split: definition metadata resolution and cross-bundle module state.
 * Unit suites run on a single module graph and can never catch either.
 */

const packageDir = join(import.meta.dir, "..");

function freePort(): number {
  const listener = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: { data() {} },
  });
  const { port } = listener;
  listener.stop(true);
  return port;
}

interface BootOutcome {
  log: string;
  listening: boolean;
}

/**
 * Bun types a spawned stdio slot as a stream, a file descriptor, or nothing,
 * depending on how the process was configured. Checking is what makes this a
 * stream; asserting it would read a file descriptor as one.
 */
function readableStream(
  stream: unknown,
): ReadableStream<Uint8Array> | undefined {
  return stream instanceof ReadableStream ? stream : undefined;
}

async function waitForListening(
  proc: ReturnType<typeof Bun.spawn>,
  timeoutMs: number,
): Promise<BootOutcome> {
  let log = "";
  const listen = async (
    stream: ReadableStream<Uint8Array> | undefined,
  ): Promise<BootOutcome | undefined> => {
    if (!stream) return undefined;
    const decoder = new TextDecoder();
    const reader = stream.getReader();
    const pump = async (): Promise<BootOutcome | undefined> => {
      const { done, value } = await reader.read();
      if (done) return undefined;
      log += decoder.decode(value, { stream: true });
      if (log.includes("Production server listening")) {
        return { log, listening: true };
      }
      return pump();
    };
    return pump();
  };
  const exited = proc.exited.then((): BootOutcome => ({
    log,
    listening: false,
  }));
  // A deadline for the race below, not a wait: whichever of the streams, the
  // exit, or this resolves first decides the outcome, and this one only wins
  // when the process never reported either way.
  const timedOut = Bun.sleep(timeoutMs).then((): BootOutcome => ({
    log,
    listening: false,
  }));
  const outcome = await Promise.race([
    listen(readableStream(proc.stdout)),
    listen(readableStream(proc.stderr)),
    exited,
    timedOut,
  ]);
  return outcome ?? { log, listening: false };
}

describe("built binary boot smoke", () => {
  it("boots the canonical model and serves HTTP", async () => {
    const instanceDir = mkdtempSync(join(tmpdir(), "brain-boot-smoke-"));
    const productionPort = freePort();
    writeFileSync(
      join(instanceDir, "brain.yaml"),
      [
        "brain: brain",
        "bundleContract: capability-bundles-v1",
        "anchor: person",
        "kind: professional",
        "bundles:",
        "  - core",
        "  - web",
        // An add:-ed plugin loads an opt-in capability alongside the shared
        // runtime bundles, retaining the cross-bundle path under test.
        "add:",
        "  - wishlist",
        `port: ${productionPort}`,
        "plugins:",
        "  onboarding:",
        "    enabled: false",
        // Misspelled: reported by name, and the brain still starts.
        "  directory-snyc:",
        "    syncInterval: 5",
        "",
      ].join("\n"),
    );

    const proc = Bun.spawn(
      ["bun", join(packageDir, "dist", "brain.js"), "start"],
      {
        cwd: instanceDir,
        env: {
          ...process.env,
          NODE_ENV: "production",
          OPENAI_API_KEY: "placeholder-boot-smoke",
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    try {
      const outcome = await waitForListening(proc, 90_000);
      const tail = outcome.log.split("\n").slice(-40).join("\n");

      expect(outcome.listening, `boot log tail:\n${tail}`).toBe(true);
      expect(outcome.log).not.toContain("snapshot provider is not bound");
      expect(outcome.log).not.toContain("failed to start");
      // Once, not again from each process of the brain.
      const misspelled = outcome.log
        .split("\n")
        .filter((line) => line.includes('names "directory-snyc"'));
      expect(misspelled).toHaveLength(1);
      expect(misspelled[0]).toContain('Did you mean "directory-sync"?');

      const response = await fetch(`http://localhost:${productionPort}/`);
      expect(await response.text()).not.toBe("Internal Server Error");
      expect(response.status).toBe(200);

      // The drive comes with the web bundle, on a brain with no content
      // repository and no site, and asks a client without a password for one.
      const drive = await fetch(`http://localhost:${productionPort}/dav/`, {
        method: "PROPFIND",
        headers: { Depth: "0" },
      });
      expect(drive.status).toBe(401);
      expect(drive.headers.get("WWW-Authenticate")).toStartWith("Basic ");
    } finally {
      proc.kill();
      await proc.exited;
      rmSync(instanceDir, { recursive: true, force: true });
    }
  }, 240_000);

  it("boots a fresh instance started from another directory", async () => {
    // The dev start scripts run the CLI from its package directory and name
    // the instance through INIT_CWD, as package managers do.
    const instanceDir = mkdtempSync(join(tmpdir(), "brain-init-cwd-"));
    const launchDir = mkdtempSync(join(tmpdir(), "brain-launch-dir-"));
    const productionPort = freePort();
    writeFileSync(
      join(instanceDir, "brain.yaml"),
      [
        "brain: brain",
        "bundleContract: capability-bundles-v1",
        "anchor: person",
        "kind: professional",
        "bundles:",
        "  - core",
        "  - web",
        `port: ${productionPort}`,
        "plugins:",
        "  onboarding:",
        "    enabled: false",
        "",
      ].join("\n"),
    );

    const proc = Bun.spawn(
      ["bun", join(packageDir, "dist", "brain.js"), "start"],
      {
        cwd: launchDir,
        env: {
          ...process.env,
          INIT_CWD: instanceDir,
          NODE_ENV: "production",
          OPENAI_API_KEY: "placeholder-boot-smoke",
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    try {
      const outcome = await waitForListening(proc, 90_000);
      const tail = outcome.log.split("\n").slice(-40).join("\n");

      expect(outcome.listening, `boot log tail:\n${tail}`).toBe(true);
      expect(existsSync(join(instanceDir, "data", "brain.db"))).toBe(true);
      expect(existsSync(join(launchDir, "data"))).toBe(false);
    } finally {
      proc.kill();
      await proc.exited;
      rmSync(instanceDir, { recursive: true, force: true });
      rmSync(launchDir, { recursive: true, force: true });
    }
  }, 240_000);

  it("refuses to boot in production with a static MCP token", async () => {
    const instanceDir = mkdtempSync(join(tmpdir(), "brain-static-token-"));
    const productionPort = freePort();
    try {
      writeFileSync(
        join(instanceDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "anchor: person",
          "kind: professional",
          "bundles:",
          "  - core",
          "  - web",
          `port: ${productionPort}`,
          "plugins:",
          "  onboarding:",
          "    enabled: false",
          "",
        ].join("\n"),
      );

      const startup = await runProcess(
        [
          "bun",
          join(packageDir, "dist", "brain.js"),
          "start",
          "--startup-check",
        ],
        {
          cwd: instanceDir,
          env: {
            ...process.env,
            NODE_ENV: "production",
            OPENAI_API_KEY: "placeholder-boot-smoke",
            MCP_AUTH_TOKEN: "static-boot-smoke-token",
            XDG_DATA_HOME: join(instanceDir, "xdg-data"),
          },
        },
      );
      const output = `${startup.stdout}${startup.stderr}`;

      expect(startup.exitCode, output).not.toBe(0);
      expect(output).toContain(
        "MCP static bearer token (plugins.mcp.authToken / MCP_AUTH_TOKEN) is for local development only; a production brain refuses it. Remove it and connect MCP clients through OAuth with passkeys.",
      );
      expect(output).not.toContain("Production server listening");
    } finally {
      rmSync(instanceDir, { recursive: true, force: true });
    }
  }, 240_000);

  it("passes startup checks without serving HTTP", async () => {
    const instanceDir = mkdtempSync(join(tmpdir(), "brain-headless-smoke-"));
    try {
      writeFileSync(
        join(instanceDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "anchor: person",
          "kind: professional",
          "bundles:",
          "  - core",
          "plugins:",
          // The first exists but no selected bundle has it.
          "  analytics:",
          "    cloudflare: {}",
          "site:",
          "  varient: wide",
          "permissions:",
          "  entityActions:",
          "    notee: { create: trusted }",
          "",
        ].join("\n"),
      );

      const startup = await runProcess(
        [
          "bun",
          join(packageDir, "dist", "brain.js"),
          "start",
          "--startup-check",
        ],
        {
          cwd: instanceDir,
          env: {
            ...process.env,
            OPENAI_API_KEY: "placeholder-boot-smoke",
            XDG_DATA_HOME: join(instanceDir, "xdg-data"),
          },
        },
      );
      const output = `${startup.stdout}${startup.stderr}`;

      expect(startup.exitCode, output).toBe(0);
      // Each named once, and nothing else about brain.yaml.
      const reported = output
        .split("\n")
        .filter((line) => line.includes("brain.yaml "));
      expect(reported).toEqual([
        expect.stringContaining('plugins names "analytics", which exists but'),
        expect.stringContaining(
          'site names "varient", which is not a setting there; it is ignored. Did you mean "variant"?',
        ),
        expect.stringContaining(
          'permissions.entityActions names "notee", which is not an entity type of this brain; it is ignored. Did you mean "note"?',
        ),
      ]);
      expect(output).toContain("A2A interface registered in tool-only mode");
      expect(output).not.toContain("Production server listening");
      expect(output).not.toContain(
        "MCP HTTP transport requires the brain to serve HTTP",
      );
    } finally {
      rmSync(instanceDir, { recursive: true, force: true });
    }
  }, 240_000);
});
