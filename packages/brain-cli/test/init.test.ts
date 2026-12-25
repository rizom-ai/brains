import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { BRAIN_RECIPE_NAMES } from "../src/lib/brain-recipes";
import {
  mkdirSync,
  mkdtempSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { scaffold } from "../src/commands/init";
import { promptInitOptions } from "../src/lib/init-prompts";
import cliPackage from "../package.json" with { type: "json" };
import { buildInstanceEnvSchema } from "../src/lib/env-schema";
import { renderDockerfile } from "@brains/deploy-support";
import { runCommand } from "@brains/build-tools";
import { z } from "@brains/utils/zod";

const packedTarballsSchema = z.tuple([
  z.looseObject({ files: z.array(z.looseObject({ path: z.string() })) }),
]);

/** Every document the team recipe ships as an example; all are fictional. */
const teamExampleFiles = [
  "Keep the Binder.md",
  "Quillfern Brand Book.md",
  "Quillfern Business Brief.md",
];

const priorEnvExample = `# Required
AI_API_KEY=

# Optional: separate key for image generation (defaults to AI_API_KEY)
# AI_IMAGE_KEY=

GIT_SYNC_TOKEN=

# Optional
MCP_AUTH_TOKEN=
DISCORD_BOT_TOKEN=

# Deploy (only needed with --deploy)
KAMAL_REGISTRY_PASSWORD=
SERVER_IP=
CLOUDFLARE_API_TOKEN=
CLOUDFLARE_ZONE_ID=
`;

const legacyStandaloneDeployYml = `service: brain
image: <%= ENV['IMAGE_REPOSITORY'] %>

servers:
  web:
    hosts:
      - <%= ENV['SERVER_IP'] %>

proxy:
  ssl:
    certificate_pem: CERTIFICATE_PEM
    private_key_pem: PRIVATE_KEY_PEM
  hosts:
    - <%= ENV['BRAIN_DOMAIN'] %>
    - preview.<%= ENV['BRAIN_DOMAIN'] %>
  app_port: 80
  healthcheck:
    path: /health

registry:
  server: ghcr.io
  username: <%= ENV['REGISTRY_USERNAME'] %>
  password:
    - KAMAL_REGISTRY_PASSWORD

builder:
  arch: amd64

env:
  clear:
    NODE_ENV: production
  secret:
    - AI_API_KEY
    - GIT_SYNC_TOKEN
    - MCP_AUTH_TOKEN
    - DISCORD_BOT_TOKEN

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain.yaml:/app/brain.yaml
`;

const staleStandaloneDeployYml = `service: brain
image: <%= ENV['IMAGE_REPOSITORY'] %>

servers:
  web:
    hosts:
      - <%= ENV['SERVER_IP'] %>

proxy:
  ssl:
    certificate_pem: CERTIFICATE_PEM
    private_key_pem: PRIVATE_KEY_PEM
  hosts:
    - <%= ENV['BRAIN_DOMAIN'] %>
    - <%= ENV['PREVIEW_DOMAIN'] %>
  app_port: 8080
  healthcheck:
    path: /health

registry:
  server: ghcr.io
  username: <%= ENV['REGISTRY_USERNAME'] %>
  password:
    - KAMAL_REGISTRY_PASSWORD

builder:
  arch: amd64

env:
  clear:
    NODE_ENV: production
  secret:
    - AI_API_KEY
    - GIT_SYNC_TOKEN
    - MCP_AUTH_TOKEN
    - DISCORD_BOT_TOKEN

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain.yaml:/app/brain.yaml
`;

/**
 * The files `docker build .` sends, by `.dockerignore`'s rules: a pattern
 * matches a path or any directory above it, `!` takes a match back, and the
 * last matching line decides.
 */
function dockerBuildContext(dir: string): string[] {
  const rules = readFileSync(join(dir, ".dockerignore"), "utf-8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => ({
      keep: line.startsWith("!"),
      glob: new Bun.Glob(line.replace(/^!/, "")),
    }));
  const withParents = (path: string): string[] =>
    path
      .split("/")
      .map((_, index, parts) => parts.slice(0, index + 1).join("/"));
  return [...new Bun.Glob("**/*").scanSync({ cwd: dir, dot: true })]
    .filter(
      (path) =>
        !rules.reduce(
          (ignored, rule) =>
            withParents(path).some((part) => rule.glob.match(part))
              ? !rule.keep
              : ignored,
          false,
        ),
    )
    .sort();
}

describe("brain init", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "brain-init-test-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe("brain.yaml", () => {
    it("should create canonical brain.yaml with explicit bundles and domain", () => {
      scaffold(testDir, { recipe: "personal", domain: "mybrain.rizom.ai" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain("brain: brain");
      expect(yaml).toContain("bundles:");
      expect(yaml).toContain("domain: mybrain.rizom.ai");
      expect(yaml).toContain("ownerDiscord: true");
      expect(yaml).toContain("ownerSlack: true");
      expect(yaml.match(/ownerAutomation: enabled/g)).toHaveLength(3);
      expect(yaml).toContain("ownerResend: true");
      expect(yaml).toContain("ownerModels:");
      expect(yaml).toContain("allowRestart: true");
      expect(yaml).toContain("openai:*");
      expect(yaml).toContain("local:*");
      expect(yaml).toContain("anthropic:*");
      expect(yaml).toContain("google:*");
      expect(yaml).toContain("ownerLettermint: true");
      expect(yaml).not.toContain("ownerSmtp:");
      expect(yaml).not.toContain("ownerDelivery:");
      expect(yaml).not.toContain("ownerSchedule:");
    });

    it("should declare each recipe's anchor flavor and semantic profile kind", () => {
      for (const [recipe, anchor, kind] of [
        ["personal", "person", "professional"],
        ["professional", "person", "professional"],
        ["team", "team", "team"],
      ] as const) {
        const dir = join(testDir, recipe);
        scaffold(dir, { recipe });
        const yaml = readFileSync(join(dir, "brain.yaml"), "utf-8");
        expect(yaml).toContain(`anchor: ${anchor}`);
        expect(yaml).toContain(`kind: ${kind}`);
      }

      const customDir = join(testDir, "custom");
      scaffold(customDir, {
        recipe: "headless",
        domain: "custom.example.com",
      });
      const yaml = readFileSync(join(customDir, "brain.yaml"), "utf-8");
      expect(yaml).not.toContain("anchor:");
      expect(yaml).not.toContain("kind:");
    });

    it("asks for a domain only for a new brain with no domain flag", async () => {
      const options = {
        recipe: "personal",
        apiKeys: {},
        contentRepo: "org/content",
      } as const;
      const unexpected = async (): Promise<string> => {
        throw new Error("Unexpected domain prompt");
      };
      const prompted = await promptInitOptions(
        options,
        testDir,
        async () => " brain.example.com ",
      );
      expect(prompted.domain).toBe("brain.example.com");
      const flagged = await promptInitOptions(
        { ...options, domain: "chosen.example.com" },
        testDir,
        unexpected,
      );
      expect(flagged.domain).toBe("chosen.example.com");
      scaffold(testDir, flagged);
      const again = await promptInitOptions(options, testDir, unexpected);
      scaffold(testDir, again);
      expect(readFileSync(join(testDir, "brain.yaml"), "utf8")).toContain(
        "domain: chosen.example.com",
      );
    });

    it("leaves a local brain without a domain instead of inventing one", () => {
      scaffold(testDir, { recipe: "personal" });
      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).not.toMatch(/^domain:/m);
      expect(yaml).not.toContain(".rizom.ai");
    });

    it("documents the encryption key and the Git sync credential without generating secrets", () => {
      scaffold(testDir, { recipe: "personal", contentRepo: "org/content" });
      const example = readFileSync(join(testDir, ".env.example"), "utf8");
      expect(example).toMatch(/^BRAIN_ENCRYPTION_KEY=$/m);
      expect(example).toContain("GIT_SYNC_TOKEN=");
      const readme = readFileSync(join(testDir, "README.md"), "utf8");
      expect(readme).toContain("BRAIN_ENCRYPTION_KEY");
      expect(readme).toContain("32 characters");
      expect(readme).toContain("GIT_SYNC_TOKEN");
      expect(existsSync(join(testDir, ".env"))).toBe(false);
    });

    it("should include content repo when provided", () => {
      scaffold(testDir, {
        recipe: "personal",
        contentRepo: "github:user/mybrain-data",
      });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain("user/mybrain-data");
    });

    it("should expand the selected recipe to explicit bundles", () => {
      scaffold(testDir, { recipe: "personal" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain(
        "bundles:\n  - core\n  - media\n  - web\n  - chat",
      );
      expect(yaml).not.toContain("preset:");
    });

    it("should leave git sync disabled when no contentRepo is provided", () => {
      scaffold(testDir, { recipe: "personal" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).not.toContain("git:");
      expect(yaml).not.toContain("authToken:");
    });

    it("should activate git block when contentRepo is provided", () => {
      scaffold(testDir, {
        recipe: "personal",
        contentRepo: "github:user/brain-data",
      });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toMatch(/^\s*directory-sync:\s*$/m);
      expect(yaml).toContain("repo: user/brain-data");
    });

    it("should keep headless and personal recipes free of site choices", () => {
      for (const recipe of ["headless", "personal"] as const) {
        const directory = join(testDir, recipe);
        scaffold(directory, { recipe });
        const yaml = readFileSync(join(directory, "brain.yaml"), "utf-8");
        expect(yaml).not.toMatch(/^site:/m);
      }
    });

    it("should scaffold explicit professional site choices", () => {
      scaffold(testDir, { recipe: "professional" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain("ownerDelivery: true");
      expect(yaml).toContain("ownerSchedule: true");
      expect(yaml).toContain('package: "@brains/site-default"');
      expect(yaml).toContain('theme: "@rizom/theme-default"');
    });

    it("should keep the headless recipe to core", () => {
      scaffold(testDir, { recipe: "headless" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).not.toMatch(
        /owner(Discord|Slack|Resend|Delivery|Schedule|Automation):/,
      );
      expect(yaml).toContain("bundles:\n  - core\n");
    });

    it("should scaffold explicit team site choices", () => {
      scaffold(testDir, { recipe: "team" });

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain('package: "@brains/site-organization"');
      expect(yaml).toContain('theme: "@brains/theme-rizom"');
    });
  });

  it("keeps example publications and reference notes out of first-boot content", () => {
    const samples = {
      professional: [
        "post/my-first-post.md",
        "deck/my-first-deck.md",
        "case-study/sample-project.md",
      ],
      team: teamExampleFiles,
    };
    for (const recipe of ["professional", "team"] as const) {
      const dir = join(testDir, recipe);
      scaffold(dir, { recipe });
      expect(readFileSync(join(dir, "README.md"), "utf8")).toContain(
        "examples/",
      );
      for (const path of samples[recipe]) {
        expect(existsSync(join(dir, "examples", path))).toBe(true);
        expect(existsSync(join(dir, "seed-content", path))).toBe(false);
      }
      const chosen = join(dir, "seed-content", "Quillfern Business Brief.md");
      writeFileSync(chosen, "Our own work");
      scaffold(dir, { recipe });
      expect(readFileSync(chosen, "utf8")).toBe("Our own work");
    }
  });

  // Every Markdown file at the root of the seed becomes a public note.
  it.each([...BRAIN_RECIPE_NAMES])(
    "explains the %s seed content outside of it, not as a note",
    (recipe) => {
      const dir = join(testDir, recipe);
      scaffold(dir, { recipe });

      expect(
        readdirSync(join(dir, "seed-content"), { withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => entry.name),
      ).toEqual([]);
      expect(readFileSync(join(dir, "README.md"), "utf8")).toContain(
        "- `seed-content/`",
      );
    },
  );

  it("ships only fictional sample documents in recipe templates", () => {
    const recipesDir = join(import.meta.dir, "..", "templates", "recipes");
    const files = readdirSync(recipesDir, { recursive: true })
      .map(String)
      .filter((path) => path.endsWith(".md"));
    const teamExamplesDir = join(recipesDir, "team", "examples");

    // The exact set, so a real organization's file cannot return unnoticed.
    expect(
      readdirSync(teamExamplesDir, { recursive: true }).map(String).sort(),
    ).toEqual(teamExampleFiles);
    expect(
      teamExampleFiles.filter(
        (path) =>
          !readFileSync(join(teamExamplesDir, path), "utf8").includes(
            "Quillfern is a fictional company made up for this example",
          ),
      ),
    ).toEqual([]);
    // Notion exports carry the author and edit history as body lines.
    const exportByline =
      /^(Created by|Last edited by|Last edited time|Created time):/m;
    expect(
      files.filter((path) =>
        exportByline.test(readFileSync(join(recipesDir, path), "utf8")),
      ),
    ).toEqual([]);
  });

  it("packs exactly the fictional team examples", async () => {
    // --ignore-scripts: prepack would rewrite the manifest for a dry run.
    const [tarball] = packedTarballsSchema.parse(
      JSON.parse(
        await runCommand(
          ["npm", "pack", "--dry-run", "--json", "--ignore-scripts"],
          join(import.meta.dir, ".."),
        ),
      ),
    );
    const prefix = "templates/recipes/team/examples/";

    expect(
      tarball.files
        .map(({ path }) => path)
        .filter((path) => path.startsWith(prefix))
        .map((path) => path.slice(prefix.length))
        .sort(),
    ).toEqual(teamExampleFiles);
  }, 60_000);

  describe("base scaffold (default personal recipe)", () => {
    it("should create brain.yaml", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, "brain.yaml"))).toBe(true);
    });

    it("should create package.json", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, "package.json"))).toBe(true);
    });

    it("should create README.md", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, "README.md"))).toBe(true);
    });

    it("should not mention local site/theme files for headless recipe", () => {
      scaffold(testDir, { recipe: "headless" });

      const readme = readFileSync(join(testDir, "README.md"), "utf-8");
      expect(readme).not.toContain("`src/site.tsx`");
      expect(readme).not.toContain("`src/theme.css`");
    });

    it("should create .env.example", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, ".env.example"))).toBe(true);
      const envExample = readFileSync(join(testDir, ".env.example"), "utf-8");
      expect(envExample).toContain("CERTIFICATE_PEM=");
      expect(envExample).toContain("PRIVATE_KEY_PEM=");
      expect(envExample).toContain("HCLOUD_SSH_KEY_NAME=");
      expect(envExample).toContain("HCLOUD_SERVER_TYPE=");
      expect(envExample).toContain("HCLOUD_LOCATION=");
      expect(envExample).toContain("KAMAL_SSH_PRIVATE_KEY=");
      expect(envExample).not.toContain("SERVER_IP=");
    });

    it("should leave GIT_SYNC_TOKEN out of .env.example without a content repo", () => {
      scaffold(testDir, { recipe: "personal" });

      const envExample = readFileSync(join(testDir, ".env.example"), "utf-8");
      expect(envExample).not.toContain("GIT_SYNC_TOKEN");
    });

    it("should list GIT_SYNC_TOKEN in .env.example with a content repo", () => {
      scaffold(testDir, {
        recipe: "personal",
        contentRepo: "github:user/brain-data",
      });

      const envExample = readFileSync(join(testDir, ".env.example"), "utf-8");
      expect(envExample).toContain("GIT_SYNC_TOKEN=");
    });

    it("should create .env.schema with no-plugin default (env-vars only)", () => {
      // Default is --backend none: no @plugin directive, no bootstrap
      // section. varlock load resolves every value from process.env, which
      // in CI comes from GitHub Actions secrets. Operators who want a
      // varlock plugin pass --backend <name> explicitly.
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, ".env.schema"))).toBe(true);
      const envSchema = readFileSync(join(testDir, ".env.schema"), "utf-8");
      expect(envSchema).not.toContain("@plugin(");
      expect(envSchema).not.toContain("@initOp");
      expect(envSchema).not.toContain("@setValuesBulk");
      expect(envSchema).not.toContain("OP_TOKEN=");
      expect(envSchema).not.toContain("secret backend bootstrap");
      expect(envSchema).toContain("HCLOUD_TOKEN=");
      expect(envSchema).toContain("ATPROTO_APP_PASSWORD=");
      expect(envSchema).not.toContain("ATPROTO_IDENTIFIER=");
      expect(envSchema).toContain("MAIL_TO=");
      expect(envSchema).toContain("MAIL_API_KEY=");
      expect(envSchema).toContain("MAIL_FROM=");
      expect(envSchema).toContain("IMAP_USER=");
      expect(envSchema).toContain("IMAP_PASSWORD=");
      expect(envSchema).not.toContain("IMAP_HOST=");
      expect(envSchema).not.toContain("IMAP_POLL_MODE=");
      expect(envSchema).toContain("HCLOUD_SERVER_TYPE=");
      expect(envSchema).toContain("HCLOUD_LOCATION=");
      expect(envSchema).toContain("CERTIFICATE_PEM=");
      expect(envSchema).not.toContain("BRAIN_MODEL=");
      expect(envSchema).not.toContain("BRAIN_DOMAIN=");
    });

    it("should generate built-in .env.schema content without workspace model resolution", () => {
      const envSchema = buildInstanceEnvSchema("brain", "demo");

      expect(envSchema).toContain("OPENAI_API_KEY=");
      expect(envSchema).not.toMatch(/^AI_API_KEY=/m);
      expect(envSchema).toContain("# @sensitive\nGIT_SYNC_TOKEN=");
      expect(envSchema).not.toContain("@required @sensitive\nGIT_SYNC_TOKEN=");
      expect(envSchema).not.toContain("CMS_CONTENT_REPO_PAT=");
      expect(envSchema).not.toContain("STUDIO_CONTENT_REPO_PAT=");
      expect(envSchema).toContain("ATPROTO_APP_PASSWORD=");
      expect(envSchema).not.toContain("ATPROTO_IDENTIFIER=");
      expect(envSchema).toContain("MAIL_API_KEY=");
      expect(envSchema).toContain("IMAP_USER=");
      expect(envSchema).toContain("IMAP_PASSWORD=");
      expect(envSchema).not.toContain("IMAP_HOST=");
      expect(envSchema).toContain("HCLOUD_TOKEN=");
    });

    it("should fall through for an arbitrary --backend value", () => {
      scaffold(testDir, { recipe: "personal", backend: "doppler" });

      const envSchema = readFileSync(join(testDir, ".env.schema"), "utf-8");
      expect(envSchema).toContain("@plugin(@varlock/doppler-plugin)");
      expect(envSchema).not.toContain("@initOp(token=$OP_TOKEN)");
      expect(envSchema).not.toContain("OP_TOKEN=");
    });

    it("should create .gitignore", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, ".gitignore"))).toBe(true);
    });

    it("should create tsconfig.json extending the public instance preset", () => {
      scaffold(testDir, { recipe: "personal" });
      const path = join(testDir, "tsconfig.json");
      expect(existsSync(path)).toBe(true);
      const content = JSON.parse(readFileSync(path, "utf-8"));
      expect(content.extends).toBe("@rizom/brain/tsconfig.instance.json");
      expect(content.compilerOptions.jsx).toBe("react-jsx");
      expect(content.compilerOptions.jsxImportSource).toBe("react");
    });

    it("should not create local site/theme scaffold for headless or personal recipes", () => {
      for (const recipe of ["headless", "personal"] as const) {
        const directory = join(testDir, recipe);
        scaffold(directory, { recipe });
        expect(existsSync(join(directory, "src", "site.tsx"))).toBe(false);
        expect(existsSync(join(directory, "src", "theme.css"))).toBe(false);
      }
    });

    it("should create an inactive starter site and src/theme.css for professional", () => {
      scaffold(testDir, { recipe: "professional" });

      // src/site.tsx is always used when present, so the starter must not
      // take that name: a new brain serves the recipe's built-in site.
      expect(existsSync(join(testDir, "src", "site.tsx"))).toBe(false);
      const siteSource = readFileSync(
        join(testDir, "src", "site.example.tsx"),
        "utf-8",
      );
      expect(siteSource).toContain('from "@rizom/site"');
      expect(siteSource).toContain("defineSection");
      expect(siteSource).toContain("sectionGroup");
      expect(siteSource).toContain("defineSite");
      expect(siteSource).toContain("export default defineSite");
      expect(siteSource).toContain('className="hero"');

      const themeSource = readFileSync(
        join(testDir, "src", "theme.css"),
        "utf-8",
      );
      expect(themeSource).toContain("Palette tokens");
      expect(themeSource).toContain("Semantic tokens");
      expect(themeSource).toContain("@theme inline");
    });

    it("adds no starter site next to a site the owner already has", () => {
      mkdirSync(join(testDir, "src"), { recursive: true });
      writeFileSync(join(testDir, "src", "site.tsx"), "export default {};\n");
      scaffold(testDir, { recipe: "professional" });

      expect(existsSync(join(testDir, "src", "site.example.tsx"))).toBe(false);
      expect(readFileSync(join(testDir, "src", "site.tsx"), "utf-8")).toBe(
        "export default {};\n",
      );
    });

    it("should NOT create .env when no apiKey provided", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, ".env"))).toBe(false);
    });
  });

  describe("package.json", () => {
    it("should pin @rizom/brain to a version", () => {
      scaffold(testDir, { recipe: "personal" });
      const pkg = JSON.parse(
        readFileSync(join(testDir, "package.json"), "utf-8"),
      );
      expect(pkg.dependencies["@rizom/brain"]).toBe(cliPackage.version);
    });

    it("should pin the independent site SDK exactly", () => {
      scaffold(testDir, { recipe: "personal" });
      const generated = JSON.parse(
        readFileSync(join(testDir, "package.json"), "utf-8"),
      );
      const site = JSON.parse(
        readFileSync(join(import.meta.dir, "../../site/package.json"), "utf-8"),
      );

      expect(generated.dependencies["@rizom/site"]).toBe(site.version);
    });

    it("should depend on React and React DOM for rendering", () => {
      scaffold(testDir, { recipe: "personal" });
      const pkg = JSON.parse(
        readFileSync(join(testDir, "package.json"), "utf-8"),
      );
      // React and its DOM renderer must be pinned to the same range, and the
      // type packages must be real ranges rather than placeholders.
      expect(pkg.dependencies.react).toMatch(/^\^19\./);
      expect(pkg.dependencies["react-dom"]).toBe(pkg.dependencies.react);
      expect(pkg.devDependencies["@types/react"]).toMatch(/^\^19\./);
      expect(pkg.devDependencies["@types/react-dom"]).toMatch(/^\^19\./);
    });

    it("should set private: true", () => {
      scaffold(testDir, { recipe: "personal" });
      const pkg = JSON.parse(
        readFileSync(join(testDir, "package.json"), "utf-8"),
      );
      expect(pkg.private).toBe(true);
    });

    it("should set type: module", () => {
      scaffold(testDir, { recipe: "personal" });
      const pkg = JSON.parse(
        readFileSync(join(testDir, "package.json"), "utf-8"),
      );
      expect(pkg.type).toBe("module");
    });

    it("should derive name from the directory basename", () => {
      const childDir = join(testDir, "my-cool-brain");
      mkdirSync(childDir, { recursive: true });
      scaffold(childDir, { recipe: "personal" });
      const pkg = JSON.parse(
        readFileSync(join(childDir, "package.json"), "utf-8"),
      );
      expect(pkg.name).toBe("my-cool-brain");
    });
  });

  describe("README.md", () => {
    it.each(["personal", "professional", "team"] as const)(
      "explains first sign-in for the %s recipe",
      (recipe) => {
        scaffold(testDir, { recipe });
        const readme = readFileSync(join(testDir, "README.md"), "utf-8");
        expect(readme).toContain("bunx brain start");
        expect(readme).toContain("/setup");
        expect(readme).toContain("passkey");
        expect(readme).toContain(
          recipe === "team"
            ? "new notes start as **Shared**"
            : "new notes start as **Public**",
        );
        expect(readme).toContain(
          "imported without `visibility` default to **Public**",
        );
        expect(readme).toContain("visibility: restricted");
      },
    );

    it("directs headless users to an MCP client instead of browser setup", () => {
      scaffold(testDir, { recipe: "headless" });
      const readme = readFileSync(join(testDir, "README.md"), "utf-8");
      expect(readme).toContain("MCP client");
      expect(readme).toContain("stdio");
      expect(readme).toContain("brain start");
      expect(readme).not.toMatch(
        /\/setup|passkey|data\/auth\/|Studio|deploying/,
      );
      expect(readme).toContain("visibility: restricted");
    });

    it("should reference @rizom/brain", () => {
      scaffold(testDir, { recipe: "personal" });
      const readme = readFileSync(join(testDir, "README.md"), "utf-8");
      expect(readme).toContain("@rizom/brain");
    });
  });

  describe(".env file (when provider keys are provided)", () => {
    it("writes each provider key to .env and the models to brain.yaml", () => {
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: {
          ANTHROPIC_API_KEY: "sk-ant-test",
          OPENAI_API_KEY: "sk-proj-test",
        },
        model: "claude-sonnet-5",
        imageModel: "gemini-3-pro-image-preview",
      });

      const env = readFileSync(join(testDir, ".env"), "utf-8");
      expect(env).toContain("ANTHROPIC_API_KEY=sk-ant-test");
      expect(env).toContain("OPENAI_API_KEY=sk-proj-test");
      expect(env).not.toMatch(/^AI_API_KEY=/m);
      const brainYaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(brainYaml).toContain("model: claude-sonnet-5");
      expect(brainYaml).toContain("imageModel: gemini-3-pro-image-preview");
    });

    it("should create .env with OPENAI_API_KEY when an OpenAI key is provided", () => {
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: { OPENAI_API_KEY: "sk-test-12345" },
      });

      const envPath = join(testDir, ".env");
      expect(statSync(envPath).mode & 0o777).toBe(0o600);
      const env = readFileSync(envPath, "utf-8");
      expect(env).toContain("OPENAI_API_KEY=sk-test-12345");
    });

    it("keeps an existing .env and its permissions when keys are supplied again", () => {
      const envPath = join(testDir, ".env");
      writeFileSync(envPath, "OPENAI_API_KEY=original\n", { mode: 0o400 });
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: { OPENAI_API_KEY: "replacement" },
      });
      expect(readFileSync(envPath, "utf8")).toBe("OPENAI_API_KEY=original\n");
      expect(statSync(envPath).mode & 0o777).toBe(0o400);
    });

    it("should include GIT_SYNC_TOKEN placeholder when contentRepo is set", () => {
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: { OPENAI_API_KEY: "sk-test-12345" },
        contentRepo: "user/brain-data",
      });

      const env = readFileSync(join(testDir, ".env"), "utf-8");
      expect(env).toContain("OPENAI_API_KEY=sk-test-12345");
      expect(env).toContain("GIT_SYNC_TOKEN=");
    });

    it("should NOT include GIT_SYNC_TOKEN when contentRepo is absent", () => {
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: { OPENAI_API_KEY: "sk-test-12345" },
      });

      const env = readFileSync(join(testDir, ".env"), "utf-8");
      expect(env).not.toContain("GIT_SYNC_TOKEN");
    });

    it("should still create .env.example as a template", () => {
      scaffold(testDir, {
        recipe: "personal",
        apiKeys: { OPENAI_API_KEY: "sk-test-12345" },
      });
      expect(existsSync(join(testDir, ".env.example"))).toBe(true);
    });

    it("should NOT create deploy files by default", () => {
      scaffold(testDir, { recipe: "personal" });
      expect(existsSync(join(testDir, "config", "deploy.yml"))).toBe(false);
      expect(existsSync(join(testDir, ".kamal"))).toBe(false);
      expect(existsSync(join(testDir, ".github"))).toBe(false);
    });
  });

  describe("reconcile existing instance scaffolds", () => {
    it("should create missing base artifacts when brain.yaml already exists", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site]",
          "add: [assessment]",
          "domain: rizom.ai",
          "plugins:",
          "  mcp:",
          "    authToken: ${MCP_AUTH_TOKEN}",
          "",
        ].join("\n"),
      );

      scaffold(testDir, { recipe: "personal" });

      expect(existsSync(join(testDir, "README.md"))).toBe(true);
      expect(existsSync(join(testDir, ".env.example"))).toBe(true);
      expect(existsSync(join(testDir, ".env.schema"))).toBe(true);
      expect(existsSync(join(testDir, ".gitignore"))).toBe(true);
      expect(existsSync(join(testDir, "tsconfig.json"))).toBe(true);
      expect(existsSync(join(testDir, "package.json"))).toBe(true);

      const yaml = readFileSync(join(testDir, "brain.yaml"), "utf-8");
      expect(yaml).toContain("brain: brain");
      expect(yaml).toContain("domain: rizom.ai");
      expect(yaml).not.toContain("preset:");
    });

    it("should not overwrite existing generated artifacts by default", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site]",
          "add: [assessment]",
          "domain: rizom.ai",
          "",
        ].join("\n"),
      );
      writeFileSync(join(testDir, "README.md"), "CUSTOM README\n");

      scaffold(testDir, { recipe: "personal" });

      const readme = readFileSync(join(testDir, "README.md"), "utf-8");
      expect(readme).toBe("CUSTOM README\n");
    });

    it("should create missing deploy artifacts for an existing instance when --deploy is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site]",
          "add: [assessment]",
          "domain: rizom.ai",
          "",
        ].join("\n"),
      );

      scaffold(testDir, { recipe: "personal", deploy: true });

      expect(existsSync(join(testDir, "config", "deploy.yml"))).toBe(true);
      expect(existsSync(join(testDir, ".kamal", "hooks", "pre-deploy"))).toBe(
        true,
      );
      expect(
        existsSync(join(testDir, ".github", "workflows", "deploy.yml")),
      ).toBe(true);
      expect(
        existsSync(join(testDir, ".github", "workflows", "publish-image.yml")),
      ).toBe(true);
      expect(existsSync(join(testDir, "deploy", "Dockerfile"))).toBe(true);
      expect(existsSync(join(testDir, ".dockerignore"))).toBe(true);
    });

    it("should derive generated artifact content from existing brain.yaml", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site]",
          "add: [assessment]",
          "domain: rizom.ai",
          "",
        ].join("\n"),
      );

      scaffold(testDir, { recipe: "personal" });

      const readme = readFileSync(join(testDir, "README.md"), "utf-8");
      expect(readme).toContain("**personal** recipe");
      expect(readme).not.toContain("model");
    });

    it("should update known stale generated deploy artifacts when --deploy is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site, publishing]",
          "domain: mylittlephoney.com",
          "",
        ].join("\n"),
      );
      writeFileSync(join(testDir, ".env.example"), priorEnvExample);
      mkdirSync(join(testDir, "config"), { recursive: true });
      writeFileSync(
        join(testDir, "config", "deploy.yml"),
        legacyStandaloneDeployYml,
      );
      mkdirSync(join(testDir, "deploy"), { recursive: true });
      writeFileSync(
        join(testDir, "deploy", "Dockerfile"),
        renderDockerfile()
          .replace("curl ca-certificates git tini", "curl ca-certificates git")
          .replace('ENTRYPOINT ["/usr/bin/tini", "--"]\n', "")
          .replace(
            'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
            'CMD ["./node_modules/.bin/brain", "start"]',
          ),
      );

      scaffold(testDir, { recipe: "personal", deploy: true });

      // An .env.example from an old init version is no longer recognized.
      expect(readFileSync(join(testDir, ".env.example"), "utf-8")).toBe(
        priorEnvExample,
      );

      const deploy = readFileSync(
        join(testDir, "config", "deploy.yml"),
        "utf-8",
      );
      expect(deploy).toContain("IMAGE_REPOSITORY");
      expect(deploy).toContain("REGISTRY_USERNAME");
      expect(deploy).toContain("/opt/brain-state:/data");
      expect(deploy).toContain("/opt/brain-config:/config");
      expect(deploy).toContain("/opt/brain-dist:/app/dist");
      expect(deploy).not.toContain("ssl: true");
      expect(deploy).not.toContain(":80");
      expect(deploy).not.toContain(":81");

      const dockerfile = readFileSync(
        join(testDir, "deploy", "Dockerfile"),
        "utf-8",
      );
      expect(dockerfile).toContain("EXPOSE 8080");
      expect(dockerfile).toContain("curl ca-certificates git tini");
      expect(dockerfile).toContain('ENTRYPOINT ["/usr/bin/tini", "--"]');
      expect(dockerfile).toContain(
        'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
      );

      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "utf-8",
      );
      expect(workflow).toContain('workflows: ["Publish Image"]');
      expect(workflow).toContain(
        "VERSION: ${{ github.event.workflow_run.head_sha || github.sha }}",
      );
      expect(workflow).not.toContain("VERSION: latest");
      expect(workflow).not.toContain("SERVER_IP: ${{ secrets.SERVER_IP }}");
    });

    it("leaves a deploy.yml from the first init version as it is", () => {
      const firstDeployYml = `service: brain
image: rizom-ai/<%= ENV['BRAIN_MODEL'] %>

servers:
  web:
    hosts:
      - <%= ENV['SERVER_IP'] %>

proxy:
  ssl: true
  hosts:
    - <%= ENV['BRAIN_DOMAIN'] %>:80
    - preview.<%= ENV['BRAIN_DOMAIN'] %>:81
  app_port: 80
  healthcheck:
    path: /health

registry:
  server: ghcr.io
  username: rizom-ai
  password:
    - KAMAL_REGISTRY_PASSWORD

builder:
  arch: amd64

env:
  clear:
    NODE_ENV: production
  secret:
    - AI_API_KEY
    - GIT_SYNC_TOKEN
    - MCP_AUTH_TOKEN
    - DISCORD_BOT_TOKEN

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain-dist:/app/dist
  - /opt/brain.yaml:/app/brain.yaml
`;
      mkdirSync(join(testDir, "config"), { recursive: true });
      writeFileSync(join(testDir, "config", "deploy.yml"), firstDeployYml);

      scaffold(testDir, { recipe: "personal", deploy: true });

      expect(readFileSync(join(testDir, "config", "deploy.yml"), "utf-8")).toBe(
        firstDeployYml,
      );
    });

    it("upgrades the standalone SSH paths together without rewriting enrollment", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });
      const paths = [
        ".github/workflows/deploy.yml",
        ".kamal/hooks/pre-deploy",
        "config/deploy.yml",
        "deploy/scripts/create-predeploy-backup.ts",
      ];
      const pin = join(testDir, "deploy/hosts");
      mkdirSync(pin, { recursive: true });
      writeFileSync(join(pin, "test.json"), "operator-owned");
      for (const path of paths)
        writeFileSync(join(testDir, path), "old scaffold");
      scaffold(testDir, { recipe: "personal", deploy: true, regen: true });
      for (const path of paths) {
        const source = readFileSync(join(testDir, path), "utf8");
        expect(source).toContain("BRAIN_SSH_CONFIG");
        expect(source).not.toMatch(
          /StrictHostKeyChecking[= ]no|ssh-keyscan|KnownHostsFile[= ]\/dev\/null/,
        );
      }
      expect(readFileSync(join(pin, "test.json"), "utf8")).toBe(
        "operator-owned",
      );
    });

    it("should reconcile prior generated deploy scripts when --deploy is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site, publishing]",
          "domain: mylittlephoney.com",
          "",
        ].join("\n"),
      );

      scaffold(testDir, { recipe: "personal", deploy: true });

      const watchdogPath = join(
        testDir,
        "deploy",
        "scripts",
        "install-health-watchdog.ts",
      );
      const helpersPath = join(testDir, "deploy", "scripts", "helpers.ts");
      const canonicalWatchdog = readFileSync(watchdogPath, "utf-8");
      const canonicalHelpers = readFileSync(helpersPath, "utf-8");

      // The pre-alpha.260 installer: no ownership-label constants, generic
      // service-label selection.
      const preLabelWatchdog = canonicalWatchdog
        .replace(/export const BRAIN_WATCHDOG_LABEL[^]*?\n\n/, "")
        .replace(
          "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
          "--filter label=service",
        );
      expect(preLabelWatchdog).toContain("--filter label=service");
      writeFileSync(watchdogPath, preLabelWatchdog);
      writeFileSync(
        helpersPath,
        `${canonicalHelpers}\n// prior generated vintage\n`,
      );

      const customScript = '#!/usr/bin/env bun\nconsole.log("custom");\n';
      const dnsPath = join(testDir, "deploy", "scripts", "update-dns.ts");
      writeFileSync(dnsPath, customScript);

      scaffold(testDir, { recipe: "personal", deploy: true });

      expect(readFileSync(watchdogPath, "utf-8")).toBe(canonicalWatchdog);
      expect(readFileSync(helpersPath, "utf-8")).toBe(canonicalHelpers);
      expect(readFileSync(dnsPath, "utf-8")).toBe(customScript);
    });

    it("should reconcile stale standalone deploy mounts when --deploy is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site, publishing]",
          "domain: mylittlephoney.com",
          "",
        ].join("\n"),
      );
      mkdirSync(join(testDir, "config"), { recursive: true });
      writeFileSync(
        join(testDir, "config", "deploy.yml"),
        staleStandaloneDeployYml,
      );

      scaffold(testDir, { recipe: "personal", deploy: true });

      const deploy = readFileSync(
        join(testDir, "config", "deploy.yml"),
        "utf-8",
      );
      expect(deploy).toContain("/opt/brain-state:/data");
      expect(deploy).toContain("/opt/brain-config:/config");
      expect(deploy).toContain("/opt/brain-dist:/app/dist");
      expect(deploy).toContain("/opt/brain-data:/app/brain-data");
      expect(deploy).toContain("/opt/brain.yaml:/app/brain.yaml");
    });

    it("should preserve custom deploy artifacts when --deploy is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site, publishing]",
          "domain: custom.example.com",
          "",
        ].join("\n"),
      );
      const customEnvExample = "AI_API_KEY=\nCUSTOM_ONLY=1\n";
      const customDeployYml = "service: custom\nimage: custom/image\n";
      const customDockerfile = "FROM scratch\n";
      const customWorkflow = "name: Custom Deploy\n";
      const customPublishWorkflow = "name: Custom Publish\n";
      writeFileSync(join(testDir, ".env.example"), customEnvExample);
      mkdirSync(join(testDir, "config"), { recursive: true });
      writeFileSync(join(testDir, "config", "deploy.yml"), customDeployYml);
      mkdirSync(join(testDir, "deploy"), { recursive: true });
      writeFileSync(join(testDir, "deploy", "Dockerfile"), customDockerfile);
      mkdirSync(join(testDir, ".github", "workflows"), { recursive: true });
      writeFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        customWorkflow,
      );
      writeFileSync(
        join(testDir, ".github", "workflows", "publish-image.yml"),
        customPublishWorkflow,
      );

      scaffold(testDir, { recipe: "personal", deploy: true });

      expect(readFileSync(join(testDir, ".env.example"), "utf-8")).toBe(
        customEnvExample,
      );
      expect(readFileSync(join(testDir, "config", "deploy.yml"), "utf-8")).toBe(
        customDeployYml,
      );
      expect(readFileSync(join(testDir, "deploy", "Dockerfile"), "utf-8")).toBe(
        customDockerfile,
      );
      expect(
        readFileSync(
          join(testDir, ".github", "workflows", "deploy.yml"),
          "utf-8",
        ),
      ).toBe(customWorkflow);
      expect(
        readFileSync(
          join(testDir, ".github", "workflows", "publish-image.yml"),
          "utf-8",
        ),
      ).toBe(customPublishWorkflow);
    });

    it("should regenerate deploy scaffolding when --deploy --regen is used", () => {
      writeFileSync(
        join(testDir, "brain.yaml"),
        [
          "brain: brain",
          "bundleContract: capability-bundles-v1",
          "bundles: [core, site, publishing]",
          "domain: custom.example.com",
          "",
        ].join("\n"),
      );
      writeFileSync(
        join(testDir, ".env.schema"),
        [
          "# @required @sensitive",
          "AI_API_KEY=",
          "# @required @sensitive",
          "EXTRA_SECRET=",
          "# @required @sensitive",
          "KAMAL_SSH_PRIVATE_KEY=",
          "# @required @sensitive",
          "KAMAL_REGISTRY_PASSWORD=",
          "# @required @sensitive",
          "CF_API_TOKEN=",
          "# @required",
          "CF_ZONE_ID=",
          "# @required @sensitive",
          "CERTIFICATE_PEM=",
          "# @required @sensitive",
          "PRIVATE_KEY_PEM=",
          "# @required @sensitive",
          "HCLOUD_TOKEN=",
          "# @required",
          "HCLOUD_SSH_KEY_NAME=",
          "# @required",
          "HCLOUD_SERVER_TYPE=",
          "# @required",
          "HCLOUD_LOCATION=",
          "",
        ].join("\n"),
      );
      mkdirSync(join(testDir, "config"), { recursive: true });
      writeFileSync(
        join(testDir, "config", "deploy.yml"),
        "service: custom\nimage: custom/image\n",
      );
      mkdirSync(join(testDir, ".github", "workflows"), { recursive: true });
      writeFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "name: Custom Deploy\n",
      );
      mkdirSync(join(testDir, "deploy", "scripts"), { recursive: true });
      writeFileSync(
        join(testDir, "deploy", "scripts", "helpers.ts"),
        "export const custom = true;\n",
      );
      writeFileSync(
        join(testDir, "deploy", "scripts", "provision-server.ts"),
        "console.log('custom');\n",
      );

      scaffold(testDir, { recipe: "personal", deploy: true, regen: true });

      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "utf-8",
      );
      expect(workflow).toContain("name: Deploy");
      expect(workflow).toContain("EXTRA_SECRET: ${{ secrets.EXTRA_SECRET }}");

      const deployYml = readFileSync(
        join(testDir, "config", "deploy.yml"),
        "utf-8",
      );
      expect(deployYml).toContain("IMAGE_REPOSITORY");
      expect(deployYml).not.toContain("service: custom");

      const helperScript = readFileSync(
        join(testDir, "deploy", "scripts", "helpers.ts"),
        "utf-8",
      );
      expect(helperScript).toContain('from "@rizom/brain/deploy"');
      expect(helperScript).not.toContain("custom = true");

      const provisionServerScript = readFileSync(
        join(testDir, "deploy", "scripts", "provision-server.ts"),
        "utf-8",
      );
      expect(provisionServerScript).toContain(
        'const token = requireEnv("HCLOUD_TOKEN")',
      );
      expect(provisionServerScript).not.toContain("console.log('custom')");

      expect(readFileSync(join(testDir, ".env.schema"), "utf-8")).toContain(
        "EXTRA_SECRET=",
      );
    });
  });

  describe("deploy scaffold (--deploy flag)", () => {
    it("should create config/deploy.yml when deploy is true", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });

      const deploy = readFileSync(
        join(testDir, "config", "deploy.yml"),
        "utf-8",
      );
      expect(deploy).toContain("IMAGE_REPOSITORY");
      expect(deploy).toContain("REGISTRY_USERNAME");
      expect(deploy).not.toContain("rizom-ai/<%= ENV['BRAIN_MODEL'] %>");
      expect(deploy).not.toContain("username: rizom-ai");
      expect(deploy).toContain("BRAIN_DOMAIN");
      expect(deploy).toContain("proxy:");
      expect(deploy).toContain("certificate_pem: CERTIFICATE_PEM");
      expect(deploy).toContain("private_key_pem: PRIVATE_KEY_PEM");
      expect(deploy).toContain("- <%= ENV['BRAIN_DOMAIN'] %>");
      expect(deploy).toContain("- <%= ENV['WWW_DOMAIN'] %>");
      expect(deploy).toContain("- <%= ENV['PREVIEW_DOMAIN'] %>");
      expect(deploy).not.toContain(":80");
      expect(deploy).not.toContain(":81");
      expect(deploy).toContain("healthcheck:");
      expect(deploy).toContain("path: /health/ready");
      expect(deploy).not.toMatch(/^healthcheck:/m);
      expect(deploy).toContain("builder:");
      expect(deploy).toContain("arch: amd64");
      expect(deploy).toContain("- ATPROTO_APP_PASSWORD");
      expect(deploy).not.toContain("- ATPROTO_IDENTIFIER");
      expect(deploy).toContain("- MAIL_TO");
      expect(deploy).toContain("- MAIL_API_KEY");
      expect(deploy).toContain("- MAIL_FROM");
    });

    it("keeps Git, env files and local state out of the image build context", () => {
      scaffold(testDir, { recipe: "professional", deploy: true });
      const local = {
        "bun.lock": "{}\n",
        ".git/config": "[http]\n\textraheader = AUTHORIZATION: basic token\n",
        ".env": "OPENAI_API_KEY=sk-local\n",
        ".env.local": "HCLOUD_TOKEN=local\n",
        ".kamal/secrets": 'KAMAL_REGISTRY_PASSWORD="local"\n',
        "node_modules/left-pad/index.js": "\n",
        "data/brain.db": "",
        "brain-data/note.md": "\n",
        "cache/page.html": "\n",
        "dist/index.html": "\n",
        "brain.log": "\n",
        "origin.key": "key\n",
        "origin.pem": "cert\n",
      };
      for (const [path, content] of Object.entries(local)) {
        mkdirSync(join(testDir, path, ".."), { recursive: true });
        writeFileSync(join(testDir, path), content);
      }

      const context = dockerBuildContext(testDir);

      for (const needed of [
        "package.json",
        "bun.lock",
        "brain.yaml",
        "tsconfig.json",
        "src/site.example.tsx",
        "src/theme.css",
        ".env.schema",
        ".env.example",
      ]) {
        expect(context).toContain(needed);
      }
      expect(context.some((path) => path.startsWith("seed-content/"))).toBe(
        true,
      );
      for (const kept of [
        ...Object.keys(local).filter((p) => p !== "bun.lock"),
      ]) {
        expect(context).not.toContain(kept);
      }
      expect(
        context.filter((path) =>
          /^(\.git|\.github|\.kamal|node_modules|data|brain-data|cache|dist)\//.test(
            path,
          ),
        ),
      ).toEqual([]);
    });

    it("should create pre-deploy hook when deploy is true", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });

      const hook = readFileSync(
        join(testDir, ".kamal", "hooks", "pre-deploy"),
        "utf-8",
      );
      expect(hook).toContain("brain.yaml");
      expect(hook).toContain("scp");
      expect(hook).toContain('YAML.load_file("config/deploy.yml")');
      expect(hook).toContain('dig("ssh", "user") || "root"');
      expect(hook).toContain('scp -F "${BRAIN_SSH_CONFIG:?');
      expect(hook).not.toContain("/dev/null");
      expect(hook).not.toContain("deploy@");
    });

    it("should create deploy workflow when deploy is true", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });

      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "utf-8",
      );
      expect(workflow).toContain('workflows: ["Publish Image"]');
      expect(workflow).toContain("workflow_dispatch:");
      expect(workflow).toContain(
        "ref: ${{ github.event.workflow_run.head_sha || github.sha }}",
      );
      expect(workflow).toContain("uses: oven-sh/setup-bun@v2");
      expect(workflow).toContain("run: ./scripts/extract-brain-config.rb");
      expect(workflow).toContain(
        "INSTANCE_NAME: ${{ github.event.repository.name }}",
      );
      expect(workflow).not.toContain("grep '^brain:' brain.yaml");
      expect(workflow).not.toContain("grep '^domain:' brain.yaml");
      expect(workflow).toContain("Validate env via varlock");
      expect(workflow).toContain("Load env via varlock");
      expect(workflow).toContain("bunx varlock@1.1.0 load --path .env.schema");
      expect(workflow).toContain(
        "bunx varlock@1.1.0 load --path .env.schema --format json --compact",
      );
      expect(workflow).toContain("for attempt in 1 2 3");
      expect(workflow).toContain("sleep 5");
      expect(workflow).toContain("::add-mask::");
      expect(workflow).toContain("escapeWorkflowCommand");
      expect(workflow).toContain("appendEnv(key, value)");
      expect(workflow).toContain("key + '<<' + delimiter");
      expect(workflow).not.toContain("npx -y varlock");
      expect(workflow).not.toContain("--show-all");
      expect(workflow).not.toContain("secrets.OP_TOKEN");
      expect(workflow).toContain("secrets.OPENAI_API_KEY");
      expect(workflow).toContain("secrets.ANTHROPIC_API_KEY");
      expect(workflow).toContain("secrets.GOOGLE_GENERATIVE_AI_API_KEY");
      expect(workflow).not.toContain("secrets.AI_API_KEY");
      expect(workflow).toContain("secrets.GIT_SYNC_TOKEN");
      expect(workflow).not.toContain("secrets.MCP_AUTH_TOKEN");
      expect(workflow).toContain("KAMAL_SSH_PRIVATE_KEY");
      expect(workflow).toContain("HCLOUD_SERVER_TYPE");
      expect(workflow).toContain("HCLOUD_LOCATION");
      expect(workflow).toContain(".kamal/secrets");
      expect(workflow).not.toContain("provision-server.ts");
      const provision = readFileSync(
        join(testDir, ".github/workflows/provision.yml"),
        "utf8",
      );
      expect(provision).toContain("workflow_dispatch:");
      expect(provision).not.toContain("workflow_run:");
      expect(provision).toContain("bun deploy/scripts/provision-server.ts");
      expect(workflow).toContain("bun deploy/scripts/update-dns.ts");
      expect(workflow).toContain(
        'BRAIN_DOMAIN="$WWW_DOMAIN" bun deploy/scripts/update-dns.ts',
      );
      expect(workflow).toContain(
        'BRAIN_DOMAIN="$PREVIEW_DOMAIN" bun deploy/scripts/update-dns.ts',
      );
      expect(workflow).not.toContain("<<EOF");
      expect(workflow).not.toContain(
        "printf '%s\\n' \"$KAMAL_SSH_PRIVATE_KEY\"",
      );
      expect(workflow).toContain("Verify enrolled server");
      expect(workflow).toContain("Update Cloudflare DNS");
      expect(workflow).toContain("steps.provision.outputs.server_ip");
      const verify = workflow.indexOf(
        "bun deploy/scripts/verify-host.ts --refresh-firewall",
      );
      expect(verify).toBeGreaterThan(0);
      expect(verify).toBeLessThan(workflow.indexOf("Update Cloudflare DNS"));
      expect(workflow).toMatch(
        /- name: Update Cloudflare DNS\n\s+env:\n\s+SERVER_IP: \$\{\{ steps\.provision\.outputs\.server_ip \}\}\n\s+run:/,
      );
      expect(workflow).toContain('gem "kamal", "2.12.0"');
      expect(workflow).toContain('gem "net-ssh", "7.3.10"');
      expect(workflow).toContain('ssh -F "$BRAIN_SSH_CONFIG"');
      expect(workflow).toContain(
        "failure() && steps.provision.outcome == 'success'",
      );
      expect(workflow).not.toMatch(/StrictHostKeyChecking[= ]no|ssh-keyscan/);
      expect(workflow).toContain("Validate SSH key");
      expect(workflow).toContain(
        "ssh-keygen -y -f ~/.ssh/id_ed25519 >/dev/null",
      );
      expect(workflow).toContain("Create verified predeploy backup");
      expect(workflow).toContain(
        "bun deploy/scripts/create-predeploy-backup.ts",
      );
      expect(workflow).toContain(
        "TARGET_HANDLE: ${{ github.event.repository.name }}",
      );
      expect(workflow).toContain(
        "TARGET_VERSION: ${{ github.event.workflow_run.head_sha || github.sha }}",
      );
      expect(workflow).toContain("SERVICE_NAME: brain");
      expect(workflow).toContain("if: ${{ inputs.release_stale_lock }}");
      expect(workflow).not.toContain("kamal lock release || true");
      const backupIndex = workflow.indexOf(
        "bun deploy/scripts/create-predeploy-backup.ts",
      );
      const lockIndex = workflow.indexOf("bundle exec kamal lock release");
      const deployIndex = workflow.indexOf("kamal setup --skip-push");
      const watchdogIndex = workflow.indexOf(
        "bun deploy/scripts/install-health-watchdog.ts",
      );
      expect(backupIndex).toBeGreaterThan(-1);
      expect(lockIndex).toBeGreaterThan(backupIndex);
      expect(deployIndex).toBeGreaterThan(lockIndex);
      expect(workflow).toContain("Install container health watchdog");
      expect(watchdogIndex).toBeGreaterThan(deployIndex);
      expect(workflow).toContain("PREVIEW_DOMAIN: ${{ env.PREVIEW_DOMAIN }}");
      expect(workflow).toContain(
        "VERSION: ${{ github.event.workflow_run.head_sha || github.sha }}",
      );
      expect(workflow).not.toContain("VERSION: latest");
      expect(workflow).toContain("Verify origin TLS");
      expect(workflow).toContain("Dump remote proxy diagnostics");
      expect(workflow).toContain("docker logs kamal-proxy --tail 200");
      expect(workflow).not.toContain("--resolve");
      expect(workflow).toContain('"https://$BRAIN_DOMAIN/health/live"');
      expect(workflow).toContain('check "https://$PREVIEW_DOMAIN/"');

      const script = readFileSync(
        join(testDir, "scripts", "extract-brain-config.rb"),
        "utf-8",
      );
      expect(script).toContain('require "yaml"');
      expect(script).toContain('YAML.load_file("brain.yaml")');
      expect(script).toContain('ENV["GITHUB_ENV"]');
      expect(script).toContain('ENV["GITHUB_REPOSITORY_OWNER"]');
      expect(script).toContain('ENV["GITHUB_REPOSITORY"]');
      expect(script).toContain('preview_domain = "preview.#{brain_domain}"');
      expect(script).not.toContain("preview_domain = if labels.length >= 3");
      expect(script).not.toContain(
        'labels.dup.tap { |parts| parts[0] = "#{parts[0]}-preview" }.join(".")',
      );
      expect(script).toContain('file.puts("PREVIEW_DOMAIN=#{preview_domain}")');
      expect(script).toContain('file.puts("WWW_DOMAIN=#{www_domain}")');
      expect(script).toContain("INSTANCE_NAME");

      expect(existsSync(join(testDir, "deploy", "scripts", "helpers.ts"))).toBe(
        true,
      );
      for (const script of [
        "create-predeploy-backup.ts",
        "predeploy-backup-capture.ts",
        "predeploy-backup-remote-steps.ts",
        "predeploy-backup-report.ts",
      ]) {
        expect(existsSync(join(testDir, "deploy", "scripts", script))).toBe(
          true,
        );
      }
      expect(
        existsSync(
          join(testDir, "deploy", "scripts", "install-health-watchdog.ts"),
        ),
      ).toBe(true);
      expect(
        existsSync(join(testDir, "deploy", "scripts", "provision-server.ts")),
      ).toBe(true);
      expect(
        existsSync(join(testDir, "deploy", "scripts", "update-dns.ts")),
      ).toBe(true);
      expect(
        existsSync(join(testDir, "deploy", "scripts", "write-ssh-key.ts")),
      ).toBe(true);
    });

    it("resolves the generated predeploy backup and its standalone capture program", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });
      const env = { PATH: process.env["PATH"] ?? "" };

      const backup = Bun.spawnSync(
        [process.execPath, "deploy/scripts/create-predeploy-backup.ts"],
        { cwd: testDir, env, stdout: "pipe", stderr: "pipe" },
      );
      expect(backup.exitCode).not.toBe(0);
      expect(backup.stderr.toString()).toContain(
        "SERVER_IP contains unsupported characters",
      );

      // The container receives only the capture program's source on stdin.
      const capture = Bun.spawnSync(
        [process.execPath, "run", "-", "--capture"],
        {
          cwd: tmpdir(),
          env,
          stdin: Buffer.from(
            readFileSync(
              join(testDir, "deploy", "scripts", "predeploy-backup-capture.ts"),
            ),
          ),
          stdout: "pipe",
          stderr: "pipe",
        },
      );
      expect(capture.exitCode).not.toBe(0);
      expect(capture.stderr.toString()).toContain("Missing BACKUP_DIR");
    });

    it("should map every generated env schema key into the deploy workflow", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });

      const envSchema = readFileSync(join(testDir, ".env.schema"), "utf-8");
      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "utf-8",
      );
      const envNames = (envSchema.match(/^([A-Z][A-Z0-9_]*)=/gm) ?? []).map(
        (line) => line.slice(0, -1),
      );

      for (const name of envNames) {
        expect(workflow).toContain(name + ": ${{ secrets." + name + " }}");
      }
    });

    it("should map only the Bitwarden bootstrap token for Bitwarden-backed schemas", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });
      writeFileSync(
        join(testDir, ".env.schema"),
        `# @plugin(@varlock/bitwarden-plugin@1.0.0)
# @initBitwarden(accessToken=$BWS_ACCESS_TOKEN)
# @defaultRequired=false @defaultSensitive=false
# ----------

# @required @sensitive @type=bitwardenAccessToken
BWS_ACCESS_TOKEN=

# @required @sensitive
AI_API_KEY=bitwarden("secret-id")

# @required @sensitive
GIT_SYNC_TOKEN=bitwarden("secret-id")
`,
      );

      scaffold(testDir, { recipe: "personal", deploy: true, regen: true });

      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "deploy.yml"),
        "utf-8",
      );
      expect(workflow).toContain(
        "BWS_ACCESS_TOKEN: ${{ secrets.BWS_ACCESS_TOKEN }}",
      );
      expect(workflow).toContain(
        'const bootstrapSecrets = new Set(["BWS_ACCESS_TOKEN"]);',
      );
      expect(workflow).toContain("bootstrapSecrets.has(key)");
      expect(workflow).not.toContain("AI_API_KEY: ${{ secrets.AI_API_KEY }}");
      expect(workflow).not.toContain(
        "GIT_SYNC_TOKEN: ${{ secrets.GIT_SYNC_TOKEN }}",
      );
    });

    it("should create publish workflow when deploy is true", () => {
      scaffold(testDir, { recipe: "personal", deploy: true });

      const workflow = readFileSync(
        join(testDir, ".github", "workflows", "publish-image.yml"),
        "utf-8",
      );
      expect(workflow).toContain("name: Publish Image");
      expect(workflow).toContain(
        "ghcr.io/${{ github.repository_owner }}/${{ github.event.repository.name }}",
      );
      expect(workflow).toContain("type=raw,value=latest");
      expect(workflow).toContain("type=raw,value=${{ github.sha }}");
      expect(workflow).toContain("service=brain");
      expect(workflow).toContain("file: deploy/Dockerfile");
      expect(workflow).toContain("target: standalone");
    });

    it("should produce same config/deploy.yml regardless of model", () => {
      const dir1 = join(testDir, "a");
      const dir2 = join(testDir, "b");
      mkdirSync(dir1, { recursive: true });
      mkdirSync(dir2, { recursive: true });

      scaffold(dir1, { recipe: "personal", deploy: true });
      scaffold(dir2, {
        recipe: "team",
        domain: "custom.example.com",
        deploy: true,
      });

      const deploy1 = readFileSync(join(dir1, "config", "deploy.yml"), "utf-8");
      const deploy2 = readFileSync(join(dir2, "config", "deploy.yml"), "utf-8");
      expect(deploy1).toBe(deploy2);
    });
  });

  describe(".gitignore", () => {
    it("should exclude .env and node_modules", () => {
      scaffold(testDir, { recipe: "personal" });

      const gitignore = readFileSync(join(testDir, ".gitignore"), "utf-8");
      expect(gitignore).toContain(".env");
      expect(gitignore).toContain("node_modules");
    });

    it("should preserve env templates and schemas as tracked files", () => {
      scaffold(testDir, { recipe: "personal" });
      const gitignore = readFileSync(join(testDir, ".gitignore"), "utf-8");
      expect(gitignore).toContain("!.env.example");
      expect(gitignore).toContain("!.env.schema");
    });

    it("should exclude runtime artifacts (brain.log, brain-data, cache, data, dist, origin certs)", () => {
      scaffold(testDir, { recipe: "personal" });
      const gitignore = readFileSync(join(testDir, ".gitignore"), "utf-8");
      expect(gitignore).toContain("brain.log");
      expect(gitignore).toContain("brain-data/");
      expect(gitignore).toContain("cache/");
      expect(gitignore).toContain("data/");
      expect(gitignore).toContain("dist/");
      expect(gitignore).toContain("origin.pem");
      expect(gitignore).toContain("origin.key");
      expect(gitignore).toContain("origin.csr");
    });
  });
});
