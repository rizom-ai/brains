import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import {
  mkdirSync,
  existsSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { parseArgs } from "../src/parse-args";
import { runCommand, type CommandResult } from "../src/run-command";
import { authoringReference } from "../src/commands/package-api";
import ledger from "./fixtures/public-authoring/export-ledger.json" with { type: "json" };

describe("parseArgs", () => {
  it("should parse 'init' with directory as first arg", () => {
    const result = parseArgs(["init", "mybrain"]);
    expect(result.command).toBe("init");
    expect(result.args[0]).toBe("mybrain");
  });

  it("should parse 'init' with --recipe flag", () => {
    const result = parseArgs(["init", "--recipe", "personal"]);
    expect(result.command).toBe("init");
    expect(result.flags["recipe"]).toBe("personal");
  });

  it("should parse 'init' with --domain flag", () => {
    const result = parseArgs(["init", "--domain", "mybrain.rizom.ai"]);
    expect(result.command).toBe("init");
    expect(result.flags["domain"]).toBe("mybrain.rizom.ai");
  });

  it("should parse 'init' with --content-repo flag", () => {
    const result = parseArgs([
      "init",
      "--content-repo",
      "github:user/brain-data",
    ]);
    expect(result.command).toBe("init");
    expect(result.flags["content-repo"]).toBe("github:user/brain-data");
  });

  it("should parse 'init' with --backend flag", () => {
    const result = parseArgs(["init", "--backend", "env"]);
    expect(result.command).toBe("init");
    expect(result.flags["backend"]).toBe("env");
  });

  it("should parse 'init' with --regen flag", () => {
    const result = parseArgs(["init", "mybrain", "--deploy", "--regen"]);
    expect(result.command).toBe("init");
    expect(result.flags["deploy"]).toBe(true);
    expect(result.flags["regen"]).toBe(true);
  });

  it("should parse 'cert:bootstrap' with --push-to flag", () => {
    const result = parseArgs(["cert:bootstrap", "--push-to", "gh"]);
    expect(result.command).toBe("cert:bootstrap");
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("should parse 'secrets:push' with --push-to flag", () => {
    const result = parseArgs(["secrets:push", "--push-to", "gh"]);
    expect(result.command).toBe("secrets:push");
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("should parse 'secrets:push' with --all and --only flags", () => {
    const result = parseArgs([
      "secrets:push",
      "--all",
      "--only",
      "AI_API_KEY,HCLOUD_TOKEN",
    ]);
    expect(result.command).toBe("secrets:push");
    expect(result.flags["all"]).toBe(true);
    expect(result.flags["only"]).toBe("AI_API_KEY,HCLOUD_TOKEN");
  });

  it("should parse 'secrets:push' with --dry-run flag", () => {
    const result = parseArgs(["secrets:push", "--dry-run"]);
    expect(result.command).toBe("secrets:push");
    expect(result.flags["dry-run"]).toBe(true);
  });

  it("should parse 'start' with --startup-check flag", () => {
    const result = parseArgs(["start", "--startup-check"]);
    expect(result.command).toBe("start");
    expect(result.flags["startup-check"]).toBe(true);
  });

  it("should parse 'ssh-key:bootstrap' with --push-to flag", () => {
    const result = parseArgs(["ssh-key:bootstrap", "--push-to", "gh"]);
    expect(result.command).toBe("ssh-key:bootstrap");
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("should parse 'auth reset-passkeys' recovery flags", () => {
    const result = parseArgs([
      "auth",
      "reset-passkeys",
      "--yes",
      "--storage-dir",
      "./runtime/auth",
    ]);
    expect(result.command).toBe("auth");
    expect(result.args).toEqual(["reset-passkeys"]);
    expect(result.flags["yes"]).toBe(true);
    expect(result.flags["storage-dir"]).toBe("./runtime/auth");
  });

  it("should parse 'auth reinitialize-access' recovery flags", () => {
    const result = parseArgs([
      "auth",
      "reinitialize-access",
      "--yes",
      "--storage-dir",
      "./runtime/auth",
    ]);
    expect(result.command).toBe("auth");
    expect(result.args).toEqual(["reinitialize-access"]);
    expect(result.flags["yes"]).toBe(true);
    expect(result.flags["storage-dir"]).toBe("./runtime/auth");
  });

  it("should parse 'config migrate'", () => {
    const result = parseArgs(["config", "migrate", "--recipe", "professional"]);
    expect(result.command).toBe("config");
    expect(result.args).toEqual(["migrate"]);
    expect(result.flags["recipe"]).toBe("professional");
  });

  it("should parse --help flag", () => {
    const result = parseArgs(["--help"]);
    expect(result.command).toBe("help");
  });

  it("should parse -h flag", () => {
    const result = parseArgs(["-h"]);
    expect(result.command).toBe("help");
  });

  it("should parse --version flag", () => {
    const result = parseArgs(["--version"]);
    expect(result.command).toBe("version");
  });

  it("should default to 'help' with no args", () => {
    const result = parseArgs([]);
    expect(result.command).toBe("help");
  });
});

describe("brain package api", () => {
  it("indexes every stable name and no private names", () => {
    const index = authoringReference();
    expect([...index.keys()]).toEqual(Object.keys(ledger.entries));
    for (const [name, entry] of Object.entries(ledger.entries)) {
      expect(index.get(name)?.names.sort()).toEqual([...entry.stable].sort());
    }
  });

  it("finds the contribution guide by topic and individual contracts by helper or agent name", async () => {
    const lookup = (query: string): Promise<CommandResult> =>
      runCommand(parseArgs(["package", "api", query]), tmpdir());
    const guide = (await lookup("capabilities")).message;
    expect(guide).toContain("defineAgentCapability");
    expect(guide).toContain("agentCapabilities(level)");
    expect(guide).not.toContain("### Actions");
    for (const [helper, tool, requirement] of [
      ["analytics.report", "system_analytics", "returning an object"],
      ["connections.status", "system_connections", "status: string"],
      ["connections.disconnect", "system_disconnect", "confirmation"],
      ["transition", "system_transition", "entityId"],
      ["capacityDetail", "system_capacity", "Admin-only"],
    ] as const) {
      expect(guide).toContain(tool);
      const contract = (await lookup(helper)).message;
      expect(contract).toContain(helper);
      expect(contract).toContain(requirement);
      expect((await lookup(tool)).message).toBe(contract);
    }
    const connections = (await lookup("connections")).message;
    expect(connections).toContain("connections.status");
    expect(connections).toContain("connections.disconnect");
  });

  it("searches symbols, entries and prose without a brain", async () => {
    const lookup = (...query: string[]): Promise<CommandResult> =>
      runCommand(parseArgs(["package", "api", ...query]), tmpdir());
    expect((await lookup("definetool")).message).toContain(
      "@rizom/brain/services: defineTool",
    );
    expect((await lookup("@rizom/site")).message).toContain("defineSite");
    const phrase = await lookup("durable", "jobs");
    expect(phrase.success).toBeTrue();
    expect(phrase.message).toContain("declares durable jobs");
    expect((await lookup("nonexistent-symbol")).success).toBeFalse();
  });
});

describe("brain package create", () => {
  let cwd: string;
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "brain-package-"));
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  it("keeps the scope in the manifest and refuses to overwrite a project", async () => {
    const command = parseArgs([
      "package",
      "create",
      "service",
      "@example/my-calendar",
    ]);
    const created = await runCommand(command, cwd);
    expect(created.success).toBeTrue();
    expect(created.message).toContain(
      "cd my-calendar && bun install && bun run verify",
    );
    expect(created.message).toContain("bun test --watch test/index.test.ts");
    expect(created.message).toContain("brain package api capabilities");
    const dir = join(cwd, "my-calendar");
    expect(readFileSync(join(dir, "package.json"), "utf8")).toContain(
      "@example/my-calendar",
    );
    const scripts = JSON.parse(
      readFileSync(join(dir, "package.json"), "utf8"),
    ).scripts;
    expect(scripts.prepack).toBe("bun run build");
    expect(scripts.verify).toBe("bun run check && bun test && bun run build");
    // Bun's own checker; --no-script keeps it from rerunning this script.
    expect(scripts.check).toBe(
      "bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json",
    );
    expect(scripts.build).toBe("tsc -p tsconfig.json");
    const source = join(dir, "src/index.ts");
    expect(readFileSync(source, "utf8")).toContain("defineRead(");
    expect(readFileSync(source, "utf8")).toContain("greet.bind(context,");
    const test = readFileSync(join(dir, "test/index.test.ts"), "utf8");
    expect(test).toContain("brain.read(greet, input");
    expect(test).toContain('brain.agentTool("trusted", "my-calendar_greet"');
    writeFileSync(source, "// my work");
    expect((await runCommand(command, cwd)).success).toBeFalse();
    expect(readFileSync(source, "utf8")).toBe("// my work");
  });

  // Booting a brain can outlast Bun's 5-second default on a busy machine.
  it.each(["service", "entity", "interface"])(
    "gives the %s starter's test time to boot a brain",
    async (family) => {
      await runCommand(
        parseArgs(["package", "create", family, `my-${family}`]),
        cwd,
      );
      const test = readFileSync(
        join(cwd, `my-${family}`, "test/index.test.ts"),
        "utf8",
      );
      expect(test).toContain("await startTestBrain(");
      expect(test).toEndWith("\n}, 60_000);\n");
    },
  );

  it("requires an npm scope for sites before creating any files, but not for services", async () => {
    const create = (kind: string, name: string): Promise<CommandResult> =>
      runCommand(parseArgs(["package", "create", kind, name]), cwd);
    const refused = await create("site", "my-site");
    expect(refused.success).toBeFalse();
    expect(refused.message).toContain("@example/my-site");
    expect(existsSync(join(cwd, "my-site"))).toBeFalse();
    expect((await create("site", "@example/my-site")).success).toBeTrue();
    expect((await create("service", "my-calendar")).success).toBeTrue();
  });

  it("rejects invalid families, paths and extra arguments", async () => {
    for (const args of [
      ["other", "foo"],
      ["site", "../foo"],
      ["service"],
      ["entity", "foo", "bar"],
    ]) {
      const result = await runCommand(
        parseArgs(["package", "create", ...args]),
        cwd,
      );
      expect(result.success).toBeFalse();
      expect(result.message).toContain("Usage: brain package create");
    }
  });
});

describe("brain auth recovery", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-cli-auth-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  it("requires --yes before resetting passkeys", async () => {
    const { runCommand } = await import("../src/run-command");
    const authDir = join(testDir, "data", "auth");
    mkdirSync(authDir, { recursive: true });
    writeFileSync(
      join(authDir, "oauth-passkeys.json"),
      JSON.stringify({ credentials: [{ id: "credential" }] }),
    );

    const result = await runCommand(
      {
        command: "auth",
        args: ["reset-passkeys"],
        flags: { "storage-dir": authDir },
      },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("--yes");
    expect(
      readFileSync(join(authDir, "oauth-passkeys.json"), "utf8"),
    ).toContain("credential");
  });

  it("requires --yes before reinitializing access", async () => {
    const { runCommand } = await import("../src/run-command");
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\npermissions:\n  admins:\n    - discord:admin\n",
    );

    const result = await runCommand(
      {
        command: "auth",
        args: ["reinitialize-access"],
        flags: {},
      },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("--yes");
    expect(existsSync(join(testDir, "data", "auth", "auth.db"))).toBe(false);
  });

  it("reinitializes DB-backed exact access from brain.yaml", async () => {
    const { runCommand } = await import("../src/run-command");
    const { AuthService } = await import("@brains/auth-service");
    writeFileSync(
      join(testDir, "brain.yaml"),
      [
        "brain: brain",
        "bundleContract: capability-bundles-v1",
        "bundles: [core]",
        "permissions:",
        "  admins:",
        "    - discord:admin-1",
        "  trusted:",
        "    - discord:trusted-1",
        "  anchors:",
        "    - discord:owner-1",
        "",
      ].join("\n"),
    );

    const result = await runCommand(
      {
        command: "auth",
        args: ["reinitialize-access"],
        flags: { yes: true },
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("Access reinitialized");
    const service = new AuthService({
      storageDir: join(testDir, "data", "auth"),
    });
    expect(
      await service.resolveInterfacePrincipal("discord", "admin-1"),
    ).toEqual({ permissionLevel: "admin", isAnchor: false });
    expect(
      await service.resolveInterfacePrincipal("discord", "trusted-1"),
    ).toEqual({ permissionLevel: "trusted", isAnchor: false });
    expect(
      await service.resolveInterfacePrincipal("discord", "owner-1"),
    ).toEqual({ permissionLevel: "public", isAnchor: true });
    await service.close();
  });

  it("treats empty access lists as absent during reinitialization", async () => {
    const { runCommand } = await import("../src/run-command");
    writeFileSync(
      join(testDir, "brain.yaml"),
      "brain: brain\nbundleContract: capability-bundles-v1\nbundles: [core]\nadmins:\n  - discord:admin-1\nanchors:\n",
    );

    const result = await runCommand(
      {
        command: "auth",
        args: ["reinitialize-access"],
        flags: { yes: true },
      },
      testDir,
    );

    expect(result.success).toBe(true);
  });

  it("atomically clears auth.db passkeys and active OAuth state", async () => {
    const { runCommand } = await import("../src/run-command");
    const {
      AuthCredentialStore,
      AuthIdentityStore,
      AuthRuntimeDatabase,
      AuthService,
      RuntimeAuthorizationCodeStore,
      RuntimeAuthSessionStore,
      RuntimeRefreshTokenStore,
    } = await import("@brains/auth-service");
    const authDir = join(testDir, "data", "auth");
    mkdirSync(authDir, { recursive: true });
    const legacyPasskeys = JSON.stringify({
      credentials: [{ id: "legacy-credential" }],
    });
    writeFileSync(join(authDir, "oauth-passkeys.json"), legacyPasskeys);

    const service = new AuthService({
      storageDir: authDir,
      issuer: "http://localhost:8080",
    });
    const user = await service.createUser({
      displayName: "Recovery Admin",
      role: "admin",
    });
    const client = await service.registerClient({
      redirect_uris: ["http://localhost:6274/oauth/callback"],
      client_name: "Recovery client",
    });
    await service.getJwks();
    const previousSetupUrl = service.getSetupUrl();
    if (!previousSetupUrl) throw new Error("Expected initial setup URL");
    await service.close();

    const database = new AuthRuntimeDatabase({ storageDir: authDir });
    await database.start();
    const credentials = new AuthCredentialStore(database.db);
    await credentials.addPasskey({
      id: "credential-1",
      userId: user.userId,
      publicKey: "public-key",
      counter: 0,
      credentialBackedUp: false,
    });
    await credentials.saveChallenge({
      challenge: "registration-challenge",
      kind: "registration",
      userId: user.userId,
      expiresAt: Date.now() + 60_000,
    });
    await new AuthIdentityStore(database.db).attachIdentity({
      userId: user.userId,
      type: "passkey",
      subject: "credential-1",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: "webauthn" },
    });
    await new RuntimeAuthSessionStore(database).createSession(user.userId);
    await new RuntimeAuthorizationCodeStore(database).createCode({
      clientId: client.client_id,
      redirectUri: client.redirect_uris[0] ?? "",
      codeChallenge: "challenge",
      subject: user.userId,
    });
    await new RuntimeRefreshTokenStore(database).issueToken({
      clientId: client.client_id,
      subject: user.userId,
    });
    await database.stop();

    const result = await runCommand(
      {
        command: "auth",
        args: ["reset-passkeys"],
        flags: { "storage-dir": authDir, yes: true },
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("auth.db");
    expect(result.message).toContain("Restart the brain");
    const resetDatabase = new AuthRuntimeDatabase({ storageDir: authDir });
    await resetDatabase.start();
    try {
      for (const table of [
        "passkey_credentials",
        "webauthn_challenges",
        "auth_sessions",
        "oauth_auth_codes",
        "oauth_refresh_tokens",
      ]) {
        const count = await resetDatabase.client.execute(
          `SELECT COUNT(*) AS count FROM ${table}`,
        );
        expect(Number(count.rows[0]?.["count"])).toBe(0);
      }
      const passkeyClaims = await resetDatabase.client.execute(
        "SELECT COUNT(*) AS count FROM person_identity_claims WHERE type = 'passkey'",
      );
      expect(Number(passkeyClaims.rows[0]?.["count"])).toBe(0);
      const activeGlobalSetupTokens = await resetDatabase.client.execute(
        "SELECT COUNT(*) AS count FROM setup_tokens WHERE target_user_id IS NULL AND consumed_at IS NULL",
      );
      expect(Number(activeGlobalSetupTokens.rows[0]?.["count"])).toBe(0);
      for (const table of [
        "auth_users",
        "oauth_clients",
        "oauth_signing_keys",
      ]) {
        const count = await resetDatabase.client.execute(
          `SELECT COUNT(*) AS count FROM ${table}`,
        );
        expect(Number(count.rows[0]?.["count"])).toBeGreaterThan(0);
      }
    } finally {
      await resetDatabase.stop();
    }
    expect(readFileSync(join(authDir, "oauth-passkeys.json"), "utf8")).toBe(
      legacyPasskeys,
    );
    const restarted = new AuthService({
      storageDir: authDir,
      issuer: "http://localhost:8080",
    });
    await restarted.initialize();
    expect(await restarted.hasPasskeyCredentials()).toBe(false);
    expect(restarted.getSetupUrl()).toStartWith(
      "http://localhost:8080/setup?token=setup_",
    );
    expect(restarted.getSetupUrl()).not.toBe(previousSetupUrl);
    await restarted.close();
  });
});

describe("brain init (end-to-end)", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-cli-e2e-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  it("should require directory argument", async () => {
    const { runCommand } = await import("../src/run-command");
    const result = await runCommand(
      {
        command: "init",
        flags: { recipe: "personal" },
        args: [],
      },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("directory");
  });

  it("lists the runner commands in diagnostics help", async () => {
    writeFileSync(join(testDir, "brain.yaml"), "brain: brain\n");
    const result = await runCommand(parseArgs(["diagnostics"]), testDir);
    expect(result.message).toMatch(/^\s+search\s/m);
    expect(result.message).toMatch(/^\s+usage\s/m);
    expect(result.message).toMatch(/^\s+reconciliation\s/m);
  });

  it("should scaffold files in specified directory", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: { recipe: "personal" },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(existsSync(join(outDir, "brain.yaml"))).toBe(true);
    expect(existsSync(join(outDir, ".env.example"))).toBe(true);
    expect(existsSync(join(outDir, "package.json"))).toBe(true);
    expect(existsSync(join(outDir, "README.md"))).toBe(true);
  });

  it("scaffolds an absolute target at that path, not under cwd", async () => {
    const { runCommand } = await import("../src/run-command");
    const cwd = join(testDir, "elsewhere");
    mkdirSync(cwd);
    const outDir = join(testDir, "absolute-brain");
    const result = await runCommand(
      {
        command: "init",
        flags: { recipe: "personal", "no-interactive": true },
        args: [outDir],
      },
      cwd,
    );

    expect(result.success).toBe(true);
    expect(existsSync(join(outDir, "brain.yaml"))).toBe(true);
    expect(existsSync(join(cwd, outDir))).toBe(false);
  });

  it("resolves a relative target against cwd", async () => {
    const { runCommand } = await import("../src/run-command");
    const result = await runCommand(
      {
        command: "init",
        flags: { recipe: "personal", "no-interactive": true },
        args: ["nested/../relative-brain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(existsSync(join(testDir, "relative-brain", "brain.yaml"))).toBe(
      true,
    );
  });

  it("should write .env when --openai-api-key is provided non-interactively", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: {
          recipe: "personal",
          "openai-api-key": "sk-test-12345",
          "no-interactive": true,
        },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    const env = readFileSync(join(outDir, ".env"), "utf-8");
    expect(env).toContain("OPENAI_API_KEY=sk-test-12345");
  });

  it("should not write .env when no key flag is given in non-interactive mode", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: { recipe: "personal", "no-interactive": true },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(existsSync(join(outDir, ".env"))).toBe(false);
  });

  it("refuses key flags that leave a model without its provider's key", async () => {
    const { runCommand } = await import("../src/run-command");
    const result = await runCommand(
      {
        command: "init",
        flags: {
          recipe: "personal",
          "anthropic-api-key": "sk-ant-test",
          model: "claude-sonnet-5",
          "no-interactive": true,
        },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "openai:text-embedding-3-small needs OPENAI_API_KEY",
    );
    expect(existsSync(join(testDir, "mybrain"))).toBe(false);
  });

  it("writes a key per provider and the chat model they cover", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: {
          recipe: "personal",
          "anthropic-api-key": "sk-ant-test",
          "openai-api-key": "sk-proj-test",
          model: "claude-sonnet-5",
          "no-interactive": true,
        },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    const env = readFileSync(join(outDir, ".env"), "utf-8");
    expect(env).toContain("ANTHROPIC_API_KEY=sk-ant-test");
    expect(env).toContain("OPENAI_API_KEY=sk-proj-test");
    expect(readFileSync(join(outDir, "brain.yaml"), "utf-8")).toContain(
      "model: claude-sonnet-5",
    );
  });

  it("should activate git block when --content-repo is provided non-interactively", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: {
          recipe: "personal",
          "content-repo": "user/brain-data",
          "openai-api-key": "sk-test-12345",
          "no-interactive": true,
        },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    const yaml = readFileSync(join(outDir, "brain.yaml"), "utf-8");
    expect(yaml).toMatch(/^\s*directory-sync:\s*$/m);
    expect(yaml).toContain("repo: user/brain-data");
    const env = readFileSync(join(outDir, ".env"), "utf-8");
    expect(env).toContain("GIT_SYNC_TOKEN=");
  });

  it("should pass the selected backend through to .env.schema", async () => {
    const { runCommand } = await import("../src/run-command");
    const outDir = join(testDir, "mybrain");
    const result = await runCommand(
      {
        command: "init",
        flags: {
          recipe: "personal",
          backend: "env",
          "openai-api-key": "sk-test-12345",
          "no-interactive": true,
        },
        args: ["mybrain"],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    const envSchema = readFileSync(join(outDir, ".env.schema"), "utf-8");
    expect(envSchema).toContain("@plugin(@varlock/env-plugin)");
    expect(envSchema).not.toContain("OP_TOKEN=");
  });
});

describe("secrets push (end-to-end)", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-cli-secrets-push-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  it("should dry-run secrets push without contacting a backend", async () => {
    writeFileSync(
      join(testDir, ".env.schema"),
      [
        "AI_API_KEY=",
        "",
        "# ---- secret backend bootstrap ----",
        "OP_TOKEN=",
        "",
      ].join("\n"),
    );
    writeFileSync(join(testDir, ".env"), "AI_API_KEY=sk-test-12345\n");

    const { runCommand } = await import("../src/run-command");
    const result = await runCommand(
      {
        command: "secrets:push",
        flags: { "push-to": "gh", "dry-run": true },
        args: [],
      },
      testDir,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("Dry run");
  });
});

describe("help output", () => {
  it("uses only the requested command's usage and flags", async () => {
    const help = async (...args: string[]): Promise<string | undefined> =>
      (await runCommand(parseArgs(args), tmpdir())).message;
    const create = await help("package", "create", "--help");
    expect(create).toContain(
      "Usage: brain package create <service|entity|interface|site> <name>",
    );
    expect(create).toBe(await help("package:create", "-h"));
    expect(create).toBe(await help("help", "package", "create"));
    expect(create).not.toContain("--recipe");
    const init = await help("init", "--help");
    expect(init).toContain("--recipe");
    expect(init).not.toContain("{directory}.rizom.ai");
    expect(await help("diagnostics", "--help")).toContain("usage");
    expect(await help("package", "--help")).toContain("package:api");
    expect(await help("start", "--help")).not.toContain("--child");
  });

  it("says brain commands are unavailable when the brain will not start", async () => {
    // Previously the failure was swallowed and help simply printed no brain
    // commands, indistinguishable from a brain that declares none.
    const dir = mkdtempSync(join(tmpdir(), "brain-help-"));
    writeFileSync(join(dir, "bun.lock"), "");
    writeFileSync(join(dir, "brain.yaml"), "brain: test\n");
    mkdirSync(join(dir, "shell", "app", "src"), { recursive: true });
    writeFileSync(
      join(dir, "shell", "app", "src", "runner.ts"),
      "process.exit(1);\n",
    );

    const written: string[] = [];
    const original = console.log;
    console.log = (...args: unknown[]): void => {
      written.push(args.map(String).join(" "));
    };

    try {
      await runCommand({ command: "help", args: [], flags: {} }, dir);
    } finally {
      console.log = original;
      rmSync(dir, { recursive: true, force: true });
    }

    expect(written.join("\n")).toContain("Brain commands: unavailable");
  });
});

describe("--remote on built-in commands", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-cli-remote-"));
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it("refuses instead of booting a local brain next to the remote one", async () => {
    const result = await runCommand(
      {
        command: "tool",
        args: ["system_list", '{"entityType":"note"}'],
        flags: { remote: "http://localhost:1" },
      },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("--remote");
    expect(result.message).toContain("brain tool");
    expect(existsSync(join(testDir, "data"))).toBe(false);
  });

  // Which commands a remote brain offers depends on its MCP mode; `help`
  // lists them in every mode.
  it("points to the list of commands the remote brain offers", async () => {
    const result = await runCommand(
      { command: "start", args: [], flags: { remote: "rover.rizom.ai" } },
      testDir,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("`brain --remote rover.rizom.ai help`");
    expect(result.message).not.toContain("brain status");
  });
});
