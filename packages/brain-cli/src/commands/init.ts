import {
  mkdirSync,
  writeFileSync,
  chmodSync,
  existsSync,
  readFileSync,
  cpSync,
} from "fs";
import { basename, dirname, join, resolve as pathResolve } from "path";
import { fileURLToPath } from "url";
import { stringify } from "yaml";
import pkg from "../../package.json" with { type: "json" };
import sitePkg from "../../../site/package.json" with { type: "json" };
import {
  isGeneratedCopy,
  renderDeployWorkflow,
  renderDockerfile,
  renderDockerignore,
  renderExtractBrainConfigScript,
  renderKamalDeploy,
  renderPreDeployHook,
  isGeneratedWorkflow,
  renderProvisionWorkflow,
  renderPublishImageWorkflow,
  type DeployScriptName,
} from "@brains/deploy-support";
import { parseEnvSchema } from "@brains/deploy-support";
import {
  resolveBrainPackageName,
  resolveHostDefaults,
} from "@brains/app/instance-overrides";
import { parseBrainYaml } from "../lib/brain-yaml";
import {
  BITWARDEN_BOOTSTRAP_TOKEN_NAMES,
  buildInstanceEnvSchema,
  hasBitwardenPlugin,
} from "../lib/env-schema";
import { expandBrainRecipe, type BrainRecipeName } from "../lib/brain-recipes";
import { canonicalBundles } from "../model/canonical-bundles";

/**
 * Pinned versions written into scaffolded package.json files.
 *
 * `@rizom/brain` is pinned to the same version as the CLI doing the
 * scaffolding — a brain instance is always paired with the framework
 * version it was generated from. `@rizom/site` is independently versioned
 * and pinned exactly to the SDK compiled with this CLI. React and React DOM
 * remain on the matching JSX and server-renderer range.
 */
const RIZOM_BRAIN_VERSION = pkg.version;
const RIZOM_SITE_VERSION = sitePkg.version;
const REACT_VERSION = "^19.2.7";

export interface ScaffoldOptions {
  recipe: BrainRecipeName;
  domain?: string | undefined;
  contentRepo?: string | undefined;
  backend?: string | undefined;
  deploy?: boolean | undefined;
  /**
   * With `deploy`, rewrite every generated deploy file — including
   * `config/deploy.yml` — from the current templates and `.env.schema`,
   * instead of only creating missing ones. `brain.yaml`, `.env.schema`, and
   * the other instance files are kept.
   */
  regen?: boolean | undefined;
  /**
   * Provider keys by env var (e.g. `OPENAI_API_KEY`). If provided, scaffold
   * writes them to a real `.env` file so the brain can boot immediately after
   * init. `.env.example` is still written as a template for collaborators.
   */
  apiKeys?: Record<string, string> | undefined;
  /** Chat model written to brain.yaml; the definition default when unset. */
  model?: string | undefined;
  /** Image model written to brain.yaml; the runtime default when unset. */
  imageModel?: string | undefined;
}

export interface ScaffoldResult {
  /** Instance-relative deploy files left as they are, though they differ. */
  keptDeployFiles: string[];
}

/**
 * Scaffold a new brain instance directory.
 *
 * Base scaffold (default personal recipe): brain.yaml + package.json + README.md +
 *   .env.example + .gitignore + tsconfig.json
 * Full scaffold (`brain init <dir> --deploy`): adds config/deploy.yml, Kamal hooks, CI workflow
 *
 * Idempotent: on an existing directory, only missing conventional
 * artifacts are created. Existing `brain.yaml` is treated as the
 * canonical source of truth for selection/domain.
 *
 * The scaffolded shape is a real package: it has its own `package.json`
 * with `@rizom/brain`, React, and React DOM as deps so `bun install && bunx brain
 * start` works from the new dir. Recipes with an active website surface
 * also ship `src/site.example.tsx` and `src/theme.css` as editable starting
 * points while the brain serves the recipe's built-in site. The local theme
 * scaffold layers on top of the active base theme automatically; the site
 * starter does nothing until the operator renames it to `src/site.tsx`,
 * which the runtime always uses when present.
 *
 * The `tsconfig.json` extends the public `@rizom/brain` instance config
 * so standalone apps share the same JSX/runtime authoring contract.
 *
 * With `deploy` on an existing directory, a deploy file is rewritten only when
 * it is a copy an earlier version generated, or with `regen`. Any other copy
 * that differs may hold the operator's edits: it stays, and is returned.
 */
export function scaffold(
  dir: string,
  options: ScaffoldOptions,
): ScaffoldResult {
  const existing = existsSync(join(dir, "brain.yaml"))
    ? parseBrainYaml(dir)
    : undefined;
  const recipe = options.recipe;
  const domain = existing?.domain ?? options.domain?.trim();

  writeBrainYaml(dir, recipe, domain, options);
  writeRecipeSeedContent(dir, recipe);
  writePackageJson(dir);
  writeReadme(dir, recipe);
  writeEnvExample(dir, options.contentRepo);
  writeGitignore(dir);
  writeTsConfig(dir);
  if (shouldScaffoldLocalSiteTheme(recipe)) {
    writeSiteSource(dir);
    writeThemeCss(dir);
  }
  writeEnvSchema(dir, recipe, options.backend);

  // Real .env only when keys were supplied (interactive prompt or key flags)
  if (options.apiKeys && Object.keys(options.apiKeys).length > 0) {
    writeEnv(dir, options.apiKeys, options.contentRepo);
  }

  // Deploy files only with --deploy
  if (!options.deploy) return { keptDeployFiles: [] };
  const keptDeployFiles = renderDeployFiles(dir)
    .filter((file) => writeDeployFile(dir, file, options.regen) === "kept")
    .map((file) => file.path);
  return { keptDeployFiles };
}

/**
 * Why `--deploy` cannot work for this brain, or undefined when it can.
 *
 * A deployed container is reached over HTTP: Kamal routes to it and waits
 * for `/health/ready`. A brain whose bundles start no HTTP listener serves
 * MCP over stdio and exits when stdin closes, so its container would restart
 * forever. An existing `brain.yaml` decides; otherwise the recipe does. A
 * brain package other than the canonical model decides its own listeners,
 * which init cannot see.
 */
export function deployRefusal(
  dir: string,
  recipe: BrainRecipeName,
): string | undefined {
  const config = existsSync(join(dir, "brain.yaml"))
    ? parseBrainYaml(dir)
    : { brain: "brain", ...expandBrainRecipe(recipe) };
  if (resolveBrainPackageName(config.brain) !== "@rizom/brain/model") {
    return undefined;
  }
  if (resolveHostDefaults({ bundles: canonicalBundles }, config).httpEnabled) {
    return undefined;
  }
  const bundles = (config.bundles ?? []).join(", ") || "none";
  return [
    `This brain cannot be deployed: its bundles (${bundles}) start no HTTP listener, so it serves MCP over stdio and exits as soon as stdin closes.`,
    "In a container it would restart forever and never pass Kamal's /health/ready check.",
    "To deploy, choose --recipe personal (or professional or team), or add the web bundle to brain.yaml. Run a headless brain locally, without --deploy.",
  ].join("\n");
}

/**
 * Write a file as part of the scaffold. Skips when the file already
 * exists so `scaffold()` is idempotent across repeated runs. Uses the
 * O_EXCL "wx" flag so the existence check and the create are atomic
 * — no TOCTOU window where another process could race in.
 */
function writeScaffoldFile(
  path: string,
  content: string,
  options: { mode?: number } = {},
): void {
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, content, {
      flag: "wx",
      mode: options.mode ?? 0o666,
    });
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "EEXIST") {
      return;
    }
    throw err;
  }
}

/** A deploy file as this version generates it. */
interface DeployFile {
  /** Relative to the instance directory. */
  path: string;
  content: string;
  executable?: boolean;
  /** Passes the secrets this brain's .env.schema names. */
  passesSecrets?: boolean;
}

function writeDeployFile(
  dir: string,
  file: DeployFile,
  regen = false,
): "written" | "current" | "kept" {
  const path = join(dir, file.path);
  mkdirSync(dirname(path), { recursive: true });

  if (!regen && existsSync(path)) {
    const current = readFileSync(path, "utf-8");
    if (current === file.content) return "current";
    const isEarlierVersion = file.passesSecrets
      ? isGeneratedWorkflow(file.path, current, file.content)
      : isGeneratedCopy(file.path, current);
    if (!isEarlierVersion) return "kept";
  }

  writeFileSync(path, file.content);
  if (file.executable) chmodSync(path, 0o755);
  return "written";
}

function shouldScaffoldLocalSiteTheme(recipe: BrainRecipeName): boolean {
  return expandBrainRecipe(recipe).site !== undefined;
}

/**
 * Whether the recipe's brain.yaml lets the owner manage connections, models
 * and automation in Studio. Those settings are sealed with
 * BRAIN_ENCRYPTION_KEY; without it they stay read-only.
 */
function enablesStudioSettings(recipe: BrainRecipeName): boolean {
  return recipe !== "headless";
}

function writeBrainYaml(
  dir: string,
  recipe: BrainRecipeName,
  domain: string | undefined,
  options: Pick<ScaffoldOptions, "contentRepo" | "model" | "imageModel">,
): void {
  const { contentRepo, model, imageModel } = options;
  const expansion = expandBrainRecipe(recipe);
  const plugins: Record<string, Record<string, unknown>> = {
    ...(expansion.plugins ?? {}),
  };

  // First-passkey setup and invitation email. Every MAIL_* reference
  // may stay unset: the brain then logs the setup link and offers manual
  // invitation links instead. Once MAIL_API_KEY is set, the env schema
  // requires MAIL_TO and MAIL_FROM too.
  if (enablesStudioSettings(recipe)) {
    plugins["chat"] = { ownerDiscord: true, ownerSlack: true };
    for (const id of ["topics", "faq", "conversation-memory"]) {
      plugins[id] = { ...plugins[id], ownerAutomation: "enabled" };
    }
    if (expansion.bundles?.includes("publishing")) {
      plugins["newsletter"] = { ...plugins["newsletter"], ownerDelivery: true };
      plugins["content-pipeline"] = {
        ...plugins["content-pipeline"],
        ownerSchedule: true,
      };
    }
    plugins["auth-service"] = { setupEmail: "${MAIL_TO}" };
    plugins["notifications"] = {
      defaultRecipient: { type: "email", address: "${MAIL_TO}" },
    };
    plugins["email"] = {
      ownerResend: true,
      ownerLettermint: true,
      transport: "resend",
      apiKey: "${MAIL_API_KEY}",
      from: "${MAIL_FROM}",
    };
  }

  if (contentRepo) {
    plugins["directory-sync"] = {
      ...(plugins["directory-sync"] ?? {}),
      git: {
        repo: contentRepo.replace("github:", ""),
        authToken: "${GIT_SYNC_TOKEN}",
      },
    };
  }

  const content = stringify(
    {
      brain: "brain",
      bundleContract: expansion.bundleContract,
      ...(expansion.anchor ? { anchor: expansion.anchor } : {}),
      ...(expansion.kind ? { kind: expansion.kind } : {}),
      ...(domain ? { domain } : {}),
      ...(model ? { model } : {}),
      ...(imageModel ? { imageModel } : {}),
      ...(enablesStudioSettings(recipe) && {
        ownerModels: {
          allowRestart: true,
          model: ["openai:*", "anthropic:*", "google:*", "local:*"],
          embeddingModel: ["openai:*", "local:*"],
          reasoningEffort: ["low", "medium", "high"],
          imageModel: ["openai:*", "google:*"],
        },
      }),
      bundles: expansion.bundles,
      ...(expansion.add ? { add: expansion.add } : {}),
      ...(expansion.remove ? { remove: expansion.remove } : {}),
      ...(expansion.site ? { site: expansion.site } : {}),
      admins: [],
      anchors: [],
      plugins,
    },
    { lineWidth: 0 },
  );

  writeScaffoldFile(join(dir, "brain.yaml"), content);
}

function writeRecipeSeedContent(dir: string, recipe: BrainRecipeName): void {
  const destination = join(dir, "seed-content");
  if (existsSync(destination)) return;

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(
      currentDir,
      "..",
      "..",
      "templates",
      "recipes",
      recipe,
      "seed-content",
    ),
    join(currentDir, "..", "templates", "recipes", recipe, "seed-content"),
  ];
  const source = candidates.find((candidate) => existsSync(candidate));
  if (!source) {
    throw new Error(`Missing seed template for recipe "${recipe}"`);
  }
  cpSync(source, destination, { recursive: true, errorOnExist: true });

  // Only seed-content is imported on first boot. Keep the optional examples
  // available to inspect without indexing or publishing them by default.
  const examples = join(dirname(source), "examples");
  const target = join(dir, "examples");
  if (existsSync(examples) && !existsSync(target)) {
    cpSync(examples, target, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
}

function writeEnvExample(dir: string, contentRepo?: string): void {
  // Only a content repo needs a Git credential; a brain without one keeps
  // its content in brain-data/ and never asks for a token.
  const gitSync = contentRepo
    ? "# For Git sync: a token with read and write access to the content repository.\nGIT_SYNC_TOKEN=\n\n"
    : "";
  const content = `# AI provider keys: set the ones your brain.yaml models use.
# The default chat, image and embedding models are OpenAI's.
OPENAI_API_KEY=
# ANTHROPIC_API_KEY=
# GOOGLE_GENERATIVE_AI_API_KEY=

# Encrypts saved secrets. Use a stable, random key of at least 32 characters.
BRAIN_ENCRYPTION_KEY=

${gitSync}# Optional static token for MCP HTTP clients: local development only; a production brain refuses it
MCP_AUTH_TOKEN=

# Optional
DISCORD_BOT_TOKEN=

# Optional mail: without it the brain logs the first setup link.
# Setting MAIL_API_KEY requires MAIL_TO and MAIL_FROM too.
MAIL_TO=
MAIL_API_KEY=
MAIL_FROM=

# Deploy (only needed with --deploy)
KAMAL_REGISTRY_PASSWORD=
CF_API_TOKEN=
CF_ZONE_ID=
CERTIFICATE_PEM=
PRIVATE_KEY_PEM=
HCLOUD_TOKEN=
HCLOUD_SSH_KEY_NAME=
HCLOUD_SERVER_TYPE=
HCLOUD_LOCATION=
KAMAL_SSH_PRIVATE_KEY=

# Optional nightly backups off the server (see "Nightly backups off the server"
# in the deployment guide). Keep a copy of the backup key elsewhere.
# BRAIN_BACKUP_KEY=
# BRAIN_BACKUP_S3_ENDPOINT=
# BRAIN_BACKUP_S3_BUCKET=
# BRAIN_BACKUP_S3_ACCESS_KEY_ID=
# BRAIN_BACKUP_S3_SECRET_ACCESS_KEY=
# BRAIN_BACKUP_S3_REGION=
`;

  writeScaffoldFile(join(dir, ".env.example"), content);
}

function writeEnvSchema(
  dir: string,
  recipe: BrainRecipeName,
  backend?: string,
): void {
  const instanceName = basename(pathResolve(dir));
  // Without the key the Studio settings brain.yaml enables cannot be saved,
  // so a deploy must not go out without it.
  const required = enablesStudioSettings(recipe)
    ? ["BRAIN_ENCRYPTION_KEY"]
    : [];
  writeScaffoldFile(
    join(dir, ".env.schema"),
    buildInstanceEnvSchema("brain", instanceName, backend, required),
  );
}

/**
 * Write a real .env file with the user-provided AI provider keys.
 *
 * Only the values the user supplied are written. Optional secrets
 * (MCP_AUTH_TOKEN, DISCORD_BOT_TOKEN, etc.) stay in .env.example for
 * the user to copy over when needed. GIT_SYNC_TOKEN is included as an
 * empty placeholder when contentRepo is set so the user knows which
 * env var the brain.yaml git block expects.
 */
function writeEnv(
  dir: string,
  keys: Record<string, string>,
  contentRepo?: string,
): void {
  const lines = Object.entries(keys).map(([name, value]) => `${name}=${value}`);
  if (contentRepo) {
    lines.push("");
    lines.push(
      "# For Git sync: a token with read and write access to the content repository.",
    );
    lines.push("GIT_SYNC_TOKEN=");
  }
  lines.push("");
  // Restrict access at creation, before the first secret is written.
  writeScaffoldFile(join(dir, ".env"), lines.join("\n"), { mode: 0o600 });
}

interface WorkflowSecrets {
  secretNames: string[];
  bootstrapSecrets: string[];
}

function resolveWorkflowSecrets(dir: string): WorkflowSecrets {
  const envSchema = readFileSync(join(dir, ".env.schema"), "utf-8");
  const envNames = parseEnvSchema(envSchema).map((entry) => entry.key);
  if (hasBitwardenPlugin(envSchema)) {
    const bootstrap = envNames.filter((name) =>
      BITWARDEN_BOOTSTRAP_TOKEN_NAMES.has(name),
    );
    if (bootstrap.length > 0) {
      return { secretNames: bootstrap, bootstrapSecrets: bootstrap };
    }
  }
  return { secretNames: envNames, bootstrapSecrets: [] };
}

const packageDeployScriptsDir = resolvePackageDeployScriptsDir();

function resolvePackageDeployScriptsDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(currentDir, "..", "..", "templates", "deploy", "scripts"),
    join(currentDir, "..", "templates", "deploy", "scripts"),
  ];

  for (const candidate of candidates) {
    if (existsSync(join(candidate, "provision-server.ts"))) {
      return candidate;
    }
  }

  throw new Error("Missing package-local deploy scripts for brain init");
}

const SHARED_DEPLOY_SCRIPTS: readonly DeployScriptName[] = [
  "create-predeploy-backup.ts",
  "predeploy-backup-capture.ts",
  "predeploy-backup-remote-steps.ts",
  "predeploy-backup-report.ts",
  "prepare-brain-volume.ts",
  "move-brain-volume.ts",
  "place-restored-brain.ts",
  "cloudflare-api.ts",
  "hetzner-api.ts",
  "install-health-watchdog.ts",
  "install-nightly-backup.ts",
  "keep-brain-config.ts",
  "origin-firewall.ts",
  "provision-server.ts",
  "verify-host.ts",
  "verify-origin.ts",
  "pull-local-models.ts",
  "reload-homeserver.ts",
  "restore-homeserver.ts",
  "update-dns.ts",
  "write-kamal-secrets.ts",
  "write-ssh-key.ts",
];

const DEPLOY_HELPERS_SHIM = `export {
  prepareDeployHost,
  readJsonResponse,
  parseEnvFile,
  parseEnvSchema,
  parseEnvSchemaFile,
  requireEnv,
  writeGitHubOutput,
  writeGitHubEnv,
} from "@rizom/brain/deploy";
export type { EnvSchemaEntry } from "@rizom/brain/deploy";
`;

/**
 * Everything `--deploy` generates. Instance-specific values come from the env
 * vars CI extracts from brain.yaml, except the workflows, which name the
 * secrets `.env.schema` declares.
 */
function renderDeployFiles(dir: string): DeployFile[] {
  const secrets = resolveWorkflowSecrets(dir);
  return [
    {
      path: "config/deploy.yml",
      content: renderKamalDeploy({ serviceName: "brain" }),
    },
    {
      path: ".kamal/hooks/pre-deploy",
      content: renderPreDeployHook(),
      executable: true,
    },
    {
      path: "scripts/extract-brain-config.rb",
      content: renderExtractBrainConfigScript(),
      executable: true,
    },
    { path: "deploy/Dockerfile", content: renderDockerfile() },
    // Publish Image builds with the repository root as its context.
    { path: ".dockerignore", content: renderDockerignore() },
    {
      path: ".github/workflows/publish-image.yml",
      content: renderPublishImageWorkflow(),
    },
    {
      path: ".github/workflows/deploy.yml",
      content: renderDeployWorkflow(secrets),
      passesSecrets: true,
    },
    {
      path: ".github/workflows/provision.yml",
      content: renderProvisionWorkflow(secrets),
      passesSecrets: true,
    },
    { path: "deploy/scripts/helpers.ts", content: DEPLOY_HELPERS_SHIM },
    ...SHARED_DEPLOY_SCRIPTS.map((script) => ({
      path: `deploy/scripts/${script}`,
      content: readFileSync(join(packageDeployScriptsDir, script), "utf-8"),
    })),
  ];
}

function writeGitignore(dir: string): void {
  const content = `.env
.env.*
!.env.example
!.env.schema
node_modules
brain.log
brain-data/
dist/
cache/
data/
origin.pem
origin.key
origin.csr
`;

  writeScaffoldFile(join(dir, ".gitignore"), content);
}

/**
 * Write `package.json` for the new brain. The name is derived from the
 * directory basename so `brain init my-brain` produces a package named
 * `my-brain`. `@rizom/brain` is pinned to the version of the CLI doing
 * the scaffolding so the brain is always paired with the framework
 * version it was generated against.
 */
function writePackageJson(dir: string): void {
  const name = basename(dir);
  const content = {
    name,
    private: true,
    type: "module",
    scripts: {
      start: "bunx brain start",
    },
    dependencies: {
      "@rizom/brain": RIZOM_BRAIN_VERSION,
      "@rizom/site": RIZOM_SITE_VERSION,
      react: REACT_VERSION,
      "react-dom": REACT_VERSION,
    },
    devDependencies: {
      "@types/react": "^19.2.17",
      "@types/react-dom": "^19.0.3",
      typescript: "^7.1.2",
    },
  };

  writeScaffoldFile(
    join(dir, "package.json"),
    JSON.stringify(content, null, 2) + "\n",
  );
}

function writeSiteSource(dir: string): void {
  if (existsSync(join(dir, "src", "site.tsx"))) return;
  writeScaffoldFile(join(dir, "src", "site.example.tsx"), starterSite);
}

export const starterSite = `import { defineSection, defineSite, sectionGroup, z } from "@rizom/site";

const hero = defineSection(
  z.object({
    heading: z.string(),
    introduction: z.string(),
  }),
  ({ heading, introduction }) => (
    <section className="hero">
      <h1>{heading}</h1>
      <p>{introduction}</p>
    </section>
  ),
  { title: "Hero", description: "Site introduction." },
);

export default defineSite({
  layouts: {
    default: ({ title, sections }) => (
      <html lang="en">
        <head><title>{title}</title></head>
        <body><main>{sections}</main></body>
      </html>
    ),
  },
  routes: [
    {
      id: "home",
      path: "/",
      title: "Welcome",
      sections: [{ id: "hero", template: "home:hero" }],
      navigation: { show: true, label: "Home", priority: 10 },
    },
  ],
  sections: [sectionGroup("home", { hero })],
  content: {
    home: {
      hero: {
        heading: "Your site",
        introduction: "Start building with schema-first sections.",
      },
    },
  },
  entityDisplay: {},
  staticAssets: {
    "robots.txt": "User-agent: *\\nAllow: /\\n",
  },
});
`;

function writeThemeCss(dir: string): void {
  const content = `/*
 * Local theme scaffold.
 *
 * This file layers on top of the active base theme automatically. Keep
 * shared theme structure in the base theme; put instance-local visual
 * overrides here.
 */

:root {
  /* Palette tokens */
  /* --palette-brand-500: #7c3aed; */

  /* Semantic tokens */
  /* --color-brand: var(--palette-brand-500); */
}

[data-theme="dark"] {
  /* Semantic tokens */
  /* --color-brand: #a78bfa; */
}

@theme inline {
  /* --color-brand: var(--color-brand); */
}
`;

  writeScaffoldFile(join(dir, "src", "theme.css"), content);
}

/**
 * Write a concise README pointing the user at the quickstart commands
 * and explaining the scaffolded layout.
 */
function writeReadme(dir: string, recipe: BrainRecipeName): void {
  const name = basename(dir);
  const headless = recipe === "headless";
  const firstRun = headless
    ? `Run \`bun install\`. Then configure your MCP client to launch \`brain start\`
over stdio with this directory as its working directory. The client starts and
stops the Brain. There is no web interface.`
    : `For Studio connections and saved settings, set \`BRAIN_ENCRYPTION_KEY\` in \`.env\`
to a random secret of at least 32 characters. Keep it stable and back it up separately.
Before deploying, set \`domain\` in \`brain.yaml\` to a domain you control.

\`\`\`bash
bun install
bunx brain start
\`\`\`

Open the one-time \`/setup\` link in the terminal and register a passkey.
If you configured setup email, look for the link in your inbox instead.

In Studio, new notes start as **${recipe === "team" ? "Shared" : "Public"}** by default.
Home remembers your last choice in this tab. Check the audience on the save button.

### Try a practice question

1. On **Home**, type "The Lantern project meets on Tuesdays." Choose **Restricted** for an admin-only note and save it.
2. Wait for the saved note link. Open **Chat** and ask "When does the Lantern project meet? Cite my note."
3. Open the source to check the answer. If Chat can't find it, look in **Library → Notes** and retry after indexing.`;
  const authState = headless
    ? ""
    : "- `data/auth/` — local OAuth/passkey auth state (created on first run, gitignored)\n";
  const siteAuthoringLines = shouldScaffoldLocalSiteTheme(recipe)
    ? "- `src/site.example.tsx` — a starter for your own site, built on `@rizom/site`; rename it to `src/site.tsx` to use it\n- `src/theme.css` — local theme scaffold\n"
    : "";
  const examples = existsSync(join(dir, "examples"))
    ? `The optional examples in \`examples/\` are not imported or published. Before first start, review them and copy only files you want into the same paths under \`seed-content/\`. Check visibility and publication status first.\n\n`
    : "";
  const content = `# ${name}

A brain instance powered by [\`@rizom/brain\`](https://github.com/rizom-ai/brains).

## Quick start

If you skipped key setup, create \`.env\` only if it is missing. Run \`chmod 600 .env\`
before adding your provider keys (\`OPENAI_API_KEY\` for the defaults).
For Git sync, set \`GIT_SYNC_TOKEN\` to a token with read and write access to the content repository.

${examples}${firstRun}

## What's here

- \`brain.yaml\` — instance configuration (bundles, plugins, secrets, permissions)
- \`package.json\` — pins \`@rizom/brain\` and declares React and React DOM for module resolution
- \`tsconfig.json\` — JSX runtime hint (React)
- \`.env\` — secrets (keep out of Git; see \`.env.example\` for available settings)
- \`seed-content/\` — starter content, copied to \`brain-data/\` on first start and not read again. Every Markdown file in it becomes an entry; one outside a type's folder becomes a note
- \`brain-data/\` — content (created on first sync, gitignored by default)
${authState}${siteAuthoringLines}
New Markdown notes imported without \`visibility\` default to **Public**.
For admin-only notes, set \`visibility: restricted\` in the YAML frontmatter before import.
Back up the stopped instance, including both \`data/\` and \`brain-data/\`.
Keep auth state out of the content repository.

This brain was scaffolded from the **${recipe}** recipe. Edit \`brain.yaml\`
to customize bundles or wire up integrations like Discord and MCP.
`;

  writeScaffoldFile(join(dir, "README.md"), content);
}

// Bun walks up from cwd looking for tsconfig.json to pick a JSX runtime.
// Keep instance apps on the published @rizom/brain base config, but also repeat
// the JSX hints locally because Bun's runtime transpiler needs them directly
// when loading app-local TSX files.
function writeTsConfig(dir: string): void {
  const content = `{
  "extends": "@rizom/brain/tsconfig.instance.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "react"
  }
}
`;

  writeScaffoldFile(join(dir, "tsconfig.json"), content);
}
