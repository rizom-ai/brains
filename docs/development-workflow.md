# Development Workflow

This document outlines the development workflow and best practices for the Brains project.

## Development Setup

### Prerequisites

- **Bun**: Version 1.5.0 or later
- **Node.js**: Version 24.18+ (repository tooling; application runtime remains Bun)
- **Git**: For version control
- **SQLite**: Included with most systems

### Initial Setup

```bash
# Clone the repository
git clone https://github.com/rizom-ai/brains.git
cd brains

# Install dependencies
bun install

# Boot the personal test app with the local CLI and UI.
(cd packages/brain-cli && sh scripts/start-test-app.sh personal)
```

### Development Tools

Recommended VS Code extensions:

- **Prettier**: Format on save; with no Prettier config in the repo its defaults match `bun fmt`
- **Bun for Visual Studio Code**: Bun runtime support
- **TypeScript and JavaScript**: Enhanced language support

### Monorepo Commands

```bash
# Typecheck everything
bun run typecheck

# Run all tests
bun run test

# Load the workspace's test configuration and preloads
(cd plugins/studio && bun test test/entity-hierarchy.test.ts)

# Lint everything
bun run lint

# Check markdown link health
bun run docs:links
```

## Development walkthroughs

Run these commands from the repository root. The examples use the checked-in public authoring fixtures and the Studio source.

### Add an entity type

Start with the [reading library](../packages/brain-cli/test/fixtures/public-authoring/entity/src/index.ts). Follow `bookmark` from its definition to the package export.

1. In your package, import `defineEntity`, `defineEntityPackage`, `z` and `EntityOf` from `@rizom/brain/entities`. Give the new type a stable name and a purpose. Declare searchable fields in its metadata schema. Keep the body in Markdown.
2. Export the definition and derive its TypeScript type with `EntityOf<typeof bookmark>`, substituting your definition. The runtime supplies identity, visibility and timestamps.
3. Include the definition in the default package's `entities` array. Register the package in your instance using the [plugin authoring guide](./external-plugin-authoring.md). For derived records, follow `bookmarkDigest` and carry the source visibility through the write.
4. Create an entry, reload it and check that the body and metadata survive. Try invalid metadata and verify that a public reader cannot see a restricted entry.

### Trace a Studio Library request

1. Open Library, choose a type and search. In the browser network panel, inspect the `hierarchy` request. Compare its type, query and offset with the address bar.
2. Follow `entityListQueryOptions` in `plugins/studio/ui-react/src/queries.ts` to `fetchEntities` in the adjacent `api.ts`. Check which principal and cancellation signal the request uses.
3. Follow the route in `plugins/studio/src/entity-routes.ts` to `handleGetEntityHierarchy` in `editor-entity-read.ts`. This is where type access, principal and filters are checked. For an ordinary folder, follow `queryEntityHierarchy` into `shell/entity-service/src/entity-hierarchy-query.ts`.
4. Compare the response rows and total with the list. If they differ, check the selected project and cached query key. If the response itself is wrong, run the route and storage tests separately.

```bash
(cd plugins/studio && bun test test/entity-hierarchy.test.ts)
(cd shell/entity-service && bun test test/entity-hierarchy.test.ts)
```

### Implement a durable background job

Follow `compileReadingDigest` in the [reading insights service](../packages/brain-cli/test/fixtures/public-authoring/service/src/index.tsx).

1. Use `defineJob` from `@rizom/brain/services` to declare a stable name, input and result schemas, deadline and retry policy. Pass the bookmark ID so the worker can read current content.
2. Bind the handler with `.handle` in the service's jobs list. Check `signal`, report progress and read the entity through the service context. Make writes safe to repeat after a retry.
3. Enqueue the same definition with `jobs.enqueue` and return the job ID. Follow the fixture's `reading-digest-status` tool to retrieve the result with `jobs.status`.
4. Test a successful result, a missing bookmark and cancellation. Verify retries leave one output. After changing the public API, check the packaged examples with `bun run surface:check`.

## Iteration Cycles

The project follows a small, incremental iteration cycle approach to ensure quality and maintain stability.

### Small, Focused Changes

- Work on one small, focused change at a time
- Avoid creating or modifying multiple files in a single change
- Each change should represent a logical unit of functionality
- Keep code changes small and focused for easier review and testing

### Continuous Quality Checks

Start with the affected workspace. Run `bun run typecheck` and
`bun test path/to/specific/test.ts` there. Run `bun run lint` from the root.
For shared contracts, check the workspaces that consume them too. Use
`bun run test` at the root for the full workspace test run.
For documentation links or manifest changes, run `bun run docs:check`.

### Commit Strategy

- Commit frequently with clear, descriptive messages
- Follow conventional commit format where applicable:
  - `feat:` for new features
  - `fix:` for bug fixes
  - `refactor:` for code changes that neither fix bugs nor add features
  - `docs:` for documentation changes
  - `test:` for adding or modifying tests
  - `chore:` for maintenance tasks
- Keep commits focused on specific changes
- Include references to issues or documentation where appropriate

## CI/CD Integration

The project maintains the existing CI/CD workflows from the original project.

### GitHub Actions

- The existing GitHub Actions workflows are maintained for the new architecture
- CI runs include:
  - Linting
  - Type checking
  - Unit tests
  - Build verification
- Run the same checks locally before merging a feature branch into `main`

### Husky Hooks

The project uses Husky hooks to enforce quality checks before commits:

- **pre-commit**: Runs linting and formatting checks
- **pre-push**: Runs type checking and tests

Do not bypass hooks. Fix the failing checks instead.

## Environment Management

### Environment Variables

- Brain instances use `.env` files for secret configuration
- `brain init` scaffolds a `.env.example` into the brain directory; use it as the
  template (there is no committed `.env.example` at the monorepo root)
- Never commit actual `.env` files
- Environment variables are validated using Zod schemas

### Required Environment Variables

```bash
# AI Service — one key per provider; set the ones your models use.
# The default chat, image and embedding models are OpenAI's.
OPENAI_API_KEY=your-openai-key
# ANTHROPIC_API_KEY=your-anthropic-key
# GOOGLE_GENERATIVE_AI_API_KEY=your-google-key

# Optional: git-backed sync of brain content
GIT_SYNC_TOKEN=ghp_...

# Optional static token for MCP HTTP clients: local development only; a production brain refuses it
MCP_AUTH_TOKEN=...

# Optional: Discord interface
DISCORD_BOT_TOKEN=...

# Optional: Cloudflare Origin CA bootstrap
CF_API_TOKEN=...
CF_ZONE_ID=...
```

All non-secret config (domain, ports, repos, plugin overrides) belongs in `brain.yaml`, not `.env`. See `docs/brain-model.md` for the split.

### Managing .env Files

1. In the brain directory, keep any existing `.env` from `brain init`. If missing, create it and run `chmod 600 .env`. Use `.env.example` as a reference.
2. Add required API keys and configuration values
3. For production, use environment-specific .env files (.env.production)
4. For CI/CD, set up environment variables in GitHub repository settings

## Package Management and Monorepo

The project uses Turborepo with Bun workspaces for package management:

### Package Organization

The main workspace areas are:

```
shell/*       # Core runtime, orchestration, and services
shared/*      # Utilities, themes, UI, test helpers
entities/*    # Entity packages (defineEntityPackage)
plugins/*     # Services (defineServicePlugin)
interfaces/*  # Interfaces (defineInterface, defineMessageInterface)
sites/*       # Site packages
packages/*    # Brain CLI, model and standalone packages
```

For the current package map and architecture boundaries, prefer:

- `docs/architecture-overview.md`
- `docs/architecture/package-structure.md`
- the root `package.json` workspace list

### Working with Turborepo

Common commands for monorepo management:

```bash
# Build all packages
bun run build

# Run tests across all packages
bun run test

# Run linting across all packages
bun run lint
bun run lint:fix  # Auto-fix issues

# Type checking
bun run typecheck

# Run specific task in specific package
bun run --filter @brains/entity-service test
bun run --filter @brains/studio build

# Install dependencies
bun install  # Installs all workspace dependencies
```

### Package Dependencies

- Use workspace protocol for internal dependencies: `"@brains/utils": "workspace:*"`
- Keep external dependencies at the package level where they're used
- Shared configuration packages use peer dependencies

## Testing Strategy

### Test Focus

- Prefer the smallest relevant check set first
- Test behavior, not implementation details
- Mock external dependencies where practical
- Keep tests minimal but effective
- Use evals when the behavior is model- or transcript-shaped rather than purely unit-level

### Test Organization

- Tests should mirror the directory structure of the source code when practical
- Test files should be named with `.test.ts` suffix
- Use descriptive test names that explain the expected behavior
- For canonical agent behavior, run suites from `packages/brain-cli`, not directly from `shell/ai-evaluation`

### Canonical eval workflow

Model-backed evals require explicit authorization. When authorized, use the package entrypoint:

```bash
cd packages/brain-cli
bun run eval
```

Useful variants:

```bash
# Skip the LLM judge when judge credentials are unavailable
bun run eval --skip-llm-judge

# Run one or a few targeted cases
bun run eval --skip-llm-judge --test tool-invocation-agent-approve

# Reduce flakiness for broad runs
bun run eval --skip-llm-judge --max-parallel 1

# Judge model behaviour by pass rate over independent runs (models: path)
bun run eval --samples 5 --min-pass-rate 0.8
```

`bun run eval` builds the brain first, so a run evaluates the current source rather than the last build. Each suite in `brain.eval.yaml` boots one composition and runs the cases tagged for it (`recipe-<suite>`): `headless`, `personal`, `professional`, `providers`, `network`, `team` and `docs`. `network` uses the eval process's simulated peer brains and saved pages. The model and judge still use their configured providers; `--skip-llm-judge` skips only the judge.

```bash
bun run eval --suite network
```

Before changing tool discovery, inspect `bun run eval --suite personal --tool-coverage`. It lists the registered Admin tools individually required by an assertion, those allowed as alternatives, and those only forbidden. Registration does not guarantee availability on a particular turn. A prohibition is not evidence the model can find the tool.

For a paid discovery comparison, use the same model, judge, sample count and pass threshold before and after. From `packages/brain-cli`, run `bun run eval --suite personal --samples 1 --min-pass-rate 1` and repeat for Team. For focused runs use `--test` with the relevant discovery case IDs, not `--tags discovery`: a tag override replaces the suite filter. The discovery cases include role changes, shared conversations, confirmation cancellation, ambiguous requests, Dutch follow-ups and switches between services. The external evaluation actor has no local Admin account; a group write must fail at that boundary. The registered-Admin success path is exercised in `plugins/admin/test/agent-surface.test.ts`.

Archive `eval-results/latest.json` and `eval-results/model-comparison.json` privately after each run. Comparison diagnostics count behavioral and efficiency failures separately; a case can fail both and neither is waived. The first input is the average first model request per observed turn, including its tools and history. Inspect `turnResults[].metrics.modelCalls` for subsequent calls and cache reads. Estimates use the repository's model rates, not an invoice. Missing telemetry or an unpriced call is not free. Compare whole-task tokens, calls and latency as well as the first input; discovery can add a model step.

For MCP parity, run the same cases on fresh direct-agent and in-process basic MCP brains. From `packages/brain-cli`, with provider access approved:

```bash
compare_eval() {
  bun run eval --suite "$1" --test "$2" &&
    bun run eval --suite "$1" --test "$2" --mcp-basic
}
compare_eval headless job-status-recovery,tool-invocation-job-status-dispute,tool-invocation-system-job-status
compare_eval personal confirmation-recovery,mcp-long-note-update,mcp-verbatim-create,mcp-verbatim-update
compare_eval team team-tool-directory-sync-status,team-permission-public-save-note-denied
```

Compare case IDs, tool arguments, refusal and confirmation outcomes, and stored changes, not exact prose. An agent error fails its turn; it must not discard later turns. In-process MCP observes the brain's own turn events for tool assertions. A remote `--url` client cannot observe them. Do not use remote MCP for trace assertions or basic MCP for attachment cases.

Cases tagged `requires-supervised-git` need the supervised Git broker, which an in-process eval brain does not run. They run against the publishing test app through its MCP endpoint, authenticated with a local development token:

```bash
# Terminal 1: needs OPENAI_API_KEY, from the environment or test-apps/publishing/.env;
# the app seeds itself and creates its local git remote on first boot
MCP_AUTH_TOKEN=dev-token sh scripts/start-test-app.sh publishing

# Terminal 2
MCP_AUTH_TOKEN=dev-token bun run eval:git
```

`--mcp-basic --url` evaluates any running brain this way. Its static token is a non-Anchor Admin, so cases that need another caller are refused.

### Plugin evals

A package's plugin evals live in `evals/` and run with the package's `bun run eval`. `evals/eval.yaml` names the plugin they run against:

```yaml
plugin: "@brains/faq" # the module to import
export: default # the export providing the plugin; the default export when omitted
pluginId: faq # the plugin id the canonical brain installs the package under
ownedTypePluginId: faq-entity # where a service keeping its type's id installs that type
model: gpt-5.4-mini
config: {} # optional, passed to the package, plugin class or factory
```

The loader takes only the named export, so adding an export never changes which plugin the evals run against. An export that is a plugin package definition, such as a declarative entity package's default export, is instantiated with `config`, as a brain installs it. `pluginId: wishlist` installs a first-party entity package under the plugin id the canonical brain keeps for it. A first-party service that keeps an id its own type has, as faq does, also names where that type installs (`ownedTypePluginId: faq-entity`), as the canonical brain installs it. Each plugin test case addresses its handler by that plugin's id (`plugin: faq`). A plugin that exists only for its evals, such as the SWOT eval plugin, is served from an eval-only `./eval` subpath (`src/eval/`), which production code never imports.

### Example Unit Tests

Testing a plugin with the provided harness:

```typescript
import { describe, it, expect, beforeEach } from "bun:test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createServicePluginHarness } from "@brains/plugins/test";
import faqPackage from "../src";

describe("the faq package", () => {
  let harness: ReturnType<typeof createServicePluginHarness>;

  beforeEach(async () => {
    harness = createServicePluginHarness();
    for (const plugin of instantiatePluginPackageDefinition(
      faqPackage,
      {},
      { name: "@brains/faq", version: "0.0.0" },
      { pluginId: "faq", ownedTypePluginId: "faq-entity" },
    ))
      await harness.installPlugin(plugin);
  });

  it("registers the faq entity type on install", async () => {
    expect(harness.getRegisteredEntityTypes()).toContain("faq");
  });
});
```

Testing a service component:

```typescript
import { describe, it, expect, beforeEach } from "bun:test";
import { EntityService } from "../src";
import { createMockDatabase } from "../test/helpers";

describe("EntityService", () => {
  let entityService: EntityService;

  beforeEach(() => {
    const db = createMockDatabase();
    entityService = EntityService.createFresh({ db });
  });

  it("should create and retrieve entities", async () => {
    const entity = {
      entityType: "link",
      title: "Test Link",
      content: "Test content",
    };

    const { entityId } = await entityService.createEntity({ entity });
    expect(entityId).toBeTruthy();

    const retrieved = await entityService.getEntity({
      entityType: "link",
      id: entityId,
    });
    expect(retrieved).toMatchObject(entity);
  });
});
```

## Documentation

### Documentation-First Approach

1. Write or update documentation before implementing
2. Keep implementation aligned with documentation
3. Reference documentation in code where applicable

### JSDoc Comments

Add comprehensive JSDoc comments for all public methods and interfaces:

```typescript
/**
 * Processes a natural language query using the entity model
 *
 * @param query - The user's natural language query
 * @param options - Optional settings for query processing
 * @returns The query result with structured data
 * @throws Error if the query cannot be processed
 */
async processQuery<T = unknown>(query: string, options?: QueryOptions<T>): Promise<QueryResult<T>>
```

## Review Process

### Merge-to-main Workflow

This repo does not use pull requests. Work happens in a local feature branch or
worktree and is merged directly into `main`:

- Keep each branch small and focused on a specific change
- Run the local checks (`bun run typecheck`, `bun run test`, `bun run lint`)
  before merging; the husky hooks enforce this on commit/push
- Merge the feature branch into `main` locally, then push `main`
- Include context and reasoning in commit messages; reference relevant
  documentation where helpful

### Code Review Checklist

When reviewing code, check for:

1. Adherence to architectural principles
2. Component Interface Standardization pattern usage
3. Proper error handling
4. Comprehensive testing
5. Documentation updates
6. Performance considerations

## Troubleshooting

### Common Issues

- **Type errors**: Ensure interfaces are properly defined and implementations match
- **Test failures**: Check that mocks are correctly set up and reset between tests
- **Build errors**: Verify package.json configurations and dependencies
- **Runtime errors**: Check for proper error handling and fallback strategies

### Getting Help

If you encounter issues:

1. Check the existing documentation under `docs/` and per-package READMEs
2. Review test files for expected behavior
3. Run `bunx turbo typecheck` and `bun run test` to surface schema/contract drift
4. Check the issue tracker on GitHub
