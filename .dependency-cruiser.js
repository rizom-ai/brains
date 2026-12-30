/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Circular dependencies make code hard to maintain and can cause runtime issues",
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: "public-entries-never-reach-the-first-party-entity-runtime",
      severity: "error",
      comment:
        "entityRuntime(context) and the first-party service and interface runtimes are internal to first-party packages: no public entry of @rizom/brain or the SDK may import them",
      from: {
        path: [
          "^packages/brain-cli/src/entries/",
          "^packages/brain-sdk/src/(index|entities|services|interfaces)\\.ts$",
        ],
      },
      to: {
        path: [
          "^packages/brain-sdk/src/internal/",
          "^shell/plugins/packages/brain-sdk/src/entity/entity-runtime\\.ts$",
          "^shell/plugins/src/service/service-runtime\\.ts$",
          "^shell/plugins/src/interface/interface-runtime\\.ts$",
        ],
      },
    },
    {
      name: "only-consent-paths-agree-to-keep-a-public-entry-here",
      severity: "error",
      comment:
        "The entity service refuses a write that takes a public entry off the site unless someone agreed to it. " +
        "Only what asks a person, or reads a file in which a person states it, may say they did. " +
        "Handle the refusal anywhere else.",
      from: {
        pathNot: [
          "^shell/entity-service/",
          "^packages/brain-sdk/src/internal/kept-here-consent\\.ts$",
          "^shell/core/src/system/peer-content-consent\\.ts$",
          "^plugins/studio/src/other-brains\\.ts$",
          "^entities/conflict/src/lib/conflict-store\\.ts$",
          "^plugins/directory-sync/src/lib/import-persistence\\.ts$",
          "\\.test\\.(ts|tsx)$",
        ],
      },
      to: { path: "/kept-here-consent\\.ts$" },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment:
        "Unresolved imports hide dependencies and make boundary checks incomplete. " +
        "The obsidian package holds only types: Obsidian supplies the module to the plugin at runtime.",
      from: {},
      to: {
        couldNotResolve: true,
        pathNot: "^obsidian$",
      },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment: "Orphaned files are unused and should be removed",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$", // dot files
          "\\.d\\.ts$", // TypeScript declaration files
          "(^|/)tsconfig\\.json$", // TypeScript config
          "(^|/)(babel|postcss|webpack|tailwind)\\.config\\.(js|cjs|mjs|ts|json)$", // Build configs
          "^shared/eslint-config/index\\.js$", // ESLint config entry
          "/dist/.*\\.(js|mjs)$", // Build output files
          "/test/fixtures/", // Test fixture files
          "hydration\\.js$", // Client-side hydration entry points
          "^docs/design/", // Design mockups; scripts are loaded by the sibling .html files
          "^docs/studio-workspaces/", // Studio workspace mockups; preview.ts is run directly and study.js is loaded by the sibling .html pages
          "/test-apps/", // Dev fixture apps; src/site.ts is convention-loaded by shell/app
          "^scripts/lint/", // Lint plugins; loaded by bunfig.toml
        ],
      },
      to: {},
    },
    {
      name: "no-plugin-to-plugin-imports",
      severity: "error",
      comment:
        "Plugins should not import from other plugins - use shell packages instead",
      from: {
        path: "^plugins/([^/]+)/",
        pathNot: "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow integration tests
      },
      to: {
        path: "^plugins/(?!$1/)",
      },
    },
    {
      name: "no-interface-to-interface-imports",
      severity: "error",
      comment:
        "Interfaces should not import from other interfaces - use shell packages instead",
      from: {
        path: "^interfaces/([^/]+)/",
      },
      to: {
        path: "^interfaces/(?!$1/)",
      },
    },
    {
      name: "declared-packages-import-only-the-sdk",
      severity: "error",
      comment:
        "Every package under entities/, plugins/, interfaces/ and sites/, and the shared libraries they are built from, is a declarative definition: its source imports @brains/sdk and the shared libraries, never a shell package. What a package needs is admitted on the SDK (first-party capabilities through @brains/sdk/internal/*, each tracked in docs/legacy-code-inventory.json) rather than imported from the runtime. Tests may still build their harness through the plugins package.",
      from: {
        path: [
          "^(entities|plugins|interfaces|sites)/[^/]+/src/",
          "^interfaces/[^/]+/ui-react/src/",
          "^shared/[^/]+/src/",
        ],
        pathNot: ["\\.test\\.(ts|tsx)$", "/src/test/"],
      },
      to: {
        path: "^shell/",
      },
    },
    {
      name: "plugin-core-stays-in-the-plugin-runtime",
      severity: "error",
      comment:
        "PluginCore is the one internal core the declarative adapters share. No entry exports it, and nothing outside shell/plugins imports it: a package is a definition, never a subclass.",
      from: {
        pathNot: "^shell/plugins/",
      },
      to: {
        path: "^shell/plugins/src/plugin-core\\.ts$",
      },
    },
    {
      name: "plugins-can-only-import-shell-and-shared",
      severity: "error",
      comment:
        "Plugins can only import from shell/* and shared/* packages, the published component library (packages/ui, @rizom/brain-ui), and the authoring SDK (packages/brain-sdk, @brains/sdk) that converted packages are written against",
      from: {
        path: "^plugins/",
        // Covered by the companion rule below with a wider builtin allowlist
        pathNot: [
          "^plugins/directory-sync/(test/|src/lib/content-remote-bootstrap\\.ts$)",
          "^plugins/studio/scripts/",
          "^plugins/matrix-server/src/devices/store/device-database\\.ts$",
        ],
      },
      to: {
        path: "^((?!shell/|shared/|plugins/|packages/ui/|packages/brain-sdk/|node_modules/).)*$",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow test files
          "^(bun:test|path|fs|fs/promises|crypto|os|url)$", // Allow Node.js/Bun builtins
        ],
      },
    },
    {
      name: "plugins-git-bootstrap-can-use-process-builtins",
      severity: "error",
      comment:
        "directory-sync's git bootstrap and its git tests legitimately shell out " +
        "(child_process) and open sockets (net); otherwise same restrictions as " +
        "plugins-can-only-import-shell-and-shared",
      from: {
        path: "^plugins/directory-sync/(test/|src/lib/content-remote-bootstrap\\.ts$)",
      },
      to: {
        path: "^((?!shell/|shared/|plugins/|node_modules/).)*$",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow test files
          "^(bun:test|path|fs|fs/promises|crypto|os|url|child_process|net)$", // Allow Node.js/Bun builtins
        ],
      },
    },
    {
      name: "plugins-matrix-device-store-can-use-sqlite",
      severity: "error",
      comment:
        "The Matrix devices keep their keys in SQLite files of their own, " +
        "outside the brain's process and its databases; otherwise same " +
        "restrictions as plugins-can-only-import-shell-and-shared",
      from: {
        path: "^plugins/matrix-server/src/devices/store/device-database\\.ts$",
      },
      to: {
        path: "^((?!shell/|shared/|plugins/|node_modules/).)*$",
        pathNot: ["^(bun:sqlite|path|fs)$"],
      },
    },
    {
      name: "plugin-build-scripts-can-use-module-builtin",
      severity: "error",
      comment:
        "Studio build scripts use createRequire from the module builtin and the " +
        "shared build-only compiler; otherwise they follow the standard plugin boundary",
      from: {
        path: "^plugins/studio/scripts/",
      },
      to: {
        path: "^((?!shell/|shared/|plugins/|node_modules/).)*$",
        pathNot: [
          "^(bun:test|path|fs|fs/promises|crypto|os|url|module)$",
          "^packages/build-tools/",
        ],
      },
    },
    {
      name: "no-entity-to-entity-imports",
      severity: "error",
      comment:
        "Entity packages should not import from other entity packages - use shared packages instead",
      from: {
        path: "^entities/([^/]+)/",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow integration tests
          "^entities/[^/]+/src/eval/", // Eval-only entries; see the rule below
        ],
      },
      to: {
        path: "^entities/(?!$1/)",
      },
    },
    {
      name: "eval-entries-stay-out-of-production",
      severity: "error",
      comment:
        "An entity's eval-only entry (src/eval/, its ./eval subpath, named by evals/eval.yaml) may compose other entities as devDependencies; nothing but tests imports it, so none of that reaches a brain",
      from: {
        pathNot: [
          "^entities/[^/]+/src/eval/",
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$",
        ],
      },
      to: {
        path: "^entities/[^/]+/src/eval/",
      },
    },
    {
      name: "entities-can-only-import-shell-and-shared",
      severity: "error",
      comment:
        "Entity packages can only import from shell/* and shared/* packages, the published component library (packages/ui, @rizom/brain-ui), and the authoring SDK (packages/brain-sdk, @brains/sdk) that converted packages are written against",
      from: {
        path: "^entities/",
      },
      to: {
        path: "^((?!shell/|shared/|entities/|packages/ui/|packages/brain-sdk/|node_modules/).)*$",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow test files
          "^(bun:test|path|fs|fs/promises|crypto|os|url|dns/promises)$", // Allow Node.js/Bun builtins
        ],
      },
    },
    {
      name: "interfaces-can-only-import-shell-and-shared",
      severity: "error",
      comment:
        "Interfaces can only import from shell/* and shared/* packages and the authoring SDK (packages/brain-sdk, @brains/sdk) that converted packages are written against",
      from: {
        path: "^interfaces/",
        // Covered by the companion rule below with a wider builtin allowlist
        pathNot: ["^interfaces/web-chat/scripts/"],
      },
      to: {
        path: "^((?!shell/|shared/|interfaces/|packages/brain-sdk/|node_modules/).)*$",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow test files
          "^(bun:test|path|fs|fs/promises|crypto|os|url|events|net|tls|async_hooks)$", // Allow Node.js/Bun builtins
        ],
      },
    },
    {
      name: "interface-build-scripts-can-use-module-builtin",
      severity: "error",
      comment:
        "web-chat's build scripts legitimately use createRequire from the module " +
        "builtin and the shared build-only compiler; otherwise same restrictions as " +
        "interfaces-can-only-import-shell-and-shared",
      from: {
        path: "^interfaces/web-chat/scripts/",
      },
      to: {
        path: "^((?!shell/|shared/|interfaces/|node_modules/).)*$",
        pathNot: [
          "\\.(test|spec)\\.(ts|tsx|js|jsx)$", // Allow test files
          "^(bun:test|path|fs|fs/promises|crypto|os|url|module)$", // Allow Node.js/Bun builtins
          "^packages/build-tools/",
        ],
      },
    },
    {
      name: "not-to-deprecated",
      severity: "warn",
      comment: "Avoid using deprecated packages",
      from: {},
      to: {
        dependencyTypes: ["deprecated"],
      },
    },
    {
      name: "no-test-to-non-test",
      severity: "error",
      comment: "Test files should not be imported by non-test files",
      from: {
        pathNot: "\\.(test|spec)\\.(ts|tsx|js|jsx)$",
      },
      to: {
        path: "\\.(test|spec)\\.(ts|tsx|js|jsx)$",
      },
    },
  ],
  options: {
    exclude: {
      path: "(^|/)dist/",
    },
    doNotFollow: {
      path: "node_modules",
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      // Resolution-only config that mirrors the per-package `@/*` path aliases
      // (the root tsconfig.json has no paths, which made aliased imports
      // unresolvable and produced false layering violations).
      fileName: "tsconfig.depcruise.json",
    },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["bun", "types", "import", "require", "node", "default"],
    },
    reporterOptions: {
      dot: {
        collapsePattern: "node_modules/(@[^/]+/[^/]+|[^/]+)",
      },
      archi: {
        collapsePattern:
          "^(shell|shared|plugins|entities|interfaces|sites|packages)/[^/]+",
      },
      text: {
        highlightFocused: true,
      },
    },
  },
};
