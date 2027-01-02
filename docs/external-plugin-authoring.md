# External Package Authoring

Rizom extensions are declarative packages. You describe domain schemas and
behavior, default-export the resulting definition, and compose it into a Brain
with `use()`. You do not subclass a runtime plugin or work with registries,
queues, process roles, or package metadata in TypeScript.

For one package end to end, start with the [Package Quickstart](./package-quickstart.md).
This guide covers every package family. The checked
[golden packages](../packages/brain-cli/test/fixtures/public-authoring/README.md)
are complete reference source, and the [public API ledger](./public-release/AUTHORING_API_0.2.md)
states every stable contract and the rules the families share.

## The model in one minute

```text
extension package                        brain-definition package
-----------------                        ------------------------
default export: define*({...})  ───────▶  use(definition, config)
                                         defineBundle({ members })
                                         defineBrain({ plugins, bundles })
```

You own:

- domain IDs, schemas, behavior, and configuration;
- transport clients used by an interface;
- package dependencies and the public default export.

The runtime owns:

- installed package name/version and globally scoped capability names;
- schema parsing, registration order, rollback, and shutdown;
- entity persistence/search, durable job execution, HTTP hosting, caller
  permissions, conversations, attachments, and progress delivery.

## Choose the narrowest package family

| You want to…                                  | Import                    | Start with                                                                                                        |
| --------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Store typed content or derive another type    | `@rizom/brain/entities`   | [`defineEntity()`](../packages/brain-cli/test/fixtures/public-authoring/entity/src/index.ts)                      |
| Add reads, actions, resources or durable work | `@rizom/brain/services`   | [`defineServicePlugin()`](../packages/brain-cli/test/fixtures/public-authoring/service/src/index.tsx)             |
| Add Account settings, Dashboard, or Studio    | `@rizom/brain/services`   | [`operator-surface`](../packages/brain-cli/test/fixtures/public-authoring/operator-surface/src/index.ts)          |
| Add HTTP routes or a supervised event feed    | `@rizom/brain/interfaces` | [`defineInterface()`](../packages/brain-cli/test/fixtures/public-authoring/interface/src/index.ts)                |
| Connect a conversational/outbound transport   | `@rizom/brain/interfaces` | [`defineMessageInterface()`](../packages/brain-cli/test/fixtures/public-authoring/message-interface/src/index.ts) |
| Define layouts, routes, sections, and assets  | `@rizom/site`             | [`defineSite()`](../packages/brain-cli/test/fixtures/public-authoring/site/src/index.tsx)                         |
| Compose packages into one Brain               | `@rizom/brain`            | [`defineBrain()`](../packages/brain-cli/test/fixtures/public-authoring/brain-definition/src/index.ts)             |
| Test a package on the runtime                 | `@rizom/brain/testing`    | [`startTestBrain()`](../packages/brain-cli/test/fixtures/public-authoring/reminders/test/reminders.exercise.ts)   |

### Which definition do I export?

- `defineEntity()` describes one type. Export it by name for typed reads. A standalone content package default-exports `defineEntityPackage({ id, entities: [entry] })`, even for one type. A service that owns the type can instead list it in its header.
- `defineServicePlugin()` already returns a package. Default-export it directly, as you would `defineInterface()` for routes or `defineMessageInterface()` for one transport.
- Use `defineMessageInterfacePackage()` only to select several message interfaces from one config.

Use one family for one concern. A transport that needs durable work imports a
service job definition and enqueues it; it does not become a service/queue
hybrid. Backend behavior for a site is a separately composed plugin package.

## Ten-minute service package

Generate and verify a working service with its own test brain.

```bash
brain package create service @example/calendar
cd calendar
bun install
bun run verify
```

`verify` checks the source and test types, runs the tests, then builds the
package. While editing `src/index.ts`, run `bun test --watch test/index.test.ts`.
If the generated service test fails, check the direct `brain.read` result
first. If that passes, compare the caller's access level and tool name in
`brain.agentTools` with the call to `brain.agentTool`. The tool name uses
the local id, so `@example/calendar` exposes `calendar_greet`.

The steps below build a service manually. To adapt the starter to this
example, change its test to call `calendar_timezone` with `{}` and expect
`{ timezone: "UTC" }` in `data`.

### 1. Create the standalone package

```text
calendar-plugin/
├── package.json
├── tsconfig.json
└── src/
    └── index.ts
```

`package.json`:

```json
{
  "name": "@example/calendar",
  "version": "0.1.0",
  "type": "module",
  "files": ["dist"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "check": "bun check --no-script --declaration",
    "build": "tsc -p tsconfig.json",
    "prepack": "bun run build"
  },
  "peerDependencies": {
    "@rizom/brain": ">=0.2.0 <0.3.0"
  },
  "devDependencies": {
    "@rizom/brain": "0.2.0",
    "typescript": "^7.1.2"
  }
}
```

The peer range is the brains the package runs on; the exact development
dependency is the one it is built and tested against. Before `0.2.0` is
published, use the exact alpha you develop against for both.

`tsconfig.json`:

```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "declaration": true,
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src/**/*.ts"]
}
```

### 2. Declare and bind a read

`src/index.ts`:

<!-- public-authoring-example: external-calendar-service -->

```ts
import { defineRead, defineServicePlugin, z } from "@rizom/brain/services";

const timezone = defineRead({
  name: "timezone",
  description: "Return the configured calendar timezone.",
  permission: "trusted",
  input: z.object({}),
  output: z.object({ timezone: z.string() }),
});

export default defineServicePlugin(
  {
    id: "calendar",
    config: z.object({
      timezone: z.string().default("UTC"),
    }),
  },
  {
    operations: (context) => [
      timezone.bind(context, ({ config }) => ({ timezone: config.timezone })),
    ],
  },
);
```

Important details:

- import the blessed `z` from the family entry point—do not add direct `zod`;
- the first argument says what the package is (`id`, `config`, and a `setup`
  when it holds state); the second says what it does;
- `config` is authored once and inferred in every callback;
- the callback returns plain schema-valid data, not a framework wrapper;
- a dedicated read becomes `<service id>_<read name>`. Trusted and Admin callers get `calendar_timezone`; the npm scope is not part of the tool name;
- the package default is the definition object, not a constructor or factory.

Build the package with ordinary tooling:

```bash
bun install
bun run check
bun run build
bun pm pack
```

### 3. Compose it into a Brain

A separate brain-definition package imports the extension and supplies config:

<!-- public-authoring-example: external-calendar-brain -->

```ts
import calendar from "@example/calendar";
import { defineBrain, defineBundle, use } from "@rizom/brain";

const configuredCalendar = use(calendar, {
  timezone: "Europe/Amsterdam",
});

const core = defineBundle({
  id: "core",
  members: [configuredCalendar],
});

export default defineBrain({
  name: "team-calendar",
  plugins: [configuredCalendar],
  bundles: [core],
});
```

`use()` accepts a partial schema input: `brain.yaml` can supply the rest.
TypeScript checks the keys and values you provide. The runtime checks required
fields after merging configuration at startup, so test the assembled package
with `startTestBrain()`. Callbacks receive the parsed schema output. Keep secrets in instance
configuration/environment interpolation, not in package defaults.

## How the complete reference fits together

The golden packages form one reading-library example:

```text
bookmark entity ──projection──▶ reading-digest entity
       │                              ▲
       └── service job ───────────────┘
               ▲
      webhook / event daemon

campfire message interface ──▶ shared conversation + agent lifecycle
reading site              ──▶ layouts + sections + static output
reader brain               ──▶ configures and bundles every package
```

Read them in this order:

1. [Entities](../packages/brain-cli/test/fixtures/public-authoring/entity/src/index.ts)
   — schemas, inferred `EntityOf`, and a definition-to-definition projection.
2. [Service](../packages/brain-cli/test/fixtures/public-authoring/service/src/index.tsx)
   — parsed setup state, tools, a reusable durable job, typed entity access,
   progress, templates, and messaging.
3. [Generic interface](../packages/brain-cli/test/fixtures/public-authoring/interface/src/index.ts)
   — public/protocol routes, canonical callers, typed job enqueue, and a
   supervised event daemon.
4. [Message interface](../packages/brain-cli/test/fixtures/public-authoring/message-interface/src/index.ts)
   — channel declaration, authenticated inbound messages, lazy attachments,
   send/edit, and outbound delivery.
5. [Site](../packages/brain-cli/test/fixtures/public-authoring/site/src/index.tsx)
   — one-import layouts, routes, schema-backed content, entity display, CSS,
   head scripts, and assets.
6. [Brain definition](../packages/brain-cli/test/fixtures/public-authoring/brain-definition/src/index.ts)
   — typed `use()`, bundles, identity, and site composition.
7. [Operator surface](../packages/brain-cli/test/fixtures/public-authoring/operator-surface/src/index.ts)
   — encrypted Account settings, Dashboard semantics, Studio query state,
   catalogs, typed actions, and prepared confirmation.
8. [Account-settings interface](../packages/brain-cli/test/fixtures/public-authoring/account-settings-interface/src/index.ts)
   — the same settings contract in an interface with runtime-owned per-account
   daemon supervision.
9. [Profile steward](../packages/brain-cli/test/fixtures/public-authoring/profile-steward/src/index.ts)
   — the one package that writes the reader profile, and the contract it
   answers for changes.
10. [Profile import](../packages/brain-cli/test/fixtures/public-authoring/profile-import/src/index.ts)
    — an importer that asks the steward through its contract instead of
    writing the profile itself.
11. [Reminders](../packages/brain-cli/test/fixtures/public-authoring/reminders/src/index.ts)
    — one service end to end, with [its own test](../packages/brain-cli/test/fixtures/public-authoring/reminders/test/reminders.exercise.ts)
    on `@rizom/brain/testing`.

These are standalone packages with their own manifests and TypeScript configs.
CI builds, packs, installs, imports, boots, and exercises them outside the
monorepo. If prose and fixture source disagree, the fixture is authoritative.

## Family-specific rules

### Entities

Export entity definitions when another package needs typed reads or writes.
`EntityOf<typeof definition>` includes runtime-owned fields without repeating
them. Projections reference source/target definitions and write through the
typed target helper. Persistence, markdown/frontmatter validation, visibility,
search indexing, scheduling, and loop prevention stay runtime-owned.

A projection keeps rewriting the entries it wrote, until somebody else changes
one: an edit, or a change of who may read it. From then on the entry is
theirs, as one made by hand is, and the projection's writes and deletes leave
it as it is, also once its source is deleted or made private.

### The stored format

An entity is stored as a markdown file: a header and a body. The header is
flat. Each key holds a scalar (text, a number, a flag, a date, one of a set of
values) or a list of scalars, so Obsidian shows every key as a property and
an author never meets an object they cannot edit. Prose and structured copy go
in the body, as `##` sections. A type whose header would nest (an object, a
record, a list of objects) is refused when it registers. A record that is data
rather than prose, such as a form definition, is stored as a YAML file with
`config: { storage: "yaml" }`, and its file may nest.

Every path writes the same bytes for the same entity. Keys keep the order of
the file they replace, and a key the type does not name is kept as written and
reported. For a type whose header is its metadata, a key that holds its
default is left out unless the file stated it. The file of a public record
says nothing of its visibility, unless its type sets `defaultVisibility` to a
narrower one: it then states `visibility: public`.

A file is its author's. A value the type does not write says what they wrote, so
`code: 01234` and the comment above it stay through an edit of another field.
A field whose value the type's codec reads past without keeping, such as
`status: done` on a note, stays in the file too. When the codec states a value
of its own in that field, an import leaves the file untouched and reports the
file and the field.

A write is refused when its body holds words the stored document would not. The
message quotes the text and names the heading it stands under, so a codec that
reads past a text needs no check of its own. Words a codec moves to the header
count as kept.

That holds for words a person wrote. A model adds remarks, titles and comments
nobody asked for, so text the brain wrote itself is fitted to the type: what has
no place is left out and logged. A generation's result counts as the brain's
own, unless it says `bodyWrittenBy: "person"` because it was handed the text. A
job that writes with `entities.create` or `entities.update` says
`bodyWrittenBy: "brain"` when a model or another system wrote the content.
Without it the write is held to what a person's is.

The body is written under the header exactly as the codec's `encode` returns
it and is never read for a header of its own, so a body may open with a
horizontal rule (`---`). `encode` receives the body `decode` returned and
returns a body, not a whole document. When such an entity states no header
field, its file opens with an empty header (`---`, `{}`, `---`), which keeps
the body's rule from being read as the header's. A leading block counts as a
header only when a second rule closes it and it holds fields: a block of prose,
a list or a single value is body text. Blank lines above a header are ignored.

A write says what it hands in. Content is a body unless the writer says it is
a whole document: `entities.create`, `entities.update` and a create route's
`create` take `contentForm: "document"` beside `content` when the content is a
complete file whose frontmatter should be stored as written. Content given without it
is never read for a header, so a body that opens with a block of
`key: value` lines between two rules keeps that block as text. A file read
from disk or from a sync client is always a whole document. A generation's
result says the same with its key: `body` for text it or a model wrote, which
the runtime frames with the result's metadata, or `document` for a whole file
it built itself; it returns one of the two, never both.

A stored file outlives the release that wrote it. To rename or move a field,
the type's codec reads both forms and writes the new one: `decode` accepts the
old key or section as well as the new, and `encode` writes only the new. When
the brain starts, it rewrites stored rows that differ from the form their type
writes now. The rewrite changes no timestamps and queues no derived work, and
the rewritten files are exported in one commit. Keep reading the old form for
at least one minor release after the release that stops writing it.

### Entity data and templates

An entity type can declare presentation `templates` and a `feed` of its own;
the entity fixture's
[presentation canary](../packages/brain-cli/test/fixtures/public-authoring/entity/src/presentation-type-canary.ts)
shows both. Formatting that a service's work produces belongs in that service's
`templates`, and the service reads the entity from a job:

<!-- public-authoring-example: external-template-service -->

```ts
import { bookmark } from "@example/reading-entities";
import {
  defineChannel,
  defineJob,
  defineServicePlugin,
  z,
  type EntityReader,
} from "@rizom/brain/services";

const digestRequest = z.object({ bookmarkId: z.string() });
const digestResult = z.object({
  bookmarkId: z.string(),
  summary: z.string(),
});
const compileReadingDigest = defineJob({
  name: "compile-reading-digest",
  input: digestRequest,
  output: digestResult,
});
// The event the job announces, its payload typed by the channel.
const digestReady = defineChannel(
  "@example/reading-insights:digest-ready",
  digestResult.extend({ markdown: z.string() }),
);

// A helper written outside the `jobs` slot is handed the slot's `entities`.
async function summarize(
  entities: EntityReader,
  bookmarkId: string,
): Promise<z.output<typeof digestResult>> {
  const saved = await entities.get(bookmark, bookmarkId);
  if (!saved) throw new Error(`Bookmark not found: ${bookmarkId}`);
  return { bookmarkId: saved.id, summary: saved.metadata.title };
}

export default defineServicePlugin(
  { id: "reading-insights", config: z.object({}) },
  {
    templates: {
      digest: {
        schema: digestResult,
        format: ({ value }) =>
          `# ${value.summary}\n\nSource bookmark: ${value.bookmarkId}`,
      },
    },
    // The slot carries the capabilities; the handler is given the call's data.
    jobs: ({ entities, messaging, templates }) => [
      compileReadingDigest.handle(async ({ input }) => {
        const result = await summarize(entities, input.bookmarkId);
        await messaging.publish(digestReady, {
          ...result,
          markdown: templates.format("digest", result),
        });
        return result;
      }),
    ],
  },
);
```

The complete checked flow is in the [reading-insights service](../packages/brain-cli/test/fixtures/public-authoring/service/src/index.tsx).

Rules that are easy to miss:

- declare the render-data schema once; `format()` receives its parsed output;
- `templates.format("digest", value)` uses the service-local key and validates
  `value` before calling the formatter;
- the formatter is the `tools` and `jobs` slots' `templates`;
- transform an `EntityOf` value into the intended render model instead of
  coupling presentation to every persisted field;
- one template formats a value as text (`format`), renders it
  (`renderers.web`), or both; it renders only a schema that produces JSON;
- configuration-dependent text should be represented in the render value before
  formatting because template definitions are static.

Several unrelated concepts also use the word “template”:

| Concept                 | Meaning                                                                    |
| ----------------------- | -------------------------------------------------------------------------- |
| Entity `markdown` codec | Converts persisted content/metadata to and from Markdown; not presentation |
| Entity `templates`      | Presentation an entity type declares, scoped to the type                   |
| Service `templates`     | Schema-validated text formatting and web rendering for that service        |
| Site route `template`   | A `namespace:section` reference created by `sectionGroup()`                |

### Services and durable jobs

`defineJob()` is a reusable input/output contract. Bind execution inside the
owning service with `.handle()`, then call `jobs.enqueue(job, input)` from an
action, interface or tool. The runtime owns retries, deadlines,
worker execution, cancellation, progress storage, restart recovery, and result
validation.

Actions, jobs and tools use `entities` to read and write as the current caller.
Inside a running job that is whoever started it: the action or tool's caller,
the Studio or Dashboard viewer, or the caller of an interface
route. A job another package enqueued outside a request, such as from a daemon,
reads and writes with that package's own grant, which is public unless the
brain grants more. A job the service queued for itself, like an answer to
another package, runs as the service: its own types are its to read at every
visibility and to write past the action policy, which governs callers. If the
requester's account is revoked before the job runs, the job fails. A service
writes only the entity types its header's `entities` declares.

### Failures

Throw `new SdkError(code, { message, publicMessage })` for a failure the caller
should be told about. The caller gets the `code` and the `publicMessage`, or
the code's standard message: a tool answers `{ success: false, code, error }`,
a job's status carries the code, and a route answers `{ error, code }` with the
HTTP status the code names. The message stays in the brain's logs. Any other
thrown error reaches the caller as `handler_failed`.

### Contracts and stewardship

Packages talk over the message bus by contract. `defineBusContract()` declares
a request one package answers or a command every package hears; the package
exports it for the packages that ask. The owner answers in its `subscriptions`
slot with `answer(contract, handler)`, on a channel its package name owns
(`<package name>:<name>`), and an asker calls `messaging.request(contract,
request)` and reads a `BusResult`.

A package stewards the entity types its header owns: it alone writes them.
Another package that needs one changed asks the steward through a contract the
steward answers, and the steward decides by the request's `sender`. The
[profile steward](../packages/brain-cli/test/fixtures/public-authoring/profile-steward/src/index.ts)
and [importer](../packages/brain-cli/test/fixtures/public-authoring/profile-import/src/index.ts)
fixtures show both sides.

### Account settings and operator surfaces

A service or interface can declare `defineAccountSettings()`. Secret fields are
encrypted by the host; full values enter the principal-specific `forAccounts`
callback, and a service's own `accountSettings.read()` with each secret sealed.
Dashboard and Studio callbacks receive the current caller's redacted `settings`
for view data. When a server-side call needs the
full value, `accountSettings.read()` returns the caller's own settings with each
secret sealed: `reveal()` gives the value, and serialized, printed or
interpolated it is `[secret]`.

A service can independently declare `defineDashboardWidget()` and
`defineStudioWorkspace()`. Both return schema-validated semantic data: authors do
not provide React components, HTML, CSS, scripts, renderer names, or browser bundles.
Use `DashboardOperatorView` blocks for Dashboard data and `StudioWorkspaceView`
blocks for authenticated Studio operations. Studio-only capabilities include:

- optional `keywords` on a workspace, such as `["Guest AI budget", "Spending limits"]`, to help people find it with ⌘K. Supply up to 12 static, nonempty terms of at most 80 characters each. Like the page label, these can appear to anyone meeting the workspace's permission floor before the page checks access. Never include account data or secrets;
- a Zod query schema read through `query.get(schema)`, with the host owning URL
  parsing and controls: choices, and one optional free-text `search` written
  to the query when the person submits it; the schema must accept `{}` and provide its initial
  defaults so the workspace has a canonical base URL state;
- `reading` in the loader's context, which says why the data is read: `"page"`
  when a person opened the workspace, `"navigation"` when the host counts its
  badge or lists its attention without anyone having opened it; a workspace
  that remembers a visit records one only for the page;
- immutable caller-filtered action and entity catalogs;
- `publishesEntityTypes: true`, which makes the workspace the target of the
  Studio editor's publication actions for the entity types it covers; it
  requires entities or an entity catalog and the `queue`, `remove`, `retry`,
  `reorder`, and `publish` actions;
- bounded host-rendered plain text for authenticated source detail;
- semantic view heads and status plus bounded `card` groups and primary/aside
  `columns`; cards contain panels, columns contain panels or cards, and nested
  containers are rejected;
- a `detail` block, one collection beside what is open in it: `master` is a
  list, table, matrix or `columns` of sections, whose `aside` makes way while
  something is open. `queryKey` names the query field that holds the open id,
  `open.forId` repeats it, and `open.record` names the entry shown, so Studio
  offers Share and Ask beside it;
- `opens: { entityType, queryKey }`, which makes the workspace the page for one
  entity type: Studio opens an entry of that type there, with its id in
  `queryKey`, for everyone who may open the workspace. The page changes the
  entry through its actions, which the agent should have too, and links to the
  editor for the rest. The page is read again when an entry changes;
- `ask: workspaceAskOf(read, (query) => input)`, which lets people ask the brain
  about the whole page: `read` is one of the plugin's own reads that the page's
  readers may run, and the function turns the page's filters into its input.
  The brain runs that read as the person asking, each time they ask, and
  changes things through the plugin's actions; Studio never sends it what the
  page shows;
- a form `presentation`: `inline`, `disclosure` behind its button, or
  `in-place`, which shows the text in its `textarea` fields and turns
  it into the form where it stands. An input whose name ends in `revision` is
  the version the person read: a form being written in keeps it while the page
  is read again, so the action can refuse to write over someone else's change;
- typed `defineWorkspaceAction()` inputs/outputs and permission floors; an
  action's `execute` writes the service's own entity types through its
  `entities`, as the operator who invoked it and held to the action policy,
  while loaders read at the caller's visibility;
- a launch action, `launch: { origins }`, whose `execute` answers `{ url }`:
  Studio sends the operator's browser there once the runtime has checked it is
  an absolute https URL on a declared origin; with `accountSettings.claim()`
  it starts a consent flow whose `protocol` callback route redeems the claim
  and, declared with `returnTo: workspace`, answers the workspace's query input
  so the runtime sends the browser back there;
- static confirmation text or prepared confirmation bound to caller, action,
  input, revision, expiry, and one use; and
- closed external, entity, Account, Admin, Inbox, Publishing, Site, and Traffic launch
  intents resolved by the host, including Inbox detail, Chat discussion, and
  note-capture handoffs without author-supplied URLs.

A service can also declare what the brain's agent reads about its work with
`defineRead()`, bound in the `operations` slot. By default the agent is offered each read
as the tool `<package id>_<name>`, at the read's permission; `load` runs as the
caller, reads only, and answers the read's `output` schema. A Studio page's
`load` may call the same service code, so the agent and the page agree, but
the agent never reads the page.

Its actions are declared with `defineAction()` and bound in the same slot. The
agent is offered them together as the tool `<package id>_act`, one action on
up to 50 items with one confirmation for the batch, and only the actions its
caller's permission allows. Each item runs as the caller, prepared again
before it runs, and one that fails does not stop the rest. A Studio page
offers the same action through `workspaceActionOf()`.

### Share an agent tool across services

Run `brain package api capabilities` offline for the available contracts, or look one up by helper (`connections.status`) or tool (`system_connections`).

Bind the operation first. To share an agent tool, wrap that binding in the
`operations` slot. Named contributions always take the member name first and
the binding second. Leave a specialized operation unwrapped. Direct MCP keeps
the original contract either way. Import the helpers from `@rizom/brain/services`:

- `analytics.report("reading-count", readingCount.bind(context, loadCounts))` offers an object-valued read as a named report in `system_analytics`.
- `connections.status("calendar", status.bind(context, load))` offers a no-input read with a `status` string through `system_connections`.
- `connections.disconnect("calendar", forget.bind(context, run))` offers a confirmed no-input action returning `{ disconnected: boolean }` through `system_disconnect`. Keep distinct credentials under distinct names.
- `transition(move.bind(context, run))` contributes an action declared on a lifecycle, taking `entityType` and `entityId`, to `system_transition`. The action name is the default selector. If two workflows use the same verb, use `transition("start-review", move.bind(context, run))`. The lifecycle still checks the original step.
- `capacityDetail("storage", usage.bind(context, load))` adds an Admin-only no-input read to `system_capacity` under `details.storage`.

For a new family, publish `defineAgentCapability({ name, kind, description, input, output })` once. Use `kind: "read"` or `kind: "action"`. Each service imports that object, declares its own operation using `family.input` and `family.output`, then returns `family.bind("member", operation.bind(context, handler))`. Use lower-case, hyphen-separated names. Duplicate members, competing definitions and independently recreated schemas fail registration. The agent sees `capability_<name>` with `{ member, params }` for reads (omit `params` for empty input) or `{ action, items }` for actions. Direct MCP keeps each original name and schema. The brain still checks permissions, item inputs, caller and confirmation at execution.

See the [shared definition and first provider](../packages/brain-cli/test/fixtures/public-authoring/reminders/src/due-work.ts) and [second provider and contract test](../packages/brain-cli/test/fixtures/public-authoring/reminders/test/due-work.exercise.ts). `startTestBrain()` exposes `agentCapabilities(level)` for visible contributions and their source operations, `agentTools(level)` for tool names and `agentTool(level, name, input)` to invoke one.

Widgets and workspaces do not reference or discover each other. A missing
optional host is a true no-op, and execution-only workers do not bind operator
callbacks. See the checked [operator fixture](../packages/brain-cli/test/fixtures/public-authoring/operator-surface/src/index.ts)
for a complete cast-free package and its [capability inventory](../packages/brain-cli/test/fixtures/public-authoring/operator-surface/CAPABILITY_INVENTORY.md)
for the built-in operator surfaces each contract covers.

### Generic interfaces

`defineInterface(header, behavior)` takes two arguments, as a service does: the
header names the interface, its config and account settings, and its `setup`;
the behavior's `routes` and `daemons` read the `state` setup returns. Setup is
given `runtimeState`, kept under the owning package.

Use `{ kind: "public" }` only for genuinely unauthenticated routes. For a
protocol-authenticated route, `protocol({ authenticate })` returns the external
identity or `null`; the runtime derives the canonical actor, permission, and
Anchor status supplied as `caller`.

Long-lived listeners are `defineDaemon()` tasks. Respect `signal`, emit
`health.ready()` only when usable, and report degraded-but-running states with
`health.warning()`. Daemons run in the web process; imported durable jobs run in
workers.

### Message interfaces

`defineMessageInterface(header, behavior)` takes two arguments too: the channel
and `setup` belong to the header, and `listen`, `send`, `edit`, `deliver` and
`daemons` to the behavior. A package that runs several message interfaces from one
config declares them with `defineMessageInterfacePackage()`. Declare the channel and
recipient schema once. A conversational listener calls
`messages.receiveAuthenticated()` with normalized sender/channel/text and a
lazy attachment function. Implement `send` and optional `edit`; implement
`deliver` for manual outbound delivery. Conversation mapping, permissions,
confirmation routing, attachment policy, progress, and shutdown are not
transport responsibilities. Send the platform's own user id as the sender's
`id`: it is what an Admin attaches to a person in People. A sender attached to a
person has that person's role, and none once the person is suspended. The
permission rules of the brain decide for everyone else.

### Sites

Site authors import only `@rizom/site` (plus React for JSX). The structural
definition never embeds a runtime plugin. See [External Site and Theme
Authoring](./external-site-authoring.md) for package metadata and the full site
example.

## Testing a package

`@rizom/brain/testing` runs a package's own tests on the runtime itself.
`startTestBrain({ plugins: [use(definition)] })` starts a brain in the test's
process, on the runtime's own services and a temporary storage of its own, and
runs the packages under the name the working directory's `package.json` gives
them. Start with the operation, then test the agent or direct tool contract separately:

- `await brain.read(timezone, {}, { level: "trusted" })` calls the bound read. A successful answer has typed `data`. Pass the original definition, not a copy. If multiple services bind it, supply `pluginId` in the options. Both reads and actions default to Admin and accept an abort `signal`.
- `await brain.action(archive, { id: "milk" })` takes one item or an array. If `"needsConfirmation" in result`, inspect `result.preview` and call `await result.approve()` or `result.reject()`. The proposal holds the original caller and items. Reusing it cannot repeat the write. Check each completed item's `status` before reading `output`.
- `brain.operations("trusted")` lists the visible reads and actions, including their agent tool, optional shared member and confirmation policy. `agentTool` tests the actual permission-specific route. `tool` calls the direct tool as Admin. These two raw calls return approval summaries only.

The test brain also asks
contracts as the brain itself, serves routes, reads stored entities and waits
for queued jobs. It reaches no AI provider. The [Package Quickstart](./package-quickstart.md)
shows a complete test, and the
[reminders test](../packages/brain-cli/test/fixtures/public-authoring/reminders/test/reminders.exercise.ts)
drives a tool, a contract, a route and a job together.

For a low-level tool declared at module scope, return that object from `tools: () => [greet]` and call `await brain.tool(greet, { name: "Ada" })`. The test gets input checking and inferred `data` after narrowing to a successful answer. Pass the same object, not a copy. For closures built inside `tools`, deliberately invalid input, or a definition shared by two services, use the scoped string name instead.

## Packaging checklist

Before publishing an external package:

- default-export exactly one canonical `define*` result;
- publish built JavaScript and declarations through `exports`;
- declare the first compatible Brain version as a peer lower bound and use an
  exact development version;
- keep ordinary transport/domain libraries in `dependencies`;
- import only public `@rizom/*` entry points—never private `@brains/*`;
- do not import a package manifest or repeat package name/version in source;
- do not add direct `zod`, runtime classes, registries, queue types, shell
  objects, or process-role branches;
- run the package's own tests with `@rizom/brain/testing`;
- pack and install the tarball in a clean consumer before publishing.

## Common mistakes

| Symptom                                               | Correction                                                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Config is typed as optional after declaring a default | Use callback `config`; it is inferred as parsed `z.output`, while `use()` accepts partial `z.input` |
| Tool/job/entity names include a package prefix        | Use local domain names; runtime scoping adds the installed package identity                         |
| An interface manually constructs permission facts     | Return the authenticated transport identity and use the runtime-supplied `caller`                   |
| A listener never shuts down                           | Subscribe cleanup to the supplied `AbortSignal`                                                     |
| Durable work runs inside an HTTP handler              | Import a `defineJob()` contract and enqueue it                                                      |
| A widget or workspace returns JSX, HTML, or a URL     | Return a closed semantic view and typed host launch intent                                          |
| Studio filters are parsed manually                    | Declare a query schema and read it with `query.get(schema)`                                         |
| A site needs backend behavior                         | Compose a separate focused plugin package; do not put `plugin` in `defineSite()`                    |
| Types leak `@brains/*` in generated declarations      | Replace private types with public family contracts before publishing                                |

## Removed alpha shapes

Stable `0.2.x` does not load plugin subclasses, tuple factories, default plugin
functions, named `plugin` factories, or `brain.yaml` package declarations. Move
package imports into a brain-definition package and compose default definitions
with `use()`. The [alpha migration guide](./public-release/AUTHORING_0.2_MIGRATION.md)
lists every corrected signature.
