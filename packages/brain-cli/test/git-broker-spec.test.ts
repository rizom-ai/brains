import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { shellConfigSchema } from "@brains/core";
import {
  BRAIN_DEFAULT_DATA_DIR,
  resolveGitBrokerEntrypointPath,
  resolveGitBrokerSpec,
  supervisedGitBrokerSpec,
} from "../src/lib/git-broker-spec";

/**
 * Whether a broker starts at all is decided here, from the same `brain.yaml`
 * the app roles read.
 */

describe("git broker spec", () => {
  it("selects a lightweight sibling entrypoint only when it exists", () => {
    const root = mkdtempSync(join(tmpdir(), "git-broker-entrypoint-"));
    const brainEntrypoint = join(root, "brain.js");
    const brokerEntrypoint = join(root, "git-broker.js");
    try {
      expect(resolveGitBrokerEntrypointPath(brainEntrypoint)).toBeUndefined();
      writeFileSync(brokerEntrypoint, "// broker\n");
      expect(resolveGitBrokerEntrypointPath(brainEntrypoint)).toBe(
        brokerEntrypoint,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("owns the content directory of a Brain without a remote, for its local history", () => {
    const local = {
      socketPath: join("/brain", ".brain-runtime", "git-broker.sock"),
      checkoutPath: join("/brain", "brain-data"),
    };
    expect(
      resolveGitBrokerSpec("/brain", { brain: "brain", bundles: ["core"] }),
    ).toEqual(local);
    // A git block that names no remote is the same.
    expect(
      resolveGitBrokerSpec("/brain", {
        brain: "brain",
        bundles: ["core"],
        plugins: { "directory-sync": { git: { branch: "main" } } },
      }),
    ).toEqual(local);
    // Another definition says it runs directory sync by configuring it.
    expect(
      resolveGitBrokerSpec("/brain", {
        brain: "@example/brain",
        plugins: { "directory-sync": { autoSync: true } },
      }),
    ).toEqual(local);
  });

  it("starts no broker for a Brain that runs no directory sync", () => {
    expect(
      resolveGitBrokerSpec("/brain", { brain: "@example/brain" }),
    ).toBeUndefined();
    expect(
      resolveGitBrokerSpec("/brain", {
        brain: "brain",
        bundles: ["core"],
        remove: ["directory-sync"],
      }),
    ).toBeUndefined();
  });

  it("keeps no local history where the checkout would contain the socket", () => {
    expect(
      resolveGitBrokerSpec("/brain", {
        brain: "brain",
        bundles: ["core"],
        plugins: { "directory-sync": { syncPath: "." } },
      }),
    ).toBeUndefined();
  });

  it("starts a Brain without a remote where no socket address fits, without history", () => {
    const deep = join("/", "x".repeat(120));
    const previous = process.env["TMPDIR"];
    process.env["TMPDIR"] = join("/", "t".repeat(80));
    try {
      expect(
        resolveGitBrokerSpec(deep, { brain: "brain", bundles: ["core"] }),
      ).toBeUndefined();
      // One that asked for a remote still hears from the broker why not.
      expect(
        resolveGitBrokerSpec(deep, {
          brain: "brain",
          plugins: { "directory-sync": { git: { repo: "example/content" } } },
        }),
      ).toBeDefined();
    } finally {
      if (previous === undefined) delete process.env["TMPDIR"];
      else process.env["TMPDIR"] = previous;
    }
  });

  it("doesn't start an idle broker before Studio connects or displace a deployment remote", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "git-broker-delegation-"));
    const ownerGit = { repositories: ["example/content"] };
    const config = {
      brain: "brain",
      plugins: { "directory-sync": { ownerGit } },
    };
    try {
      expect(resolveGitBrokerSpec(cwd, config)).toBeUndefined();
      expect(
        await supervisedGitBrokerSpec(cwd, config, { XDG_DATA_HOME: cwd }),
      ).toBeUndefined();
      const deployment = {
        brain: "brain",
        plugins: {
          "directory-sync": { ownerGit, git: { repo: "operator/data" } },
        },
      };
      expect(await supervisedGitBrokerSpec(cwd, deployment)).toEqual(
        resolveGitBrokerSpec(cwd, deployment),
      );
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("derives one socket per instance, outside the checkout", () => {
    const spec = resolveGitBrokerSpec("/brain", {
      brain: "brain",
      plugins: {
        "directory-sync": { git: { repo: "rizom-ai/content" } },
      },
    });

    // Inside the checkout the socket would be a file Git could stage, and a
    // clone or reset could remove the ownership boundary itself.
    expect(spec).toEqual({
      socketPath: join("/brain", ".brain-runtime", "git-broker.sock"),
      checkoutPath: join("/brain", "brain-data"),
    });
  });

  it("keeps one socket per instance when the instance path is too long for a unix socket", () => {
    const cwd = join("/", "x".repeat(120));
    const spec = resolveGitBrokerSpec(cwd, {
      brain: "brain",
      plugins: {
        "directory-sync": { git: { repo: "rizom-ai/content" } },
      },
    });

    if (!spec) throw new Error("Expected a broker spec");
    expect(Buffer.byteLength(spec.socketPath)).toBeLessThanOrEqual(107);
    expect(spec.socketPath.startsWith(cwd)).toBe(false);
    expect(spec.checkoutPath).toBe(join(cwd, "brain-data"));
  });

  it("refuses a configuration whose checkout would contain the socket", () => {
    expect(() =>
      resolveGitBrokerSpec("/brain", {
        brain: "brain",
        plugins: {
          "directory-sync": {
            syncPath: ".",
            git: { repo: "rizom-ai/content" },
          },
        },
      }),
    ).toThrow(/runtime directory/);
  });

  it("assumes the data dir the shell actually defaults to", () => {
    // The broker child and the app roles must resolve the same checkout. They
    // derive it from separate processes, so the shared assumption is pinned
    // rather than left to drift.
    const shellDefaults = shellConfigSchema.parse({
      name: "test",
      version: "0.0.0",
      database: { url: "file:test.db" },
      jobQueueDatabase: { url: "file:jobs.db" },
      conversationDatabase: { url: "file:conversations.db" },
      runtimeStateDatabase: { url: "file:runtime.db" },
      embeddingDatabase: { url: "file:embeddings.db" },
      embedding: { url: "file:embedding.db" },
      ai: { model: "test", apiKey: "test-key" },
    });

    expect(shellDefaults.dataDir).toBe(BRAIN_DEFAULT_DATA_DIR);
  });
});
