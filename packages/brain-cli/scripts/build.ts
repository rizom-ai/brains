#!/usr/bin/env bun
/**
 * Build @rizom/brain — single package with CLI + runtime + all brain models.
 *
 * Produces dist/brain.js (~7MB, Bun target) containing:
 * - CLI commands (init, start, list, eval, --remote)
 * - The canonical brain definition
 * - Full runtime (shell, plugins, entities, sites, themes)
 *
 * The entrypoint (src/entrypoint.ts) registers models and the boot function,
 * then runs the CLI. In the monorepo, src/index.ts runs instead (no models).
 */
import {
  writeFileSync,
  readFileSync,
  mkdirSync,
  cpSync,
  existsSync,
  mkdtempSync,
  rmSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { copyDeployScripts } from "@brains/deploy-support";
import { studioAssetManifestSchema } from "@brains/studio/ui-assets";
import { thirdPartyNotices } from "./third-party-notices";
import {
  assertProductionReactBundle,
  copyMigrations,
  findInternalDeclarationImports,
  formatDeclarationLeakError,
  productionReactJsx,
  workspaceSourceExports,
} from "@brains/build-tools";

const packageDir = join(import.meta.dir, "..");
const outdir = join(packageDir, "dist");
mkdirSync(outdir, { recursive: true });

const packageInstanceTsConfigPath = join(packageDir, "tsconfig.instance.json");

copyDeployScripts(join(packageDir, "templates", "deploy", "scripts"), [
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
]);

// ─── Find monorepo root ───────────────────────────────────────────────────

function findMonorepoRoot(): string {
  let dir = import.meta.dir;
  while (!existsSync(join(dir, "bun.lock"))) {
    const parent = join(dir, "..");
    if (parent === dir) {
      console.error("Build must run from the monorepo");
      process.exit(1);
    }
    dir = parent;
  }
  return dir;
}

const monorepoRoot = findMonorepoRoot();
const webChatPackageDir = join(monorepoRoot, "interfaces", "web-chat");
const bundledWebChatUiDir = join(outdir, "ui");
const studioPackageDir = join(monorepoRoot, "plugins", "studio");
const studioUiDirectory = join(studioPackageDir, "dist", "ui");
const studioUiManifestPath = join(
  studioUiDirectory,
  "studio-asset-manifest.json",
);
const onboardingContentSourceDir = join(
  monorepoRoot,
  "plugins",
  "onboarding",
  "content",
  "playbook",
);
const bundledOnboardingContentDir = join(outdir, "onboarding");
const webfontsSourceDir = join(monorepoRoot, "shared", "webfonts", "fonts");
const bundledWebfontsDir = join(outdir, "webfonts");
const sharedInstanceTsConfigPath = join(
  monorepoRoot,
  "shared",
  "typescript-config",
  "instance.json",
);

cpSync(sharedInstanceTsConfigPath, packageInstanceTsConfigPath);

console.log("Building bundled web chat UI...");
const webChatBuildResult = await Bun.spawn(["bun", "run", "build"], {
  cwd: webChatPackageDir,
  stdout: "inherit",
  stderr: "inherit",
}).exited;
if (webChatBuildResult !== 0) {
  console.error("Web chat UI build failed");
  process.exit(1);
}

console.log("Building bundled Studio editor UI...");
const studioBuildResult = await Bun.spawn(["bun", "run", "build"], {
  cwd: studioPackageDir,
  stdout: "inherit",
  stderr: "inherit",
}).exited;
if (studioBuildResult !== 0) {
  console.error("Studio editor UI build failed");
  process.exit(1);
}
if (!existsSync(studioUiManifestPath)) {
  console.error(`Studio asset manifest not found at ${studioUiManifestPath}`);
  process.exit(1);
}

console.log("Generating canonical env schema...");
const envSchemaScript = join(
  import.meta.dir,
  "generate-canonical-env-schema.ts",
);
const envSchemaResult = await Bun.spawn(["bun", envSchemaScript], {
  cwd: monorepoRoot,
  stdout: "inherit",
  stderr: "inherit",
}).exited;
if (envSchemaResult !== 0) {
  console.error("Bundled model env schema generation failed");
  process.exit(1);
}

// ─── Bundle CLI + library exports ─────────────────────────────────────────
//
// The CLI bundle (brain.js) and one bundle per library subpath export are built
// in parallel — they're independent and write to different filenames in the
// same outdir. Public declarations are emitted from the matching source entries
// instead of copied from hand-written stubs.

console.log("Building @rizom/brain...");

// Native modules, lazy-loaded SDKs, and the JSX runtime.
const sharedExternals = [
  "@libsql/client",
  // Loads its WebAssembly from beside its own module, so it cannot be bundled.
  "@matrix-org/matrix-sdk-crypto-wasm",
  // Paperstage traces flat drawings with a native module: it cannot be bundled.
  "@neplex/vectorizer",
  // An installable site draws its PNG icons with resvg, which reads its
  // WebAssembly from beside its own module.
  "@resvg/resvg-wasm",
  "libsql",
  "lightningcss",
  "@tailwindcss/oxide",
  // ink loads react-devtools-core unconditionally
  "react-devtools-core",
  // Keep MCP protocol classes in one runtime module. Bundling the server while
  // the handler and factory arrive through separate workspace paths duplicates
  // the SDK class identity and breaks modern server/discover negotiation.
  "@modelcontextprotocol/server",
  // MCP client for --remote mode (lazy imported)
  "@modelcontextprotocol/client",
  // React and React DOM MUST be externalized so brain.js, library exports,
  // and consumer site code share one runtime. A bundled second React copy
  // breaks context and hooks just as surely as it does in browser apps.
  // Every generated or external site consumer declares React as a peer or
  // direct dependency, while @rizom/brain supplies the server renderer.
  "react",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom",
  "react-dom/server",
];

// The bundle reads first-party workspace packages from the exports their
// source declares. A release builds this from prepublishOnly while every
// core-lane publish manifest is prepared, and a prepared manifest exports only
// what it publishes: @rizom/brain-ui/internal, which the entity templates
// import, would not resolve (the alpha.649 failure).
const sourcePlugins = [workspaceSourceExports({ root: monorepoRoot })];
const metafiles: Array<Bun.BuildMetafile | undefined> = [];

async function bundle(opts: {
  name: string;
  source: string;
  sourcemap: "none" | "linked";
}): Promise<void> {
  const result = await Bun.build({
    entrypoints: [opts.source],
    metafile: true,
    outdir,
    target: "bun",
    format: "esm",
    minify: true,
    sourcemap: opts.sourcemap,
    jsx: productionReactJsx,
    external: sharedExternals,
    plugins: sourcePlugins,
    naming: `${opts.name}.js`,
  });
  if (!result.success) {
    console.error(`Bundle '${opts.name}' failed:`);
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }
  metafiles.push(result.metafile);
  for (const output of result.outputs) {
    if (output.path.endsWith(".js")) {
      assertProductionReactBundle(await output.text(), output.path);
    }
  }
}

const libraryEntries = [
  {
    name: "index",
    source: join(import.meta.dir, "..", "src", "entries", "index.ts"),
  },
  {
    name: "model",
    source: join(import.meta.dir, "..", "src", "entries", "model.ts"),
  },
  {
    name: "entities",
    source: join(import.meta.dir, "..", "src", "entries", "entities.ts"),
  },
  {
    name: "services",
    source: join(import.meta.dir, "..", "src", "entries", "services.ts"),
  },
  {
    name: "interfaces",
    source: join(import.meta.dir, "..", "src", "entries", "interfaces.ts"),
  },
  {
    name: "chat",
    source: join(import.meta.dir, "..", "src", "entries", "chat.ts"),
  },
  {
    name: "testing",
    source: join(import.meta.dir, "..", "src", "entries", "testing.ts"),
  },
  {
    name: "deploy",
    source: join(import.meta.dir, "..", "src", "entries", "deploy.ts"),
  },
] as const;

async function bundleLibraries(): Promise<void> {
  // Share server runtime code (including Effect) across server subpaths.
  // Chat is a browser contract: sharing its chunks with server entrypoints can
  // leak Node-only imports into consumers even when its own source is pure.
  rmSync(join(outdir, "chunks"), { recursive: true, force: true });
  const result = await Bun.build({
    entrypoints: libraryEntries
      .filter((entry) => entry.name !== "chat")
      .map((entry) => entry.source),
    outdir,
    target: "bun",
    format: "esm",
    minify: true,
    metafile: true,
    splitting: true,
    sourcemap: "none",
    jsx: productionReactJsx,
    external: sharedExternals,
    plugins: sourcePlugins,
    naming: {
      entry: "[name].js",
      chunk: "chunks/[name]-[hash].js",
      asset: "chunks/[name]-[hash].[ext]",
    },
  });
  if (!result.success) {
    console.error("Public library bundle build failed:");
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }
  const browserResult = await Bun.build({
    entrypoints: libraryEntries
      .filter((entry) => entry.name === "chat")
      .map((entry) => entry.source),
    outdir,
    target: "browser",
    format: "esm",
    minify: true,
    metafile: true,
    splitting: false,
    sourcemap: "none",
    external: sharedExternals,
    plugins: sourcePlugins,
    naming: "[name].js",
  });
  if (!browserResult.success) {
    console.error("Public browser contract bundle build failed:");
    for (const log of browserResult.logs) console.error(log);
    process.exit(1);
  }
  metafiles.push(result.metafile, browserResult.metafile);
  for (const output of [...result.outputs, ...browserResult.outputs]) {
    if (output.path.endsWith(".js")) {
      assertProductionReactBundle(await output.text(), output.path);
    }
  }
}

async function emitLibraryDeclarations(): Promise<void> {
  const declarationOutDir = mkdtempSync(join(tmpdir(), "brain-cli-dts-"));
  try {
    await Promise.all(
      libraryEntries.map(async (entry) => {
        const proc = Bun.spawn(
          [
            "bun",
            "x",
            "rolldown",
            "-c",
            join(import.meta.dir, "bundle-declarations.mjs"),
          ],
          {
            cwd: packageDir,
            env: {
              ...process.env,
              INPUT: entry.source,
              OUTPUT_DIR: declarationOutDir,
            },
            stdout: "inherit",
            stderr: "inherit",
          },
        );
        const exitCode = await proc.exited;

        if (exitCode !== 0) {
          console.error(`Declaration generation failed for '${entry.name}'`);
          process.exit(1);
        }

        cpSync(
          join(declarationOutDir, `${entry.name}.d.ts`),
          join(outdir, `${entry.name}.d.ts`),
        );
      }),
    );

    for (const entry of libraryEntries) {
      const declarationPath = join(outdir, `${entry.name}.d.ts`);
      const declaration = readFileSync(declarationPath, "utf8");
      const leakedImports = findInternalDeclarationImports(declaration, {
        internalPrefixes: ["@brains/"],
      });
      if (leakedImports.length > 0) {
        console.error(
          formatDeclarationLeakError(
            declarationPath,
            leakedImports,
            [
              "If this package is part of the public declaration surface, add it to",
              "packages/brain-cli/scripts/bundle-declarations.mjs declarationInlinePackages.",
              "Otherwise, remove the public export path that exposes it.",
            ].join("\n"),
          ),
        );
        process.exit(1);
      }
    }
  } finally {
    rmSync(declarationOutDir, { recursive: true, force: true });
  }
}

const brokerBuild = bundle({
  name: "git-broker",
  source: join(import.meta.dir, "..", "src", "git-broker-entrypoint.ts"),
  sourcemap: "none",
}).then(() => {
  const outFile = join(outdir, "git-broker.js");
  const stripped = readFileSync(outFile, "utf8").replace(/^#!.*\n/gm, "");
  writeFileSync(outFile, `#!/usr/bin/env bun\n${stripped}`);
});

const matrixDevicesBuild = bundle({
  name: "matrix-devices",
  source: join(import.meta.dir, "..", "src", "matrix-devices-entrypoint.ts"),
  sourcemap: "none",
});

const cliBuild = bundle({
  name: "brain",
  source: join(import.meta.dir, "entrypoint.ts"),
  sourcemap: "none",
}).then(() => {
  // Prepend shebang so the bundle is directly executable.
  const outFile = join(outdir, "brain.js");
  const stripped = readFileSync(outFile, "utf8").replace(/^#!.*\n/gm, "");
  writeFileSync(outFile, `#!/usr/bin/env bun\n${stripped}`);
});

// Removed alpha authoring subpaths must not survive from an earlier build in
// the package-wide dist directory.
for (const removedEntry of ["site", "plugins", "templates"]) {
  for (const extension of [".js", ".js.map", ".d.ts", ".d.ts.map"]) {
    rmSync(join(outdir, `${removedEntry}${extension}`), { force: true });
  }
}

const libraryBuild = bundleLibraries();

// Declarations only need source files; run them concurrently with bundling.
await Promise.all([
  brokerBuild,
  matrixDevicesBuild,
  cliBuild,
  libraryBuild,
  emitLibraryDeclarations(),
]);
writeFileSync(
  join(outdir, "THIRD-PARTY-NOTICES.txt"),
  thirdPartyNotices(metafiles, [
    webChatPackageDir,
    studioPackageDir,
    join(monorepoRoot, "shared/operator-view-react"),
  ]),
);

// ─── Copy package-owned onboarding assets ────────────────────────────────

rmSync(bundledOnboardingContentDir, { recursive: true, force: true });
cpSync(onboardingContentSourceDir, bundledOnboardingContentDir, {
  recursive: true,
});

// ─── Copy the brain's webfonts, which every site build writes ───────────

rmSync(bundledWebfontsDir, { recursive: true, force: true });
cpSync(webfontsSourceDir, bundledWebfontsDir, { recursive: true });

// Studio retains older hashes for open browser tabs. A CLI package should
// carry only the files from the single manifest we read for this build.
const studioManifestSource = readFileSync(studioUiManifestPath, "utf8");
const studioManifest = studioAssetManifestSchema.parse(
  JSON.parse(studioManifestSource),
);

rmSync(bundledWebChatUiDir, { recursive: true, force: true });
mkdirSync(join(bundledWebChatUiDir, "studio-chunks"), { recursive: true });
for (const asset of [
  "guest.js",
  "guest.css",
  "ask.js",
  "ask.css",
  "dashboard.js",
  "dashboard.css",
]) {
  cpSync(
    join(webChatPackageDir, "dist", "ui", asset),
    join(bundledWebChatUiDir, asset),
  );
}
for (const asset of Object.values(studioManifest.assets)) {
  cpSync(join(studioUiDirectory, asset), join(bundledWebChatUiDir, asset));
}
writeFileSync(
  join(bundledWebChatUiDir, "studio-asset-manifest.json"),
  studioManifestSource,
);
// An incremental build may still have maps from an older library or UI build.
for (const map of new Bun.Glob("**/*.js.map").scanSync(outdir)) {
  rmSync(join(outdir, map));
}

// ─── Copy migrations ──────────────────────────────────────────────────────

const migrationSources = [
  {
    name: "auth-service",
    path: join(monorepoRoot, "shell/auth-service/drizzle"),
  },
  {
    name: "entity-service",
    path: join(monorepoRoot, "shell/entity-service/drizzle"),
  },
  {
    name: "conversation-service",
    path: join(monorepoRoot, "shell/conversation-service/drizzle"),
  },
  { name: "job-queue", path: join(monorepoRoot, "shell/job-queue/drizzle") },
  {
    name: "runtime-state",
    path: join(monorepoRoot, "shell/runtime-state/drizzle"),
  },
];

const copiedMigrations = copyMigrations(
  migrationSources,
  join(outdir, "migrations"),
);

// ─── Report ───────────────────────────────────────────────────────────────

function reportSize(name: string): void {
  const sizeKB = Math.round(Bun.file(join(outdir, `${name}.js`)).size / 1024);
  console.log(`Built dist/${name}.js (${sizeKB}KB)`);
}

reportSize("brain");
reportSize("git-broker");
reportSize("matrix-devices");
for (const entry of libraryEntries) {
  reportSize(entry.name);
}

console.log(`Migrations: ${copiedMigrations.join(", ")}`);
console.log("Done.");
