import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseInstanceOverrides, resolveBundleSelection } from "@brains/app";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";
import {
  previewBrainConfigMigration,
  type LegacyBrainModel,
} from "../src/lib/brain-config-migration";
import {
  BRAIN_RECIPE_NAMES,
  expandBrainRecipe,
  type BrainRecipeName,
} from "../src/lib/brain-recipes";
import { canonicalBundles } from "../src/model/canonical-bundles";
import { canonicalBrain } from "../src/model/canonical-brain";

const temporaryDirectories: string[] = [];
const catalogIds = [
  ...canonicalBrain.capabilities.map(([id]) => id),
  ...canonicalBrain.interfaces.map(([id]) => id),
];
const legacyCoreMembers = [
  "prompt",
  "profile",
  "style-guide",
  "image",
  "document",
  "note",
  "link",
  "wishlist",
  "topics",
  "decks",
  "directory-sync",
  "atproto-registry",
  "agents",
  "assessment",
  "auth-service",
  "account",
  "notifications",
  "playbook",
  "playbooks",
  "onboarding",
  "email",
  "cms",
  "dashboard",
  "admin",
  "mcp",
  "webserver",
  "web-chat",
  "chat",
  "a2a",
];
const legacySiteMembers = [
  "dashboard",
  "site-info",
  "site-content",
  "site-builder",
  "analytics",
];
const legacyPublishingMembers = [
  "blog",
  "series",
  "portfolio",
  "content-pipeline",
  "social-media",
  "newsletter",
  "stock-photo",
  "atproto",
];
const legacyTeamMembers = [
  "image",
  "note",
  "link",
  "topics",
  "decks",
  "mcp",
  "chat",
  "conversation-memory",
  "docs",
];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const recipeExpectations: Record<
  BrainRecipeName,
  ReturnType<typeof expandBrainRecipe>
> = {
  headless: {
    bundleContract: "capability-bundles-v1",
    bundles: ["core"],
  },
  personal: {
    bundleContract: "capability-bundles-v1",
    anchor: "person",
    kind: "professional",
    bundles: ["core", "media", "web", "chat"],
    plugins: {
      "directory-sync": { seedContentPath: "./seed-content" },
    },
  },
  professional: {
    bundleContract: "capability-bundles-v1",
    anchor: "person",
    kind: "professional",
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
    site: {
      package: "@brains/site-default",
      theme: "@rizom/theme-default",
    },
    plugins: {
      "directory-sync": { seedContentPath: "./seed-content" },
    },
  },
  team: {
    bundleContract: "capability-bundles-v1",
    anchor: "team",
    kind: "team",
    bundles: ["core", "media", "automation", "web", "chat", "site", "team"],
    add: ["docs", "action-board"],
    site: {
      package: "@brains/site-organization",
      theme: "@brains/theme-rizom",
    },
    plugins: {
      "directory-sync": { seedContentPath: "./seed-content" },
    },
  },
};

function expectMigrationSelection(
  model: LegacyBrainModel,
  preset: string,
  expected: {
    bundles: string[];
    add?: string[];
    remove?: string[];
    anchor: "person" | "team" | "organization";
    kind: "professional" | "team" | "organization";
  },
): void {
  const result = previewBrainConfigMigration(
    `brain: ${model}\npreset: ${preset}\n`,
  );
  const parsed = parseInstanceOverrides(result.output);

  expect(result.changed).toBe(true);
  expect(result.source).toEqual({ model, preset });
  expect(parsed.brain).toBe("brain");
  expect(result.output).not.toMatch(/^preset:/m);
  expect(parsed.bundles).toEqual(expected.bundles);
  expect(parsed.add).toEqual(expected.add);
  expect(parsed.remove).toEqual(expected.remove);
  expect(parsed.anchor).toBe(expected.anchor);
  expect(parsed.kind).toBe(expected.kind);
  expect(parsed.plugins?.["directory-sync"]?.["seedContentPath"]).toBe(
    "./seed-content",
  );
}

describe("brain recipe preparation", () => {
  test("does not expose the retired commerce initializer", () => {
    expect(BRAIN_RECIPE_NAMES).not.toContain("commerce");
  });

  test("expands fixed recipes to explicit runtime selections", () => {
    for (const recipe of [
      "headless",
      "personal",
      "professional",
      "team",
    ] as const) {
      expect(expandBrainRecipe(recipe)).toEqual(recipeExpectations[recipe]);
    }
  });

  test("returns isolated recipe values without activating brain init", () => {
    const first = expandBrainRecipe("personal");
    first.bundles?.reverse();
    if (first.plugins) {
      first.plugins["directory-sync"] = { seedContentPath: "changed" };
    }

    expect(expandBrainRecipe("personal")).toEqual(recipeExpectations.personal);
  });
});

describe("brain config migration preview", () => {
  test("maps every legacy model and preset to explicit canonical selection", () => {
    const professionalBundles = [
      "core",
      "media",
      "automation",
      "web",
      "chat",
      "site",
      "publishing",
      "federation",
    ];
    const teamBundles = [
      "core",
      "media",
      "automation",
      "web",
      "chat",
      "site",
      "team",
    ];

    expectMigrationSelection("rover", "core", {
      bundles: ["core"],
      anchor: "person",
      kind: "professional",
    });
    expectMigrationSelection("rover", "default", {
      bundles: professionalBundles,
      remove: [
        "series",
        "portfolio",
        "content-pipeline",
        "social-media",
        "video",
        "newsletter",
        "stock-photo",
      ],
      anchor: "person",
      kind: "professional",
    });
    expectMigrationSelection("rover", "full", {
      bundles: professionalBundles,
      anchor: "person",
      kind: "professional",
    });
    expectMigrationSelection("relay", "core", {
      bundles: ["core", "media", "automation", "web", "chat", "team"],
      add: ["docs", "action-board"],
      anchor: "team",
      kind: "team",
    });
    expectMigrationSelection("relay", "default", {
      bundles: teamBundles,
      add: ["docs", "action-board"],
      anchor: "team",
      kind: "team",
    });
    expectMigrationSelection("relay", "full", {
      bundles: teamBundles,
      add: ["docs", "action-board"],
      anchor: "team",
      kind: "team",
    });
  });

  test("rejects the retired Ranger migration source", () => {
    expect(() =>
      previewBrainConfigMigration("brain: ranger\npreset: default\n"),
    ).toThrow('Unsupported legacy brain model "ranger"');
  });

  test("records every intentional member delta from the retired taxonomy", () => {
    const defaultPublishingRemovals = new Set([
      "series",
      "portfolio",
      "content-pipeline",
      "social-media",
      "video",
      "newsletter",
      "stock-photo",
    ]);
    const cases: Array<{
      model: LegacyBrainModel;
      preset: string;
      legacyMembers: string[];
      added: string[];
      removed: string[];
    }> = [
      {
        model: "rover",
        preset: "core",
        legacyMembers: legacyCoreMembers,
        added: ["conflict", "refined-note", "unified-inbox"],
        removed: [
          "account",
          "admin",
          "assessment",
          "atproto-registry",
          "auth-service",
          "chat",
          "cms",
          "dashboard",
          "decks",
          "document",
          "email",
          "image",
          "notifications",
          "onboarding",
          "playbook",
          "playbooks",
          "web-chat",
          "webserver",
          "wishlist",
        ],
      },
      ...(["default", "full"] as const).map((preset) => ({
        model: "rover" as const,
        preset,
        legacyMembers: [
          ...legacyCoreMembers,
          ...legacySiteMembers,
          ...legacyPublishingMembers.filter(
            (member) =>
              preset === "full" || !defaultPublishingRemovals.has(member),
          ),
          "obsidian-vault",
        ],
        added: [
          "ask-content",
          // Comments on entries come with Studio.
          "comment",
          "conflict",
          "conversation-memory",
          "faq",
          // Forms in content come with every site.
          "form",
          // Pamphlets print with the publishing bundle.
          "pamphlet",
          // The budget for model calls made for other people, with the web.
          "public-spend",
          // Federation points to what other brains publish.
          "references",
          "refined-note",
          "studio",
          // Language versions of what a site translates.
          "translation",
          "unified-inbox",
          // Videos come with the social posts that go out with them.
          ...(preset === "full" ? ["video"] : []),
          "webdav",
        ],
        // playbook folded into playbooks, which installs the playbook type;
        // obsidian-vault folded into the Rizom Brain plugin for Obsidian.
        // The lexicon registry is the authority's alone, added by rizom.ai.
        removed: [
          "account",
          "assessment",
          "atproto-registry",
          "cms",
          "obsidian-vault",
          "playbook",
          "wishlist",
        ],
      })),
      ...(["core", "default", "full"] as const).map((preset) => ({
        model: "relay" as const,
        preset,
        legacyMembers: [
          ...legacyCoreMembers,
          ...(preset === "core" ? [] : legacySiteMembers),
          ...legacyTeamMembers,
        ],
        added: [
          "action-board",
          "ask-content",
          "comment",
          "conflict",
          "faq",
          ...(preset === "core" ? [] : ["form"]),
          "public-spend",
          "refined-note",
          "studio",
          ...(preset === "core" ? [] : ["translation"]),
          "unified-inbox",
          "webdav",
        ],
        removed: [
          "account",
          "assessment",
          "atproto-registry",
          "cms",
          "decks",
          "playbook",
          "wishlist",
        ],
      })),
    ];

    for (const migrationCase of cases) {
      const migrated = parseInstanceOverrides(
        previewBrainConfigMigration(
          `brain: ${migrationCase.model}\npreset: ${migrationCase.preset}\n`,
        ).output,
      );
      const resolution = resolveBundleSelection({
        catalogIds,
        definitions: canonicalBundles,
        selected: migrated.bundles ?? [],
        ...(migrated.add ? { add: migrated.add } : {}),
        ...(migrated.remove ? { remove: migrated.remove } : {}),
      });
      // The retired webserver member is the runtime's HTTP host now, which a
      // selected bundle that hosts HTTP keeps serving.
      const hostsHttp = canonicalBundles.some(
        ({ id, http }) =>
          http === true && resolution.activeBundles.includes(id),
      );
      const members = [
        ...resolution.activeMembers,
        ...(hostsHttp ? ["webserver"] : []),
      ];
      const legacyMembers = [...new Set(migrationCase.legacyMembers)];

      expect(
        members.filter((member) => !legacyMembers.includes(member)).sort(),
        `${migrationCase.model}/${migrationCase.preset} additions`,
      ).toEqual([...migrationCase.added].sort());
      expect(
        legacyMembers.filter((member) => !members.includes(member)).sort(),
        `${migrationCase.model}/${migrationCase.preset} removals`,
      ).toEqual(migrationCase.removed);
    }
  });

  test("preserves comments, overrides, and secret references", () => {
    const input = `# Keep this operator note
brain: rover # legacy model
preset: default # keep selection rationale
kind: professional
add:
  - docs
  - rover-onboarding
remove:
  - dashboard-root
site:
  theme: "@custom/theme"
plugins:
  discord:
    botToken: \${DISCORD_BOT_TOKEN}
    captureUrls: true
  email-resend:
    transport: resend
    apiKey: \${SETUP_EMAIL_API_KEY}
    from: \${SETUP_EMAIL_FROM}
  rover-onboarding:
    enabled: true
  directory-sync:
    git:
      repo: rizom-ai/example-content
      authToken: \${GIT_SYNC_TOKEN}
permissions:
  trusted:
    - "discord:123"
`;
    const result = previewBrainConfigMigration(input);
    const parsed = parseInstanceOverrides(result.output);

    expect(result.output).toContain("# Keep this operator note");
    expect(result.output).toContain("# legacy model");
    expect(result.output).toContain("# keep selection rationale");
    expect(result.output).toContain("${GIT_SYNC_TOKEN}");
    expect(result.output).toContain("${DISCORD_BOT_TOKEN}");
    expect(result.output).toContain("${SETUP_EMAIL_API_KEY}");
    expect(result.output).toContain("${SETUP_EMAIL_FROM}");
    expect(parsed.kind).toBe("professional");
    expect(parsed.add).toEqual(["docs", "onboarding"]);
    expect(parsed.remove).toEqual([
      "dashboard",
      "series",
      "portfolio",
      "content-pipeline",
      "social-media",
      "video",
      "newsletter",
      "stock-photo",
    ]);
    expect(parsed.site).toEqual({
      package: "@brains/site-default",
      theme: "@custom/theme",
    });
    expect(parsed.plugins?.["chat"]).toEqual({
      adapters: {
        discord: {
          captureUrls: true,
        },
      },
    });
    expect(parsed.plugins?.["discord"]).toBeUndefined();
    expect(parsed.plugins?.["email"]).toEqual({ transport: "resend" });
    expect(parsed.plugins?.["email-resend"]).toBeUndefined();
    expect(parsed.plugins?.["onboarding"]).toEqual({ enabled: true });
    expect(parsed.plugins?.["rover-onboarding"]).toBeUndefined();
    expect(parsed.plugins?.["directory-sync"]).toMatchObject({
      seedContentPath: "./seed-content",
      git: {
        repo: "rizom-ai/example-content",
      },
    });
    expect(parsed.permissions?.trusted).toEqual(["discord:123"]);
  });

  test("preserves explicit site, seed, add, and remove choices", () => {
    const result = previewBrainConfigMigration(`brain: relay
preset: full
add: [assessment]
remove: [analytics]
site:
  package: "@custom/team-site"
  theme: "@custom/team-theme"
plugins:
  directory-sync:
    seedContentPath: ./custom-seed
  site-content:
    definitions: "@custom/team-content"
`);
    const parsed = parseInstanceOverrides(result.output);

    expect(parsed.add).toEqual(["assessment", "docs", "action-board"]);
    expect(parsed.remove).toEqual(["analytics"]);
    expect(parsed.site).toEqual({
      package: "@custom/team-site",
      theme: "@custom/team-theme",
    });
    expect(parsed.plugins?.["directory-sync"]?.["seedContentPath"]).toBe(
      "./custom-seed",
    );
    expect(parsed.plugins?.["site-content"]?.["definitions"]).toBe(
      "@custom/team-content",
    );
  });

  test("migrates canonical CMS selections and plugin config to Studio", () => {
    const input = `brain: brain
bundleContract: capability-bundles-v1
bundles: [core]
add:
  - cms # keep member note
  - studio
remove: [cms]
plugins:
  cms:
    routePath: /authoring
`;
    const result = previewBrainConfigMigration(input);
    const parsed = parseInstanceOverrides(result.output);

    expect(result.changed).toBe(true);
    expect(result.source).toEqual({ model: "brain", preset: undefined });
    expect(result.output).toContain("# keep member note");
    expect(parsed.add).toEqual(["studio"]);
    expect(parsed.remove).toEqual(["studio"]);
    expect(parsed.plugins?.["studio"]).toEqual({ routePath: "/authoring" });
    expect(parsed.plugins?.["cms"]).toBeUndefined();
  });

  test("moves the retired CMS route when the plugin key is already Studio", () => {
    const result = previewBrainConfigMigration(`brain: brain
bundleContract: capability-bundles-v1
bundles: [core]
plugins:
  studio:
    routePath: /cms # keep route note
`);
    const parsed = parseInstanceOverrides(result.output);

    expect(result.changed).toBe(true);
    expect(result.output).toContain("# keep route note");
    expect(parsed.plugins?.["studio"]).toEqual({ routePath: "/studio" });
  });

  test("rejects conflicting CMS and Studio plugin config", () => {
    expect(() =>
      previewBrainConfigMigration(`brain: brain
bundleContract: capability-bundles-v1
bundles: [core]
plugins:
  cms:
    routePath: /cms
  studio:
    routePath: /studio
`),
    ).toThrow(/plugins\.cms.*plugins\.studio.*different config/);
  });

  test("is deterministic and leaves canonical input byte-for-byte unchanged", () => {
    const migrated = previewBrainConfigMigration(
      "brain: '@brains/rover'\npreset: full\n",
    );
    const repeated = previewBrainConfigMigration(migrated.output);

    expect(repeated.changed).toBe(false);
    expect(repeated.output).toBe(migrated.output);

    const canonical = `# already migrated
brain: brain
bundleContract: capability-bundles-v1
bundles: [core]
`;
    expect(previewBrainConfigMigration(canonical)).toEqual({
      changed: false,
      output: canonical,
      source: { model: "brain", preset: undefined },
    });
  });

  test("requires an explicit recipe for overlapping canonical bundle ids", () => {
    const input = `brain: brain
kind: professional
bundles: [core, site, publishing]
add: [obsidian-vault]
plugins:
  directory-sync:
    git:
      repo: rizom-ai/example-content
`;

    expect(() => previewBrainConfigMigration(input)).toThrow(
      /explicitly reviewed --recipe/,
    );

    const result = previewBrainConfigMigration(input, {
      recipe: "professional",
    });
    const parsed = parseInstanceOverrides(result.output);
    expect(parsed.bundleContract).toBe("capability-bundles-v1");
    expect(parsed.bundles).toEqual([
      "core",
      "media",
      "automation",
      "web",
      "chat",
      "site",
      "publishing",
      "federation",
    ]);
    expect(parsed.add).toEqual(["obsidian-vault"]);
    expect(parsed.plugins?.["directory-sync"]?.["git"]).toEqual({
      repo: "rizom-ai/example-content",
    });
  });

  test("rejects unknown models, presets, and mixed canonical selection", () => {
    expect(() =>
      previewBrainConfigMigration("brain: custom\npreset: core\n"),
    ).toThrow('Unsupported legacy brain model "custom"');
    expect(() =>
      previewBrainConfigMigration("brain: rover\npreset: unusual\n"),
    ).toThrow('Unsupported rover preset "unusual"');
    expect(() =>
      previewBrainConfigMigration(
        "brain: rover\npreset: core\nbundles: [core]\n",
      ),
    ).toThrow(/preset.*bundles/i);
    expect(() =>
      previewBrainConfigMigration(`brain: rover
preset: core
plugins:
  rover-onboarding:
    enabled: true
  onboarding:
    enabled: false
`),
    ).toThrow(/already has different config/);
  });

  test("has no checked-in legacy instance configs after crossover", () => {
    const repositoryRoot = join(import.meta.dir, "../../..");
    const legacyConfigs = [
      ...new Bun.Glob("brains/**/brain.yaml").scanSync({
        cwd: repositoryRoot,
      }),
    ];
    expect(legacyConfigs).toEqual([]);
  });

  test("CLI command previews a reviewed canonical recipe without writing", async () => {
    const directory = mkdtempSync(join(tmpdir(), "brain-config-reclassify-"));
    temporaryDirectories.push(directory);
    const path = join(directory, "brain.yaml");
    const original = "brain: brain\nbundles: [core, site, publishing]\n";
    writeFileSync(path, original);

    const result = await runCommand(
      parseArgs(["config", "migrate", "--recipe", "professional"]),
      directory,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("bundleContract: capability-bundles-v1");
    expect(result.message).toContain("  - federation");
    expect(readFileSync(path, "utf8")).toBe(original);
  });

  test("CLI command previews without writing brain.yaml", async () => {
    const directory = mkdtempSync(join(tmpdir(), "brain-config-migrate-"));
    temporaryDirectories.push(directory);
    const path = join(directory, "brain.yaml");
    const original = "brain: rover\npreset: default\n";
    writeFileSync(path, original);

    const result = await runCommand(
      parseArgs(["config", "migrate"]),
      directory,
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("Preview only; no files were written");
    expect(result.message).toContain("bundles:");
    expect(readFileSync(path, "utf8")).toBe(original);
  });
});
