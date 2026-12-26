import { isRecord } from "@brains/utils/is-record";
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import {
  App,
  registerOverridePackages,
  resolveBundleSelection,
} from "@brains/app";
import { caughtError, waitUntil } from "@brains/test-utils";
import {
  EvalHandlerRegistry,
  resolveEvalSelection,
  resolveEvalConfig,
  shellTestCasesDirectory,
  YAMLLoader,
  type EvalSelection,
  type SuccessCriteria,
  type TestCase,
} from "@brains/ai-evaluation";
import { internalFullScope } from "@brains/plugins";
import { SpendLedger } from "@brains/public-spend";
import { authServiceOf } from "@brains/auth-service";
import { toStrictModelSchema } from "@brains/ai-service";
import { seedPaperstageCounts } from "../scripts/eval-paperstage";
import { parseMarkdown } from "@brains/utils/markdown";
import { parseYamlDocument } from "@brains/utils/yaml";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve as resolvePath } from "node:path";
import { canonicalBundles } from "../src/model/canonical-bundles";
import { canonicalBrain } from "../src/model/canonical-brain";

const manifestPath = join(import.meta.dir, "..", "brain.eval.yaml");

const STARTUP_IMPORT_JOB = "directory-sync:directory-import";

/**
 * Boot, then let the queued startup import finish. The eval runner drains every
 * job, but here embedding and topic jobs call the AI provider with a
 * placeholder key: they only fail, and waiting on them ties these tests to
 * network latency and machine load. The assertions need the imported entities.
 */
async function initializeImported(app: App): Promise<void> {
  await app.initialize();
  const jobs = app.getShell().getJobQueueService();
  await waitUntil(
    async () =>
      (await jobs.getRecentJobs([STARTUP_IMPORT_JOB], 1)).length > 0 &&
      (await jobs.getActiveJobs([STARTUP_IMPORT_JOB])).length === 0,
    "the startup import to finish",
    { timeoutMs: 60_000, intervalMs: 50 },
  );
}
const packageDirectory = join(import.meta.dir, "..");
const testCasesDirectory = join(packageDirectory, "test-cases");
// Loose: resolveEvalSelection reads manifest keys beyond the ones asserted here.
const manifestSchema = z.looseObject({
  plugins: z.record(z.string(), z.record(z.string(), z.unknown())),
  bundleContract: z.string(),
  anchor: z.enum(["person", "team", "organization"]),
  kind: z.string(),
  suites: z.record(z.string(), z.unknown()),
});

const manifestResult = parseYamlDocument(
  readFileSync(manifestPath, "utf8"),
  manifestSchema,
);
if (!manifestResult.ok) {
  throw new Error(`invalid brain.eval.yaml: ${manifestResult.error}`);
}
const rawManifest = manifestResult.data;
const suiteNames = [
  "headless",
  "personal",
  "professional",
  "paperstage",
  "paperstage-reports",
  "providers",
  "capabilities",
  "calendar",
  "network",
  "team",
  "docs",
] as const;
type SuiteName = (typeof suiteNames)[number];

const catalogIds = [
  ...canonicalBrain.capabilities.map(([id]) => id),
  ...canonicalBrain.interfaces.map(([id]) => id),
];
const paperstageMembers =
  "a2a admin agents analytics ask-content atproto auth-service blog chat comment conflict content-pipeline conversation-memory dashboard decks directory-sync document email faq form image link mcp newsletter note notifications onboarding pamphlet paperstage paperstage-intake playbooks portfolio profile prompt public-spend references refined-note series site-builder site-content site-info social-media stock-photo studio style-guide topics translation unified-inbox video web-chat webdav";
const expectedMembers: Record<SuiteName, string> = {
  paperstage: paperstageMembers,
  "paperstage-reports": paperstageMembers,
  headless:
    "a2a agents conflict directory-sync link mcp note profile prompt refined-note style-guide topics unified-inbox",
  personal:
    "a2a admin agents ask-content auth-service chat comment conflict conversation-memory dashboard directory-sync document email faq image link mcp note notifications profile prompt public-spend refined-note studio style-guide topics unified-inbox web-chat webdav",
  professional:
    "a2a admin agents analytics ask-content atproto auth-service blog chat comment conflict content-pipeline conversation-memory dashboard decks directory-sync document email faq form image link mcp newsletter note notifications onboarding pamphlet playbooks portfolio profile prompt public-spend references refined-note series site-builder site-content site-info social-media stock-photo studio style-guide topics translation unified-inbox video web-chat webdav",
  providers:
    "a2a admin agents analytics ask-content atproto auth-service blog chat comment conflict content-pipeline conversation-memory dashboard decks directory-sync document email faq form image link mcp newsletter note notifications onboarding pamphlet playbooks portfolio profile prompt public-spend references refined-note series site-builder site-content site-info social-media stock-photo studio style-guide topics translation unified-inbox video web-chat webdav",
  capabilities:
    "a2a action-board admin agents analytics ask-content atproto auth-service blog chat comment conflict content-pipeline conversation-memory dashboard decks directory-sync document email faq form image link linkedin-import linkedin-publishing mcp newsletter note notifications onboarding opportunity pamphlet playbooks portfolio profile prompt public-spend references refined-note series site-builder site-content site-info social-media stock-photo studio style-guide topics translation unified-inbox video web-chat webdav",
  calendar:
    "a2a admin agents ask-content auth-service calendar chat comment conflict conversation-memory dashboard directory-sync document email faq image link mcp note notifications profile prompt public-spend refined-note studio style-guide topics unified-inbox web-chat webdav",
  network:
    "a2a admin agents analytics ask-content atproto atproto-registry auth-service blog chat comment conflict content-pipeline conversation-memory dashboard decks directory-sync document email faq form image link mcp newsletter note notifications onboarding pamphlet playbooks portfolio profile prompt public-spend references refined-note series site-builder site-content site-info social-media stock-photo studio style-guide topics translation unified-inbox video web-chat webdav",
  docs: "a2a admin agents analytics ask-content auth-service blog chat comment conflict conversation-memory dashboard decks directory-sync docs email faq form guides link mcp note notifications pamphlet profile prompt public-spend refined-note site-builder site-content site-info studio style-guide topics translation unified-inbox web-chat webdav",
  team: "a2a action-board admin agents analytics ask-content auth-service chat comment conflict conversation-memory dashboard directory-sync docs document email faq form image link mcp note notifications onboarding playbooks profile prompt public-spend refined-note site-builder site-content site-info studio style-guide topics translation unified-inbox web-chat webdav",
};
const expectedCaseCounts: Record<SuiteName, number> = {
  headless: 31,
  personal: 52,
  professional: 111,
  paperstage: 3,
  "paperstage-reports": 3,
  providers: 2,
  capabilities: 30,
  calendar: 3,
  network: 25,
  team: 57,
  docs: 8,
};
const tempDirectories: string[] = [];

function suiteSelection(name: SuiteName): EvalSelection {
  return resolveEvalSelection(rawManifest, { suite: name });
}

function seedContentPath(selection: EvalSelection): string {
  const value = selection.plugins?.["directory-sync"]?.["seedContentPath"];
  if (typeof value !== "string") {
    throw new Error(
      "Canonical eval suite has no directory-sync seedContentPath",
    );
  }
  return resolvePath(packageDirectory, value);
}

function createTempDirectory(name: string): string {
  const directory = mkdtempSync(
    join(tmpdir(), `brain-canonical-eval-${name}-`),
  );
  tempDirectories.push(directory);
  return directory;
}

function seededEntityTypes(seedDirectory: string): string[] {
  const entries = readdirSync(seedDirectory, { withFileTypes: true });
  const types = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name);
  if (entries.some((entry) => entry.isFile() && entry.name.endsWith(".md"))) {
    types.push("note");
  }
  return [...new Set(types)].sort();
}

/** A suite's brain as eval mode resolves it, before it boots. */
function resolveSuite(
  selection: EvalSelection,
  seedDirectory: string,
  includeMcp = false,
): ReturnType<typeof resolveEvalConfig> {
  const basePlugins = rawManifest.plugins;
  const plugins = {
    ...basePlugins,
    ...(selection.plugins ?? {}),
    "directory-sync": {
      ...(basePlugins["directory-sync"] ?? {}),
      ...(selection.plugins?.["directory-sync"] ?? {}),
      seedContent: true,
      seedContentPath: seedDirectory,
      strictSeedEntityTypes: true,
      initialSync: true,
      autoSync: false,
      deleteOnFileRemoval: false,
    },
  };
  const environment = {
    OPENAI_API_KEY: "placeholder-canonical-eval-test",
    BRAIN_ENCRYPTION_KEY: crypto.randomUUID(),
  };
  const overrides = {
    bundleContract: rawManifest.bundleContract,
    anchor: selection.anchor ?? rawManifest.anchor,
    kind: selection.kind ?? rawManifest.kind,
    bundles: selection.bundles,
    ...(selection.add ? { add: selection.add } : {}),
    ...(selection.remove ? { remove: selection.remove } : {}),
    ...(selection.site ? { site: selection.site } : {}),
    ...(selection.domain ? { domain: selection.domain } : {}),
    plugins,
  };
  const resolved = resolveEvalConfig(
    canonicalBrain,
    environment,
    { ...overrides, mode: "eval" },
    includeMcp,
  );
  if (includeMcp) {
    expect(resolved.http.enabled).toBe(false);
    expect(
      resolved.plugins?.find(({ id }) => id === "mcp")?.getWebRoutes?.(),
    ).toEqual([]);
  }
  return resolved;
}

function createSuiteApp(
  name: SuiteName,
  selection: EvalSelection,
  seedDirectory: string,
  includeMcp = false,
): { app: App; evalHandlers: EvalHandlerRegistry } {
  const directory = createTempDirectory(name);
  const evalHandlers = EvalHandlerRegistry.createFresh();
  const resolved = resolveSuite(selection, seedDirectory, includeMcp);

  return {
    app: App.create({
      ...resolved,
      database: undefined,
      shellConfig: {
        ...resolved.shellConfig,
        database: { url: `file:${join(directory, "brain.db")}` },
        jobQueueDatabase: { url: `file:${join(directory, "jobs.db")}` },
        conversationDatabase: {
          url: `file:${join(directory, "conversation.db")}`,
        },
        embeddingDatabase: { url: `file:${join(directory, "embeddings.db")}` },
        runtimeStateDatabase: {
          url: `file:${join(directory, "runtime-state.db")}`,
        },
        dataDir: join(directory, "brain-data"),
        evalHandlerRegistry: evalHandlers,
      },
    }),
    evalHandlers,
  };
}

function allCriteria(testCase: TestCase): SuccessCriteria[] {
  if (testCase.type === "plugin") return [];
  return [
    testCase.successCriteria,
    ...testCase.turns.flatMap((turn) =>
      turn.successCriteria ? [turn.successCriteria] : [],
    ),
    ...Object.values(testCase.permissions ?? {}).filter(
      (criteria): criteria is SuccessCriteria => criteria !== undefined,
    ),
  ];
}

// A suite's site package resolves by name, as the eval runner registers it.
beforeAll(async () => {
  await Promise.all(
    suiteNames
      .flatMap((name) => suiteSelection(name).site ?? [])
      .map((site) => registerOverridePackages({ site })),
  );
});

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("canonical eval recipe ladder", () => {
  test("stages the explicit suite names, selections, and inheritance chain", () => {
    expect(Object.keys(rawManifest.suites)).toEqual([...suiteNames]);
    expect(suiteSelection("headless")).toMatchObject({
      bundles: ["core"],
      tags: ["recipe-headless"],
    });
    expect(suiteSelection("personal")).toMatchObject({
      bundles: ["core", "media", "web", "chat"],
      tags: ["recipe-personal"],
    });
    expect(suiteSelection("professional")).toMatchObject({
      bundles: [
        "core",
        "media",
        "automation",
        "web",
        "chat",
        "site",
        "publishing",
        "federation",
      ],
      tags: ["recipe-professional"],
    });
    expect(suiteSelection("providers")).toMatchObject({
      bundles: suiteSelection("professional").bundles,
      tags: ["recipe-providers"],
      plugins: {
        newsletter: { provider: { type: "buttondown" } },
        "stock-photo": { apiKey: expect.any(String) },
      },
    });
    expect(suiteSelection("network")).toMatchObject({
      bundles: suiteSelection("professional").bundles,
      tags: ["recipe-network"],
    });
    expect(suiteSelection("team")).toMatchObject({
      anchor: "team",
      kind: "team",
      bundles: ["core", "media", "automation", "web", "chat", "site", "team"],
      add: ["docs", "action-board"],
      tags: ["recipe-team"],
    });
    expect(suiteSelection("docs")).toMatchObject({
      bundles: ["core", "web", "chat", "site", "publishing"],
      add: ["docs", "guides"],
      site: { package: "@rizom/site-docs" },
      domain: "docs.rizom.ai",
      tags: ["recipe-docs"],
    });
  });

  test("gives every suite that builds a site the layout its routes fall back to", () => {
    // A generated route names no layout unless the site gives one, so it
    // takes "default": a suite with a site builder needs a site that has it.
    for (const name of suiteNames) {
      const selection = suiteSelection(name);
      const builder = resolveSuite(
        selection,
        seedContentPath(selection),
      ).plugins?.find(({ id }) => id === "site-builder");
      if (!builder) continue;
      const config = "config" in builder ? builder.config : undefined;
      const layouts = isRecord(config) ? config["layouts"] : undefined;
      expect(
        isRecord(layouts) && typeof layouts["default"] === "function",
        `${name} builds a site with no "default" layout`,
      ).toBe(true);
    }
  });

  test("keeps Git disabled for in-process eval boot", () => {
    expect(rawManifest.plugins["directory-sync"]?.["git"]).toBeUndefined();
  });

  test("resolves every suite to its exact canonical member set", () => {
    for (const name of suiteNames) {
      const selection = suiteSelection(name);
      const resolution = resolveBundleSelection({
        catalogIds,
        definitions: canonicalBundles,
        selected: selection.bundles ?? [],
        ...(selection.add ? { add: selection.add } : {}),
        ...(selection.remove ? { remove: selection.remove } : {}),
      });
      expect([...resolution.activeMembers].sort().join(" ")).toBe(
        expectedMembers[name],
      );
    }
  });

  test("boots every categorized suite with compatible cases and imported fixtures", async () => {
    // The shell's own cases load into every brain eval run, so they are
    // categorized like the brain's.
    const testCases = (
      await Promise.all(
        [testCasesDirectory, shellTestCasesDirectory].map((directory) =>
          YAMLLoader.createFresh({
            directory,
            recursive: true,
          }).loadTestCases(),
        ),
      )
    ).flat();
    expect(testCases.length).toBe(327);
    for (const testCase of testCases) {
      expect(
        testCase.tags?.filter(
          (tag) => tag.startsWith("recipe-") || tag.startsWith("requires-"),
        ),
      ).toHaveLength(1);
      expect(
        testCase.tags?.some((tag) => tag.startsWith("posture-")) ?? false,
      ).toBe(false);
    }

    for (const name of suiteNames) {
      const selection = suiteSelection(name);
      const seedDirectory = seedContentPath(selection);
      const { app, evalHandlers } = createSuiteApp(
        name,
        selection,
        seedDirectory,
      );
      try {
        await initializeImported(app);
        const shell = app.getShell();
        const entityService = shell.getEntityService();
        for (const entityType of seededEntityTypes(seedDirectory)) {
          expect(entityService.hasEntityType(entityType)).toBe(true);
          const imported = await entityService.listEntities({
            entityType,
            options: {
              filter: {
                visibilityScope: internalFullScope(
                  "canonical eval fixture import verification",
                ),
              },
            },
          });
          expect(imported.length).toBeGreaterThan(0);
        }

        const selectedTags = new Set(selection.tags ?? []);
        const selectedCases = testCases.filter((testCase) =>
          testCase.tags?.some((tag) => selectedTags.has(tag)),
        );
        expect(selectedCases.length).toBe(expectedCaseCounts[name]);
        const availableTools = new Set(
          shell
            .getMCPService()
            .listAgentToolsForPermissionLevel("admin")
            .map((entry) => entry.tool.name),
        );

        for (const testCase of selectedCases) {
          expect(
            testCase.tags?.some((tag) => tag.startsWith("requires-")) ?? false,
          ).toBe(false);
          if (testCase.type === "plugin") {
            expect(evalHandlers.has(testCase.plugin, testCase.handler)).toBe(
              true,
            );
            continue;
          }

          if (
            testCase.tags?.includes("long-note-update") ||
            testCase.id === "mcp-long-note-update"
          ) {
            const entity = await entityService.getEntity({
              entityType: "note",
              id: testCase.id,
            });
            expect(entity?.content).toBe(
              readFileSync(join(seedDirectory, `${testCase.id}.md`), "utf8"),
            );
          }

          for (const criteria of allCriteria(testCase)) {
            for (const expectedTool of criteria.expectedTools ?? []) {
              if (!expectedTool.shouldBeCalled) continue;
              expect(availableTools.has(expectedTool.toolName)).toBe(true);
              const entityType = expectedTool.argsContain?.["entityType"];
              if (typeof entityType === "string") {
                expect(entityService.hasEntityType(entityType)).toBe(true);
              }
            }
            for (const expectedAnyTool of criteria.expectedAnyTool ?? []) {
              if (!expectedAnyTool.shouldBeCalled) continue;
              expect(
                expectedAnyTool.toolNames.some((toolName) =>
                  availableTools.has(toolName),
                ),
              ).toBe(true);
            }
          }
        }
      } finally {
        await app.stop();
      }
    }
  }, 120_000);

  test("an immediate stop exports the seeded guides to Markdown", async () => {
    const selection = suiteSelection("capabilities");
    const { app } = createSuiteApp(
      "capabilities",
      selection,
      seedContentPath(selection),
    );
    let directory: string;
    try {
      await initializeImported(app);
      directory = join(app.getShell().getDataDir(), "playbook");
    } finally {
      await app.stop();
    }
    for (const id of [
      "onboarding",
      "inbox-review",
      "opportunity-review",
      "board-review",
    ]) {
      const plugin = id === "onboarding" ? "onboarding" : "playbooks";
      const source = join(
        packageDirectory,
        "../../plugins",
        plugin,
        "content/playbook",
        `${id}.md`,
      );
      const file = readFileSync(join(directory, `${id}.md`), "utf8");
      expect(parseMarkdown(file)).toEqual(
        parseMarkdown(readFileSync(source, "utf8")),
      );
    }
  }, 60_000);

  test.each(["paperstage", "paperstage-reports"] as const)(
    "%s gives the owner one route to the same counts, without changing direct MCP",
    async (suite) => {
      const selection = suiteSelection(suite);
      const { app } = createSuiteApp(
        suite,
        selection,
        seedContentPath(selection),
      );
      try {
        await app.initialize();
        const shell = app.getShell();
        await seedPaperstageCounts(shell.getRuntimeState());
        const mcp = shell.getMCPService();
        const agent = mcp.listAgentToolsForPermissionLevel("admin");
        const debug = mcp.listProtocolToolsForPermissionLevel("admin", "debug");
        const reports = suite === "paperstage-reports";
        const context = {
          interfaceType: "agent",
          actor: { kind: "user", userId: "owner" },
          userPermissionLevel: "admin",
        } as const;
        const analytics = agent.find(
          ({ tool }) => tool.name === "system_analytics",
        )?.tool;
        if (!analytics) throw new Error("Missing analytics");
        expect(Boolean(analytics.modelInput)).toBe(reports);
        expect(
          debug.find(({ tool }) => tool.name === "system_analytics")?.tool
            .modelInput,
        ).toBeUndefined();
        for (const type of ["paperstage-use", "paperstage-waitlist"]) {
          const name = `${type}_counts`;
          const direct = debug.find(({ tool }) => tool.name === name)?.tool;
          const standalone = agent.find(({ tool }) => tool.name === name)?.tool;
          if (!direct) throw new Error(`Missing ${name} over MCP`);
          expect(Boolean(standalone)).toBe(!reports);
          expect(analytics.description.includes(type)).toBe(reports);
          const params = type === "paperstage-use" ? { period: "week" } : {};
          const result = standalone
            ? await standalone.handler(params, context)
            : await analytics.handler({ type, params }, context);
          expect(result).toEqual(await direct.handler(params, context));
          expect(JSON.stringify(result)).not.toContain("@example.com");
          expect(result).toMatchObject({
            success: true,
            data:
              type === "paperstage-use"
                ? {
                    period: "week",
                    measures: expect.arrayContaining([
                      expect.objectContaining({
                        id: "made",
                        week: 2,
                        total: 3,
                      }),
                    ]),
                  }
                : { waiting: 3, onNewsletter: 2, pending: 1 },
          });
          for (const level of ["public", "trusted"] as const) {
            const listed = mcp.listAgentToolsForPermissionLevel(level);
            expect(listed.some(({ tool }) => tool.name === name)).toBe(false);
            const offered = listed.find(
              ({ tool }) => tool.name === "system_analytics",
            )?.tool;
            if (!offered) throw new Error("Missing public reports");
            expect(offered.description).not.toContain(type);
            expect(offered.modelInput).toBeUndefined();
            expect(
              JSON.stringify(z.toJSONSchema(z.object(offered.inputSchema))),
            ).not.toContain(type);
            expect(
              await analytics.handler(
                { type, params },
                { ...context, userPermissionLevel: level },
              ),
            ).toMatchObject({ success: false });
          }
        }
        if (reports) {
          const request = {
            type: "paperstage-use",
            params: { period: "week" },
          };
          const adapter = analytics.modelInput;
          if (!adapter) throw new Error("Missing report model input");
          const input = z.strictObject(adapter.inputSchema());
          const strict = toStrictModelSchema(
            z.toJSONSchema(input, {
              target: "draft-7",
              io: "input",
              reused: "ref",
            }),
          );
          expect(strict).toMatchObject({
            properties: { report: { anyOf: expect.any(Array) } },
          });
          expect(adapter.toToolInput(input.parse({ report: request }))).toEqual(
            request,
          );
          expect(
            input.safeParse({ report: { type: "paperstage-waitlist" } })
              .success,
          ).toBe(true);
          for (const report of [
            { ...request, type: "paperstage-waitlist" },
            { ...request, params: { period: "invalid" } },
            { ...request, params: { days: 7 } },
          ]) {
            expect(input.safeParse({ report }).success).toBe(false);
          }
          expect(
            await analytics.handler(
              { ...request, params: { period: "invalid" } },
              context,
            ),
          ).toMatchObject({ success: false, code: "invalid_input" });
          expect(
            await analytics.handler(request, {
              ...context,
              signal: AbortSignal.abort(),
            }),
          ).toMatchObject({ success: false, code: "cancelled" });
        }
      } finally {
        await app.stop();
      }
    },
    30_000,
  );

  test("shares connections, lifecycle moves and spending only on the authorized agent surface", async () => {
    const selection = suiteSelection("capabilities");
    const { app } = createSuiteApp(
      "capabilities",
      selection,
      seedContentPath(selection),
    );
    try {
      await initializeImported(app);
      const shell = app.getShell();
      const mcp = shell.getMCPService();
      const agent = mcp.listAgentToolsForPermissionLevel("admin");
      const direct = mcp.listProtocolToolsForPermissionLevel("admin", "debug");
      const trusted = mcp.listAgentToolsForPermissionLevel("trusted");
      const owner = {
        interfaceType: "agent",
        actor: { kind: "user", userId: "owner" },
        userPermissionLevel: "admin",
        isAnchor: true,
      } as const;
      const find = (
        catalogue: typeof agent,
        name: string,
      ): (typeof agent)[number]["tool"] => {
        const matches = catalogue.filter(({ tool }) => tool.name === name);
        const [match] = matches;
        if (!match || matches.length !== 1)
          throw new Error(`Expected exactly one ${name}`);
        return match.tool;
      };
      for (const name of [
        "linkedin-import_status",
        "linkedin-publishing_status",
        "linkedin-publishing_act",
        "public-spend_status",
      ]) {
        find(direct, name);
        expect(agent.some(({ tool }) => tool.name === name)).toBe(false);
      }
      for (const name of [
        "system_connections",
        "system_disconnect",
        "system_transition",
      ]) {
        find(agent, name);
        expect(direct.some(({ tool }) => tool.name === name)).toBe(false);
        expect(
          mcp
            .listAgentToolsForPermissionLevel("public")
            .some(({ tool }) => tool.name === name),
        ).toBe(false);
      }
      for (const name of [
        "system_connections",
        "system_disconnect",
        "system_capacity",
      ])
        expect(trusted.some(({ tool }) => tool.name === name)).toBe(false);
      const connections = find(agent, "system_connections");
      const disconnect = find(agent, "system_disconnect");
      for (const connection of ["linkedin-import", "linkedin-publishing"]) {
        const status = await connections.handler({ connection }, owner);
        expect(status).toEqual(
          await find(direct, `${connection}_status`).handler({}, owner),
        );
        expect(status).toMatchObject({
          success: true,
          // The publishing app is entered in Studio, so the recipe has none.
          data: {
            status:
              connection === "linkedin-publishing" ? "no-app" : "disconnected",
          },
        });
        expect(
          await connections.handler(
            { connection },
            { ...owner, isAnchor: false },
          ),
        ).toMatchObject({ code: "permission_denied" });
        const proposal = await disconnect.handler(
          { connection, confirmed: true },
          owner,
        );
        expect(proposal).toMatchObject({
          needsConfirmation: true,
          args: { connection },
        });
        if (!("needsConfirmation" in proposal) || !isRecord(proposal.args))
          throw new Error("No proposal");
        const other =
          connection === "linkedin-import"
            ? "linkedin-publishing"
            : "linkedin-import";
        expect(
          await disconnect.handler(
            { ...proposal.args, connection: other },
            owner,
          ),
        ).toMatchObject({ code: "conflict" });
      }
      const moves = find(agent, "system_transition");
      const adapter = moves.modelInput;
      if (!adapter) throw new Error("Missing paired transition schema");
      const model = z.strictObject(adapter.inputSchema());
      expect(
        toStrictModelSchema(
          z.toJSONSchema(model, {
            target: "draft-7",
            io: "input",
            reused: "ref",
          }),
        ),
      ).toMatchObject({ properties: { batch: { anyOf: expect.any(Array) } } });
      expect(
        shell
          .getAgentCapabilityRegistry()
          .describe("admin")
          .filter(({ tool }) => tool === "system_transition"),
      ).toHaveLength(16);
      const lower = find(trusted, "system_transition");
      expect(lower.description).not.toContain("pursue");
      expect(
        JSON.stringify(z.toJSONSchema(z.object(lower.inputSchema))),
      ).not.toContain("pursue");
      const request = {
        action: "pursue",
        items: [
          { entityType: "opportunity", entityId: "civic-grant", from: "watch" },
        ],
      };
      expect(
        await moves.handler(request, {
          ...owner,
          userPermissionLevel: "trusted",
        }),
      ).toMatchObject({ code: "permission_denied" });
      for (const [plugin, action, kept] of [
        ["action-board", "block", "note"],
        ["opportunity-agenda", "pursue", "done"],
        ["content-pipeline", "publish", "schedule"],
        ["linkedin-import", "disconnect", "import-profile"],
      ] as const) {
        const dedicated = find(agent, `${plugin}_act`);
        expect(dedicated.description).toContain(`- ${kept}:`);
        expect(dedicated.description).not.toContain(`- ${action}:`);
        expect(find(direct, `${plugin}_act`).description).toContain(
          `- ${action}:`,
        );
        expect(
          await dedicated.handler({ ...request, action }, owner),
        ).toMatchObject({ code: "invalid_input" });
      }
      expect(model.safeParse({ batch: request }).success).toBe(true);
      expect(await moves.handler(request, owner)).toMatchObject({
        success: true,
        data: { done: 1 },
      });
      expect(await moves.handler(request, owner)).toMatchObject({
        success: false,
      });

      const ledger = new SpendLedger(shell.getRuntimeState());
      await ledger.setBudget({ monthlyUsd: 10, dailyUsd: 1 });
      const lease = await ledger.reserve(
        { id: "guest-chat", label: "Public Ask" },
        1_000_000,
      );
      if (lease.kind !== "reserved") throw new Error("No lease");
      await ledger.settle(lease.leaseId, 1_000_000);
      const capacity = find(agent, "system_capacity");
      const spending = await find(direct, "public-spend_status").handler(
        {},
        owner,
      );
      if (!("success" in spending) || !spending.success)
        throw new Error("No spend status");
      expect(spending.data).toMatchObject({
        refusing: "day-used",
        day: { features: [{ id: "guest-chat", chargedMicroUsd: 1_000_000 }] },
      });
      expect(await capacity.handler({}, owner)).toMatchObject({
        success: true,
        data: { details: { spending: spending.data } },
      });
      expect(
        await capacity.handler({}, { ...owner, signal: AbortSignal.abort() }),
      ).toMatchObject({ code: "cancelled" });
      expect(
        await capacity.handler(
          {},
          { ...owner, userPermissionLevel: "trusted" },
        ),
      ).toMatchObject({ code: "permission_denied" });
      const cli = find(direct, "system_capacity");
      expect(cli.cli?.name).toBe("capacity");
      expect(await cli.handler({}, owner)).not.toHaveProperty("data.details");
    } finally {
      await app.stop();
    }
  }, 30_000);

  test("the onboarding playbook starts with a real note and advances only on approval", async () => {
    const selection = suiteSelection("professional");
    const { app } = createSuiteApp(
      "professional",
      selection,
      seedContentPath(selection),
    );
    try {
      await initializeImported(app);
      const service = app.getShell().getEntityService();
      const playbookRequest = {
        entityType: "playbook",
        id: "onboarding",
        visibilityScope: internalFullScope("onboarding guide check"),
      };
      // Onboarding seeds its playbook once startup content settles, after the
      // import job has finished.
      await waitUntil(
        async () => (await service.getEntity(playbookRequest)) !== null,
        "the onboarding playbook to be seeded",
        { timeoutMs: 60_000, intervalMs: 50 },
      );
      const shell = app.getShell();
      const user = await authServiceOf(shell.getAuthRegistry()).createUser({
        displayName: "Onboarding tester",
        role: "admin",
      });
      const context = {
        interfaceType: "agent",
        actor: { kind: "user", userId: user.userId },
        userPermissionLevel: "admin",
        isAnchor: true,
        conversationId: "onboarding-test",
      } as const;
      const tools = shell
        .getMCPService()
        .listAgentToolsForPermissionLevel("admin");
      const manage = tools.find(
        ({ tool }) => tool.name === "playbook_manage",
      )?.tool;
      const create = tools.find(
        ({ tool }) => tool.name === "system_create",
      )?.tool;
      if (!manage || !create) throw new Error("Missing onboarding tools");
      expect(
        await manage.handler(
          { action: "start", playbookId: "onboarding" },
          context,
        ),
      ).toMatchObject({
        success: true,
        data: { activeRun: { currentState: "capture-an-idea" } },
      });
      const proposal = await create.handler(
        {
          entityType: "note",
          title: "First idea",
          visibility: "restricted",
          source: {
            kind: "text",
            content: "Small teams can shorten feedback cycles.",
          },
        },
        context,
      );
      const approval = z
        .object({
          needsConfirmation: z.literal(true),
          args: z.record(z.string(), z.unknown()),
        })
        .parse(proposal);
      expect(await manage.handler({ action: "status" }, context)).toMatchObject(
        {
          data: {
            activeRun: { currentState: "capture-an-idea", completedStates: [] },
          },
        },
      );
      expect(await create.handler(approval.args, context)).toMatchObject({
        success: true,
      });
      expect(await manage.handler({ action: "status" }, context)).toMatchObject(
        {
          data: {
            activeRun: {
              currentState: "make-it-useful",
              status: "active",
              completedStates: ["capture-an-idea"],
            },
          },
        },
      );
    } finally {
      await app.stop();
    }
  }, 120_000);

  test.each(["content", "edits"])(
    "persists a note title/body %s update exactly after approval",
    async (mode) => {
      const selection = suiteSelection("personal");
      const { app } = createSuiteApp(
        "personal",
        selection,
        seedContentPath(selection),
      );
      try {
        await initializeImported(app);
        const shell = app.getShell();
        const service = shell.getEntityService();
        const id = "long-note-update-title-and-body";
        const original = await service.getEntity({ entityType: "note", id });
        if (!original) throw new Error("Missing seeded note");
        const expected = original.content
          .replace("# Working Plan", "# Approved Plan")
          .replace("monthly.", "weekly.");
        const tool = shell
          .getMCPService()
          .listAgentToolsForPermissionLevel("admin")
          .find((entry) => entry.tool.name === "system_update")?.tool;
        if (!tool) throw new Error("Missing update tool");
        const context = {
          interfaceType: "mcp",
          userPermissionLevel: "admin",
          actor: { kind: "user", userId: "patch-regression" },
        } as const;
        const proposal = await tool.handler(
          {
            entityType: "note",
            id,
            operation:
              mode === "content"
                ? { content: expected }
                : {
                    edits: [
                      { oldText: "# Working Plan", newText: "# Approved Plan" },
                      {
                        oldText: "Review cadence: monthly.",
                        newText: "Review cadence: weekly.",
                      },
                    ],
                  },
          },
          context,
        );
        const approval = z
          .object({
            needsConfirmation: z.literal(true),
            args: z.record(z.string(), z.unknown()),
          })
          .parse(proposal);
        expect(
          (await service.getEntity({ entityType: "note", id }))?.content,
        ).toBe(original.content);
        expect(await tool.handler(approval.args, context)).toMatchObject({
          success: true,
        });
        const saved = await service.getEntity({ entityType: "note", id });
        expect(saved?.content).toBe(expected);
        expect(saved?.metadata["title"]).toBe("Approved Plan");
      } finally {
        await app.stop();
      }
    },
    120_000,
  );

  test("persists a 17 KB user-message source through the real note and conversation services", async () => {
    const selection = suiteSelection("personal");
    const { app } = createSuiteApp(
      "personal",
      selection,
      seedContentPath(selection),
    );
    const testCase = await YAMLLoader.createFresh({
      directory: testCasesDirectory,
    }).loadTestCase(
      join(testCasesDirectory, "personal/multi-turn/mcp-verbatim-create.yaml"),
    );
    if (testCase.type !== "multi_turn")
      throw new Error("Expected multi-turn eval");
    const request = testCase.turns[0]?.userMessage;
    if (!request) throw new Error("Missing source request");
    const startAfter = "BEGIN EXACT CONTENT";
    const endBefore = "END EXACT CONTENT";
    const content = request.slice(
      request.indexOf(`${startAfter}\n`) + startAfter.length + 1,
      request.lastIndexOf(endBefore),
    );
    expect(Buffer.byteLength(content)).toBe(17_000);
    try {
      await initializeImported(app);
      const shell = app.getShell();
      const conversations = shell.getConversationService();
      const conversationId = await conversations.startConversation({
        sessionId: "verbatim-create-regression",
        channelId: "verbatim-create-regression",
        interfaceType: "mcp",
        metadata: {
          channelName: "Verbatim create regression",
          interfaceType: "mcp",
          channelId: "verbatim-create-regression",
        },
      });
      await conversations.addMessage({
        conversationId,
        role: "user",
        content: request,
        metadata: { userPermissionLevel: "admin" },
      });
      const tool = shell
        .getMCPService()
        .listAgentToolsForPermissionLevel("admin")
        .find((entry) => entry.tool.name === "system_create")?.tool;
      if (!tool) throw new Error("Missing create tool");
      const context = {
        interfaceType: "mcp",
        userPermissionLevel: "admin",
        actor: { kind: "user", userId: "verbatim-create-regression" },
        conversationId,
      } as const;
      const proposal = await tool.handler(
        {
          entityType: "note",
          title: "MCP verbatim create",
          visibility: "restricted",
          source: {
            kind: "user-message",
            boundaryMode: "lines",
            startAfter,
            endBefore,
          },
        },
        context,
      );
      const approval = z
        .object({
          needsConfirmation: z.literal(true),
          args: z.record(z.string(), z.unknown()),
        })
        .parse(proposal);
      expect(approval.args).toMatchObject({
        source: { contentHash: computeContentHash(content) },
      });
      const entityRef = {
        entityType: "note",
        id: "mcp-verbatim-create",
        visibilityScope: internalFullScope(
          "verbatim creation persistence verification",
        ),
      };
      expect(await shell.getEntityService().getEntity(entityRef)).toBeNull();
      await conversations.addMessage({
        conversationId,
        role: "user",
        content: "Yes, save it.",
        metadata: { userPermissionLevel: "admin" },
      });
      expect(await tool.handler(approval.args, context)).toMatchObject({
        success: true,
      });
      // The stored document: a declared note reads back its body alone.
      const saved = await shell
        .getEntityService()
        .getEntity({ ...entityRef, source: true });
      expect(saved?.content).toBe(
        `---\nvisibility: restricted\n---\n${content}`,
      );
      expect(saved?.metadata["title"]).toBe("MCP verbatim create");
      expect(saved?.visibility).toBe("restricted");
    } finally {
      await app.stop();
    }
  }, 120_000);

  // Agents select the block either by its marker lines or by the literal
  // markers with their line breaks. The literal pair leaves out the block's
  // final line break, which the stored Markdown restores, so both store the
  // same document.
  test.each([
    [
      "line",
      {
        boundaryMode: "lines",
        startAfter: "BEGIN EXACT CONTENT",
        endBefore: "END EXACT CONTENT",
      },
    ],
    [
      "literal",
      { startAfter: "BEGIN EXACT CONTENT\n", endBefore: "\nEND EXACT CONTENT" },
    ],
  ] as const)(
    "replaces a note body from a user-message source under its stored frontmatter with %s boundaries",
    async (mode, boundaries) => {
      const selection = suiteSelection("personal");
      const { app } = createSuiteApp(
        "personal",
        selection,
        seedContentPath(selection),
      );
      const testCase = await YAMLLoader.createFresh({
        directory: testCasesDirectory,
      }).loadTestCase(
        join(
          testCasesDirectory,
          "personal/multi-turn/mcp-verbatim-update.yaml",
        ),
      );
      if (testCase.type !== "multi_turn")
        throw new Error("Expected multi-turn eval");
      const request = testCase.turns[0]?.userMessage;
      if (!request) throw new Error("Missing source request");
      const startAfter = "BEGIN EXACT CONTENT";
      const endBefore = "END EXACT CONTENT";
      const content = request.slice(
        request.indexOf(`${startAfter}\n`) + startAfter.length + 1,
        request.lastIndexOf(endBefore),
      );
      // Seeding stores canonical Markdown, without the fixture's blank line
      // after frontmatter.
      const original = readFileSync(
        join(
          packageDirectory,
          "eval-content/recipes/personal/mcp-verbatim-update.md",
        ),
        "utf8",
      ).replace("---\n\n", "---\n");
      try {
        await initializeImported(app);
        const shell = app.getShell();
        const conversations = shell.getConversationService();
        const conversationId = await conversations.startConversation({
          sessionId: "verbatim-update-regression",
          channelId: "verbatim-update-regression",
          interfaceType: "mcp",
          metadata: {
            channelName: "Verbatim update regression",
            interfaceType: "mcp",
            channelId: "verbatim-update-regression",
          },
        });
        await conversations.addMessage({
          conversationId,
          role: "user",
          content: request,
          metadata: { userPermissionLevel: "admin" },
        });
        const tool = shell
          .getMCPService()
          .listAgentToolsForPermissionLevel("admin")
          .find((entry) => entry.tool.name === "system_update")?.tool;
        if (!tool) throw new Error("Missing update tool");
        const context = {
          interfaceType: "mcp",
          userPermissionLevel: "admin",
          actor: { kind: "user", userId: "verbatim-update-regression" },
          conversationId,
        } as const;
        const entityRef = {
          entityType: "note",
          id: "mcp-verbatim-update",
          visibilityScope: internalFullScope(
            "verbatim update persistence verification",
          ),
        };
        expect(
          (
            await shell
              .getEntityService()
              .getEntity({ ...entityRef, source: true })
          )?.content,
        ).toBe(original);
        const proposal = await tool.handler(
          {
            entityType: "note",
            id: "mcp-verbatim-update",
            operation: {
              source: {
                kind: "user-message",
                ...boundaries,
              },
            },
          },
          context,
        );
        const approval = z
          .object({
            needsConfirmation: z.literal(true),
            args: z.record(z.string(), z.unknown()),
          })
          .parse(proposal);
        expect(approval.args).toMatchObject({
          operation: {
            source: {
              contentHash: computeContentHash(
                mode === "line" ? content : content.replace(/\n$/, ""),
              ),
            },
          },
        });
        expect(approval.args).not.toHaveProperty(["operation", "content"]);
        await conversations.addMessage({
          conversationId,
          role: "user",
          content: "Yes, apply it.",
          metadata: { userPermissionLevel: "admin" },
        });
        expect(await tool.handler(approval.args, context)).toMatchObject({
          success: true,
        });
        // The stored document: a declared note reads back its body alone.
        const saved = await shell
          .getEntityService()
          .getEntity({ ...entityRef, source: true });
        expect(saved?.content).toBe(
          `---\nvisibility: restricted\n---\n${content}`,
        );
        expect(saved?.visibility).toBe("restricted");
      } finally {
        await app.stop();
      }
    },
    120_000,
  );

  test.each(["headless", "personal"] as const)(
    "exposes chat-only basic MCP at every canonical permission level in %s",
    async (name) => {
      const selection = suiteSelection(name);
      const { app } = createSuiteApp(
        name,
        selection,
        seedContentPath(selection),
        true,
      );

      try {
        await initializeImported(app);
        const mcpService = app.getShell().getMCPService();

        for (const level of ["public", "trusted", "admin"] as const) {
          expect(
            mcpService
              .listProtocolToolsForPermissionLevel(level, "basic")
              .map(({ tool }) => tool.name)
              .sort(),
          ).toEqual(["chat", "confirm"]);
        }

        const adminDebugTools = mcpService
          .listProtocolToolsForPermissionLevel("admin", "debug")
          .map(({ tool }) => tool.name);
        for (const toolName of [
          "chat",
          "confirm",
          "system_search",
          "system_get",
          "system_list",
          "system_create",
        ]) {
          expect(adminDebugTools).toContain(toolName);
        }
      } finally {
        await app.stop();
      }
    },
    120_000,
  );

  test.each([
    ["professional", []],
    [
      "providers",
      ["newsletter_subscribers", "stock-photo_search", "stock-photo_select"],
    ],
  ] as const)(
    "exposes optional-provider tools to Admin agents only in %s",
    async (name, adminProviderTools) => {
      const providerTools = [
        "newsletter_signup",
        "newsletter_subscribers",
        "stock-photo_search",
        "stock-photo_select",
      ];
      const selection = suiteSelection(name);
      const { app } = createSuiteApp(
        name,
        selection,
        seedContentPath(selection),
      );
      try {
        await initializeImported(app);
        const mcpService = app.getShell().getMCPService();
        const exposed = (level: "public" | "trusted" | "admin"): string[] =>
          mcpService
            .listAgentToolsForPermissionLevel(level)
            .map(({ tool }) => tool.name)
            .filter((toolName) => providerTools.includes(toolName))
            .sort();

        expect(exposed("public")).toEqual([]);
        expect(exposed("trusted")).toEqual([]);
        expect(exposed("admin")).toEqual([...adminProviderTools]);
      } finally {
        await app.stop();
      }
    },
    120_000,
  );

  test("fails startup when a suite seeds an unregistered entity type", async () => {
    const seedDirectory = createTempDirectory("invalid-seed");
    mkdirSync(join(seedDirectory, "image"));
    writeFileSync(join(seedDirectory, "image", "not-in-core.md"), "# Image\n");
    const selection = suiteSelection("headless");
    const { app } = createSuiteApp("headless", selection, seedDirectory);
    let initializationError: unknown;
    try {
      await initializeImported(app);
    } catch (error) {
      initializationError = error;
    } finally {
      await app.stop();
    }
    expect(caughtError(initializationError).message).toContain(
      "Seed content contains unregistered entity types: image",
    );
  }, 120_000);
});
