---
title: "brain.yaml Reference"
section: "Run a brain"
order: 110
slug: "brain-yaml-reference"
description: "The main configuration file"
---

# brain.yaml Reference

`brain.yaml` is the instance-owned configuration for the canonical brain. It selects fixed capability bundles and applies explicit instance overrides. It does not select a built-in model or preset.

## Example

```yaml
brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
domain: example.com

bundles:
  - core
  - media
  - automation
  - web
  - chat
  - site
  - publishing
  - federation

add:
  - docs
remove:
  - newsletter

site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"

admins:
  - "discord:123456789"
anchors:
  - "discord:123456789"

plugins:
  directory-sync:
    seedContentPath: ./seed-content
    git:
      repo: your-org/brain-data
      authToken: ${GIT_SYNC_TOKEN}
```

## Canonical selection

### `brain`

Optional for the canonical definition. These are equivalent:

```yaml
brain: brain
```

```yaml
brain: "@rizom/brain/model"
```

When omitted, the runtime uses the canonical definition. The generated Kamal deploy still needs it: its config step reads `brain` and `domain` from `brain.yaml` and fails when either is missing, so keep the `brain: brain` line that `brain init` writes.

A scoped package name selects an external definition instead (see [Plugins](#plugins)). Bare legacy names and internal `@brains/*` definition packages are rejected.

### `bundleContract`

Required by the canonical definition:

```yaml
bundleContract: capability-bundles-v1
```

The contract is separate from the bundle IDs because names such as `core` and `site` existed before the capability taxonomy with different meanings. The runtime rejects a missing or different contract before bundle resolution, preventing an old `brain.yaml` from silently changing behavior under a new image.

### <a name="bundles"></a>`bundles`

Required for the canonical definition. Select one or more fixed bundles:

| Bundle       | Members                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core`       | `profile`, `prompt`, `conflict`, `style-guide`, `directory-sync`, `note`, `refined-note`, `link`, `topics`, `unified-inbox`, `mcp`, `a2a`, `agents` |
| `media`      | `document`, `image`                                                                                                                                 |
| `automation` | `playbooks`, `onboarding`                                                                                                                           |
| `web`        | `auth-service`, `admin`, `dashboard`, `studio`, `webdav`                                                                                            |
| `chat`       | `chat`, `web-chat`, `ask-content`, `email`, `notifications`, `conversation-memory`, `faq`                                                           |
| `site`       | `site-info`, `site-content`, `site-builder`, `form`, `analytics`                                                                                    |
| `publishing` | `blog`, `series`, `portfolio`, `decks`, `content-pipeline`, `social-media`, `newsletter`, `stock-photo`                                             |
| `federation` | `atproto`, `references`                                                                                                                             |
| `matrix`     | `matrix-server`, the brain's own Matrix homeserver at its domain                                                                                    |
| `team`       | no members; shared-memory and trusted-collaboration policy over members selected elsewhere                                                          |

In short: `core` is identity, markdown knowledge, conflicts, the Inbox, MCP stdio, A2A, and agent discovery; `web` is authentication, Admin, Dashboard, Studio, and the WebDAV drive; `chat` is platform chat (Discord, Slack, Matrix), web chat and public Ask, email, notifications, conversation memory, and FAQ capture; `federation` is AT Protocol publication and references to what other brains publish. The lexicon registry (`atproto-registry`) is in no bundle.

Bundle effects compose in canonical definition order, not YAML list order.

```yaml
bundles:
  - core
  - media
  - automation
  - web
  - chat
  - site
  - team
add:
  - docs
```

### `add` / `remove`

Adjust individual catalog members after bundle composition. `remove` closes that member's config, permissions, instructions, and eval contributions.

These catalog members belong to no bundle and are selected only with `add`: `action-board`, `assessment`, `atproto-registry`, `book`, `calendar`, `contact`, `docs`, `email-workflows`, `guides`, `linkedin-import`, `method`, `oauth-broker`, `quiz`, `seminar`, and `wishlist`.

```yaml
add:
  - assessment
remove:
  - analytics
```

Arrays are replaced explicitly; the runtime does not generically merge arrays.

## Identity and runtime fields

### `anchor`

Select the instance's anchor profile flavor:

```yaml
anchor: person # person | team | organization
```

### `name`

Override the runtime instance name.

### `kind`

Select an optional semantic profile kind from the composed catalog: `professional`, `team`, or `organization`. The `personal` and `professional` recipes select `professional`, the `team` recipe selects `team`, and `headless` sets no kind; omit `kind` only when the base profile fields are sufficient. `anchor` controls ownership flavor, while `kind` selects the validated profile field extension.

### `domain`, `port`, `database`

Override deployment domain, production port, or database URL. `port` is the port the brain's HTTP host listens on (default `8080`); the preview site shares it.

### `http`

How the runtime serves HTTP. Every field is optional.

```yaml
http:
  enabled: true # default: whether a selected bundle hosts HTTP (web, matrix)
  preview: true # default: whether a site builder runs
  hostname: 127.0.0.1 # bind address; default: all interfaces
  productionDistDir: ./dist/site-production # only for a site no site builder writes
  previewDistDir: ./dist/site-preview
  sharedImagesDir: ./dist/images
  edgeCacheSeconds: 300 # let a CDN keep production pages; default: off
  proxy: cloudflare # what is in front: cloudflare (default), reverse-proxy or none
```

With `edgeCacheSeconds`, production site pages send `CDN-Cache-Control: max-age=<seconds>` and browsers keep them a minute. A route's own response never carries it, so forms and sign-in pages stay uncached. On Cloudflare, pair it with one cache rule for the host ("eligible for cache", respecting origin headers, no path list) and the `cloudflare-cache` plugin, which empties the zone after each production build.

`proxy` says which header names a visitor, for the per-visitor limits on sign-in, forms and other public routes. See [Proxy in front](/docs/deployment-guide#proxy-in-front).

A site builder's own output directories are the ones served; an `http` directory that names another one is refused at start. `plugins.webserver` and `add`/`remove: [webserver]` are retired and refused.

### <a name="model"></a>`model`

Select the AI text model. This field is unrelated to the retired built-in brain models.

```yaml
model: anthropic:claude-haiku-4-5-20251001
reasoningEffort: low
```

An explicit `provider:` prefix selects the provider; a bare name is matched to one. Supported providers are `anthropic`, `openai`, `google` and `local` (the model runtime, below); any other prefix fails config validation.

### `ownerModels`

An optional per-role policy for **Studio → Settings → Models**. Omit a role to keep it deployment-managed. An exact ID such as `openai:gpt-5.6-luna` permits only that model; `openai:*` delegates compatible models in that provider’s catalog for that task. Existing exact lists stay exact. To offer more models, an operator can add IDs or a provider wildcard and restart.

```yaml
ownerModels:
  allowRestart: true
  model: ["openai:*", "anthropic:claude-haiku-4-5-20251001", "local:*"]
  embeddingModel:
    [
      "openai:text-embedding-3-small",
      "openai:text-embedding-3-large",
      "local:embeddinggemma-2:270m",
    ]
  reasoningEffort: [low, medium, high]
  answerModel: ["local:qwen3:4b"]
  visionModel: ["local:gemma3:4b"]
  imageModel: ["openai:gpt-image-2"]
```

Keep working deployment defaults and their keys: the Brain must pass startup checks before it can open Studio. The deployment controls `modelRuntime.url` and must provision local models before offering them. The list does not install or download models. **Check local runtime** asks for its model list, not a generation.

New non-headless scaffolds enable catalog discovery for conversation (OpenAI, Anthropic, Google and configured local runtimes), embeddings (OpenAI and local, limited to supported index profiles) and image generation (OpenAI and Google). Reasoning effort and local writing and vision stay explicit lists. A wildcard includes future matching models and is not a spending limit. Use exact names for tighter control.

Open **Change** to search all eligible models for a task. **Manage AI providers** on the same page holds shared credentials. You can also connect directly in the picker. Testing and saving keys request the model list without sending Brain content. Deployment keys are read-only and take precedence. Saving a key alone does not select a model. Switch away and restart before pausing or disconnecting a key in use.

For wildcards, opening the picker requests catalogs from the relevant connected providers. The Brain filters model families and available task metadata, then checks catalog membership again before saving a new dynamic selection. A failed catalog does not block other providers or exact choices. Startup and index progress checks do not require catalog access. Catalog inclusion does not establish tool support, quotas or successful inference. Selecting a cloud model can send content to that provider and incur charges.

`allowRestart: true` lets Admins apply pending model settings on a supervised `brain start`. New non-headless scaffolds opt in; omit this flag to reserve restarts for the operator. The supervisor stops both roles gracefully and starts web before worker, retaining the Git broker. This briefly interrupts service and can end active conversations. The request is refused while indexing or a job is processing; saved settings remain pending. Check startup logs if the Brain does not reconnect. This is not a deployment or schema migration: restart normally for code or YAML changes.

Use the same stable `BRAIN_ENCRYPTION_KEY` for all processes. Settings are encrypted, separate from YAML, and staged until both roles restart. A worker-only restart does not apply them. Changing the embedding model requires confirmation and rebuilds the full index; Studio shows progress. Back up the database and key separately. Restore the original policy and key if a saved choice becomes unreadable or is no longer allowed. To recover with deployment defaults, remove `ownerModels` and restart; this can also rebuild the index. It does not forget the encrypted settings, which return if you delegate again.

### <a name="embeddingmodel"></a>`embeddingModel`

Select the model that builds the semantic index. Defaults to `openai:text-embedding-3-small`; `openai:text-embedding-3-large`, `local:embeddinggemma-2:270m` and `local:nomic-embed-text:v1.5` are also supported, and any other model fails config validation.

```yaml
embeddingModel: openai:text-embedding-3-large
```

A `local:` model is served by the model runtime at `modelRuntime.url`: any server that implements the OpenAI-compatible `/v1/embeddings` API, such as Ollama. A `local:` model without `modelRuntime.url` fails config validation.

```yaml
embeddingModel: local:embeddinggemma-2:270m
modelRuntime:
  url: http://localhost:11434
```

A deployed brain needs no `modelRuntime.url`: when `brain.yaml` names a `local:` model, the generated Kamal deploy pulls it into `/opt/brain-models` on the server, runs a `models` accessory beside the brain and gives the brain its address. The accessory is Ollama `0.40.18` with `OLLAMA_CONTEXT_LENGTH=32768`. The deploy pulls the `local:` models named as `model`, `embeddingModel`, `answerModel`, and `visionModel`; a `local:` `imageModel` is not pulled (see below). A brain without a `local:` model deploys without the accessory.

To run EmbeddingGemma 2 on a development machine:

```sh
ollama pull embeddinggemma-2:270m
ollama serve
```

A `local:` text model (`model: local:qwen3:14b`) needs the runtime to serve a context long enough for agent prompts, which run to about 28k tokens; Ollama's default cuts them silently. A brain whose `model` and `embeddingModel` are both `local:` starts without a provider key. Local text models are less reliable than the cloud default on long edits: on the reference test bed they still fail rewriting documents of 7 KB and 17 KB that the default model handles.

```sh
ollama pull qwen3:14b
OLLAMA_CONTEXT_LENGTH=32768 ollama serve
```

**If the first Chat question is slow:** a local runtime with prompt caching can read the Admin Anchor’s instructions and tool definitions while you get started. To opt in on a dedicated machine:

```yaml
model: local:qwen3:8b
modelRuntime:
  url: http://127.0.0.1:8080
  prepareAnchorChat: true
```

This is off by default. It runs only for a `local:` chat model at an HTTP loopback address (`127.0.0.1` or `[::1]`, with an optional port and no path). At startup the serving process requests one output token and discards it. The request includes the Brain’s identity, Anchor profile, instructions and available Admin tool definitions, not a question, conversation history or search results. It cannot execute tools. Chat still checks each caller’s permissions.

This moves work earlier, not out of the runtime. Startup doesn’t wait for it, but a question can queue behind it. It uses compute even if nobody opens Chat. Leave it off on shared or metered runtimes. It helps only if the runtime keeps the same prompt prefix for the next turn. Other callers, a new UTC day, changed instructions or tools, or cache eviction can mean a fresh read.

**If two Brains sharing a local model are slow when they ask each other:** compare the first exchange with a repeat. If the runtime processes the entire prompt again whenever it switches Brains, check whether its prompt cache can hold both sets of instructions and tools. This is separate from the context length of a single request. On one single-slot `llama-server` running Qwen3 8B, `--cache-ram 8192` kept both prompts where `4096` did not. These are MiB of host RAM, not `brain.yaml` settings or Ollama flags. Check the runtime version and available memory before increasing the limit. A larger cache won't speed up the first reading of a new prompt.

Vectors from different models cannot be compared, so changing `embeddingModel` drops the index at the next start and re-embeds every entity. Chat waits for the index to be ready; switching back is the same config change and rebuilds again.

### `answerModel`

A `local:` model that writes while `model` chooses the tools: it answers tool results and runs every generation that chooses no tools, such as background derivations and content drafts. A reasoning model makes the calls and a fast model writes; on a local runtime this cuts most of a turn's time and keeps background work from holding the runtime. It must be a `local:` model, and the deploy pulls it with the others.

```yaml
model: local:qwen3.6:35b
answerModel: local:qwen3:30b-a3b-instruct-2507-q4_K_M
embeddingModel: local:embeddinggemma-2:270m
modelRuntime:
  url: http://localhost:11434
```

Without `answerModel`, a local `model` answers tool results with its reasoning switched off.

### `visionModel`

A `local:` model that sees images. For a local `model` that reads only text, it describes each uploaded image once, and the description reaches `model` in place of the image; a `model` that sees images is named as `visionModel` too, and then sees them itself. Without `visionModel`, an image reaches a local `model` as its name and type only. It must be a `local:` model, and the deploy pulls it with the others.

```yaml
model: local:qwen3.6:35b
visionModel: local:qwen3.6:35b
modelRuntime:
  url: http://localhost:11434
```

### `imageModel`

The model that generates images, as `provider:model`: `openai:` and `google:` models use the provider's key, and a `local:` model runs on the model runtime's OpenAI-compatible images API, which needs `modelRuntime.url`. Without `imageModel`, images are generated with OpenAI's default image model. The deploy does not pull a `local:` image model: the runtime's image backend loads its own model. The `models` accessory the deploy runs is Ollama, which serves no images API, so a deployed brain with a `local:` image model needs an image backend at `modelRuntime.url` of its own.

```yaml
imageModel: local:z-image-turbo
modelRuntime:
  url: http://localhost:11434
```

### `embedding`

Provider-backed semantic indexing is enabled by default. Disable it explicitly for offline or hermetic instances; lexical full-text search remains available.

```yaml
embedding:
  enabled: false
```

Semantic-only operations fail clearly while indexing is disabled.

### `jobQueue`

How many background jobs the brain's worker runs at once. `workerConcurrency` sets the shared slots, 1 to 32, default 4: every job type without slots of its own takes turns in them. `slots` gives a job type slots of its own beside the shared ones, 1 to 64, so its jobs never wait behind the brain's own work and never hold it up. Use it for jobs that mostly wait on another service, such as drawing with an AI image model.

```yaml
jobQueue:
  workerConcurrency: 6
  slots:
    paperstage-piece:draw: 20
```

A package can give its own job types slots of their own; `slots` here overrides them. Paperstage's drawing, redrawing and outline writing (`paperstage-piece:draw`, `paperstage-piece:redraw`, `paperstage:write-outline`) have 12 each.

### `mode`

`mode: eval` disables definition-owned side-effect members for evaluation runs.

### `logLevel`, `logFile`

Configure logging. Levels are `debug`, `info`, `warn`, and `error`. `logFile`
receives one JSON object per line; when the brain runs supervised, each line
carries the `role` (`web` or `worker`) of the process that wrote it.

## Site and theme

```yaml
site:
  package: "@brains/site-default"
  variant: professional
  theme: "@rizom/theme-default"
  themeOverride: ":root { --brand: rebeccapurple; }"
```

All fields are optional. Local `src/site.tsx` is always the effective site package when present; an explicit `site.package` becomes its base and the local file layers structural overrides over it. Local `src/theme.css` and `src/site-content.ts` apply when `site.themeOverride` or `plugins.site-content.definitions` is absent, respectively.

## Plugins

Built-in member config is keyed by canonical member ID:

```yaml
plugins:
  directory-sync:
    seedContentPath: ./seed-content
    initialSync: true
```

A key that names no member of this brain, such as a misspelled one or a member a release removed, does not stop the start: its settings are ignored and the log names it, with the near name if there is one. `add`, `remove` and `jobQueue.slots` do the same. Settings for a member that exists but that no selected bundle brings are ignored too, and the log says so.

`brain.yaml` cannot load an external plugin package. A plugin entry with a `package` field uses the removed alpha contract and fails validation. An external plugin is a declarative package that a brain-definition package composes with `use()` in `defineBrain()`:

```ts
import calendar from "@acme/brain-plugin-calendar";
import { defineBrain, defineBundle, use } from "@rizom/brain";

const configuredCalendar = use(calendar, { timezone: "UTC" });

export default defineBrain({
  name: "acme-brain",
  plugins: [configuredCalendar],
  bundles: [defineBundle({ id: "core", members: [configuredCalendar] })],
});
```

The instance then names that definition package as `brain`:

```yaml
brain: "@acme/brain"
```

See [External Package Authoring](/docs/external-plugin-authoring). Keep secrets in environment interpolation, not in package defaults. External packages do not create policy bundles in the canonical definition.

### Owner delegation

Select the corresponding bundles first. Studio never rewrites these settings. Existing instances opt in explicitly. New non-headless scaffolds opt into Discord, Slack and outgoing mail through Resend or Lettermint, and the professional recipe also delegates newsletter delivery and the scheduler. Set a stable `BRAIN_ENCRYPTION_KEY` before using these features. A delegated scheduler needs the key to start; leave it operator-managed if no key is available.

```yaml
plugins:
  chat:
    ownerDiscord: true
    ownerSlack: true # Socket Mode only
    ownerMatrix: # optional, operator-approved origin and bot
      baseUrl: https://matrix.example.org
      userId: "@bot:example.org"
  email:
    ownerResend: true # choose one sender in Studio
    ownerLettermint: true # project token over mandatory STARTTLS
    # Optional: approve a specific SMTP relay; Studio cannot choose the host.
    # ownerSmtp: { host: smtp.example.org, port: 587 }
  newsletter:
    ownerDelivery: true # Buttondown or Resend
  content-pipeline:
    ownerSchedule: true # pause/resume, not cron editing
```

Deployment credentials prevail over the matching delegated connection. See [shared connections](/docs/interface-setup#shared-connections-in-studio) and [publishing](/docs/publishing-integrations#newsletter) for prerequisites and pause behavior.

### Background capabilities

Delegate only the installed background work an admin may operate. A new web-enabled scaffold starts these with `ownerAutomation: enabled`, preserving normal operation. On existing installations omit the field to keep deployment control, or set `enabled` or `paused` as the **initial** state. For example:

```yaml
plugins:
  topics:
    ownerAutomation: enabled
  faq:
    ownerAutomation: paused
  conversation-memory:
    ownerAutomation: enabled
```

After restarting the deployment, use **Studio → Brain → Capabilities**. Changes apply to new work in both web and worker processes without restarting. In-progress work can finish. Queued jobs check the policy when they start. See [Studio](/docs/studio) for catch-up behavior. `topics.enableAutoExtraction: false` and `faq.enabled: false` still take priority. Shared space pickup requires configured `spaces`; this control never adds spaces, changes their recording policy or changes the visibility of memory.

Set the same stable `BRAIN_ENCRYPTION_KEY` in both processes. Without a key, only the initial policy can run, and only if no prior owner choice exists. Undecryptable choices stop the affected automation. Back up the runtime database and key separately. Removing delegation restores operator behavior; re-delegating restores the saved owner choice, not a new initial value. A change of authority therefore calls for an explicit review. These admin controls do not install code, grant team access, alter deployment files or accept assistant commands.

### `chat.ownerDiscord`

Set to `true` to let admins add up to ten named Discord bots under **Studio → Settings → Connections**. Each requires a distinct application and separate channels, even while paused. New non-headless scaffolds set this flag. It defaults to `false` for existing installations. Select the `chat` interface and configure a stable `BRAIN_ENCRYPTION_KEY` before saving credentials. A configured `plugins.chat.adapters.discord` or the complete Discord environment trio takes precedence over Studio and makes its settings read-only. See [Discord setup](/docs/interface-setup#studio-managed-bot).

### `conversation-memory`

Conversation memory (in the `chat` bundle) picks up action items and decisions from the chat spaces listed under [`spaces`](#spaces), and insights when `captureInsights` is on:

```yaml
plugins:
  conversation-memory:
    captureInsights: true
    memoryVisibility: shared
```

| Option             | Default      | Meaning                                                                                                                                     |
| ------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `captureInsights`  | `false`      | Also pick up insights: what the group found out and now relies on.                                                                          |
| `memoryVisibility` | `restricted` | Visibility of the action items, decisions and insights it picks up: `public`, `shared` or `restricted` (`private` is read as `restricted`). |

The `team` bundle sets `memoryVisibility: shared`. With no `spaces`, nothing is picked up.

## Principals and permissions

Top-level principal seeds:

```yaml
admins:
  - "discord:123"
anchors:
  - "discord:123"
trusted:
  - "discord:456"
spaces:
  - "discord:789"
```

Structured permissions:

```yaml
permissions:
  admins:
    - "discord:123"
  trusted:
    - "discord:456"
  rules:
    - pattern: "mcp:http"
      level: public
  entityActions:
    note:
      create: trusted
      update: trusted
      delete: admin
      extract: admin
      publish: admin
```

`publish` also decides who may make an entry `public`, whatever its status. Someone without it saves a new entry as `shared`, or narrower where its type starts so, unless they choose another level they may set, and goes on editing one that is public already. A file imported by directory sync keeps the visibility it states.

Principal seeds are unioned. Effective policy follows plugin, definition, bundle, then instance precedence, subject to validation that publishing cannot be looser than updating.

An entity type this brain does not have, under `entityActions` or `groupActions`, sets nothing: the log names it at start, with the near name if there is one. So does a field `permissions` or `site` does not have.

### `groupActions`

`groupActions` lets the members of a people group take actions their role alone does not allow:

```yaml
permissions:
  groupActions:
    Team:
      note: [create, update]
      post: [create, update, publish]
    Board:
      "*": [create, update]
```

The grants apply to a signed-in member in Studio, when they ask the brain to change something, and on the drive. A member with a Public account holds them too, but Studio's editor, the drive and the brain's writing tools are open only to Trusted and Admin accounts. Membership is read at each request, so leaving a group ends them at once. Entries the brain generates in the background, the Publishing page and the Inbox go by role alone.

Each group lists the actions it is granted per entity type: `create`, `update`, `delete`, `extract` or `publish`. `"*"` covers every type the group has no entry for; a type's own entry replaces it. Group names ignore case and surrounding spaces, and a name no group in the brain has does nothing.

- Grants only add to what `entityActions` allows a role. An action set to `never` stays closed: naming it for a type is an error, and `"*"` skips it.
- `publish` needs `update` in the same list.
- Definition, bundle and instance settings add up per group and type; a later list for the same type replaces the earlier one.

### `spaces`

`spaces` lists the team's shared chat channels, as `<platform>:<channel id>` selectors such as `discord:789` or `slack:C0123`; `*` matches any run of characters (`discord:*`). It defaults to none. In a listed channel:

- anyone who would otherwise be `public` counts as `trusted`; it never grants `admin`;
- the chat interface keeps what people write there, not only what is addressed to the brain, as one conversation per channel, threads included;
- [`conversation-memory`](#conversation-memory) picks up action items, decisions and, with `captureInsights`, insights from those messages.

## Delegate GitHub content sync

A brain can be connected to a GitHub repository in Studio, or [moved to another one](/docs/directory-sync-git#move-to-another-repository) when `plugins.directory-sync.git` names a repository. When it belongs to a person, that person can choose any private repository they can write to, without a setting. For a team or an organization, or to limit the choice, approve one to four exact GitHub.com repository names; then every active Admin can connect one of those. An empty list is an error. `ownerGit: false` closes this, for a brain whose repository other systems write to too. Until a repository is connected, the brain keeps [local history](/docs/directory-sync-git#local-history) and contacts no repository.

```yaml
plugins:
  directory-sync:
    ownerGit:
      repositories: [example-team/brain-content]
```

Use supervised `brain start` and a stable `BRAIN_ENCRYPTION_KEY`. An empty, private repository is then connected in **Settings → Connections → GitHub**, with a token for that repository that can read and write its contents. No restart is needed. Until then, and after a disconnect, the brain keeps local history; connecting sends that history along. Everyone who can read the repository sees restricted content, earlier versions and deleted entries. [How connecting works](/docs/directory-sync-git#connect-a-private-github-repository-in-studio).

## Environment interpolation

`${NAME}` references are resolved from the environment. Unset values are removed rather than converted to the string `"undefined"`.

```yaml
plugins:
  directory-sync:
    git:
      authToken: ${GIT_SYNC_TOKEN}
```

The generated `.env.schema` declares every variable in the table below except `MCP_AUTH_TOKEN`.

## Integrations

Every integration is optional and stays off until its credentials are set. Some variables are read by the brain directly; the rest take effect only where `brain.yaml` references them.

| Variables                                                                                                                              | Switches on                                                                                                                                                | Wiring                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`                                                                  | Models of that provider                                                                                                                                    | Read directly; needed for each provider the configured models use                                         |
| `GIT_SYNC_TOKEN`                                                                                                                       | Git remote for `directory-sync`                                                                                                                            | `plugins.directory-sync.git.authToken`                                                                    |
| `MAIL_TO`, `MAIL_API_KEY`, `MAIL_FROM`                                                                                                 | Setup links, invitations, and email notifications through Resend                                                                                           | Wired by the `personal`, `professional`, and `team` recipes into `auth-service`, `notifications`, `email` |
| `IMAP_USER`, `IMAP_PASSWORD`                                                                                                           | An inbound mailbox, which the `email-workflows` add-on triages                                                                                             | `plugins.email.imap` (`host`, `port`, `user`, `password`)                                                 |
| `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`                                                                    | The Discord chat adapter                                                                                                                                   | Read directly when all three are set                                                                      |
| `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`                                                                                                   | The Slack chat adapter                                                                                                                                     | `plugins.chat.adapters.slack`                                                                             |
| `MATRIX_BASE_URL`, `MATRIX_USER_ID`, `MATRIX_PASSWORD`                                                                                 | The Matrix chat adapter                                                                                                                                    | Read directly; without a password the bot asks the brain's own homeserver                                 |
| `MATRIX_HOMESERVER_URL`, `MATRIX_SERVER_NAME`, `MATRIX_DATA_DIR`, `MATRIX_PUBLIC_URL`                                                  | The brain's own homeserver (`matrix` bundle)                                                                                                               | Read directly; the generated deploy sets them                                                             |
| `ATPROTO_APP_PASSWORD`                                                                                                                 | AT Protocol publishing and discovery (`federation`)                                                                                                        | Read directly                                                                                             |
| `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_ORGANIZATION_ID`                                                                                    | Publishing social posts to LinkedIn, as a person or an organization                                                                                        | `plugins.social-media.platforms.linkedin` (`accessToken`, `organizationId`)                               |
| `LINKEDIN_IMPORT_CLIENT_ID`, `LINKEDIN_IMPORT_CLIENT_SECRET`, or `LINKEDIN_IMPORT_BROKER_SECRET`                                       | The `linkedin-import` add-on, with its own LinkedIn app or through the broker                                                                              | `plugins.linkedin-import.oauth` or `plugins.linkedin-import.broker`                                       |
| `BRAIN_ENCRYPTION_KEY`                                                                                                                 | Encrypts the secrets the brain stores: shared connections, per-account plugin settings, required when a plugin declares them, and the Matrix keys it holds | Read directly                                                                                             |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ANALYTICS_SITE_TAG`, `CLOUDFLARE_ANALYTICS_BEACON_TOKEN`                  | Site traffic snapshots and reports (`analytics`); the beacon token only without Cloudflare automatic setup                                                 | `plugins.analytics.cloudflare` (`accountId`, `apiToken`, `siteTag`, `beaconToken`)                        |
| `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_CACHE_PURGE_TOKEN`                                                                                   | Empty the site's Cloudflare cache after each production build (`cloudflare-cache`); the token needs only Zone → Cache Purge on that zone                   | `plugins.cloudflare-cache` (`zoneId`, `apiToken`)                                                         |
| `UNSPLASH_ACCESS_KEY`                                                                                                                  | Stock-photo search (`stock-photo`)                                                                                                                         | `plugins.stock-photo.apiKey`                                                                              |
| `BUTTONDOWN_API_KEY`                                                                                                                   | Newsletter delivery through Buttondown                                                                                                                     | `plugins.newsletter.provider` with `type: buttondown`, `apiKey`                                           |
| `RESEND_API_KEY`, `RESEND_NEWSLETTER_SEGMENT_ID`, `RESEND_NEWSLETTER_FROM`, `RESEND_NEWSLETTER_REPLY_TO`, `RESEND_NEWSLETTER_TOPIC_ID` | Newsletter delivery through Resend                                                                                                                         | `plugins.newsletter.provider` with `type: resend`, `apiKey`, `segmentId`, `from`, `replyTo`, `topicId`    |
| `MCP_AUTH_TOKEN`                                                                                                                       | A static MCP HTTP token for local development; a production brain refuses it                                                                               | Read directly                                                                                             |

For example, LinkedIn publishing:

```yaml
plugins:
  social-media:
    platforms:
      linkedin:
        accessToken: ${LINKEDIN_ACCESS_TOKEN}
```

A deployed container receives only the variables listed under `env.secret` in `config/deploy.yml`. The generated list covers the provider keys, `GIT_SYNC_TOKEN`, the Discord variables, `ATPROTO_APP_PASSWORD`, and `MAIL_*`; add any other integration's variables there and push them with `brain secrets:push` (see the [Deployment Guide](/docs/deployment-guide#configdeployyml)).

## Recipes

Recipes are scaffold-time conveniences only. `brain init --recipe` expands them into explicit YAML; recipe names have no runtime meaning.

| Recipe         | Expansion                                                                              |
| -------------- | -------------------------------------------------------------------------------------- |
| `headless`     | `core`                                                                                 |
| `personal`     | `core + media + web + chat`                                                            |
| `professional` | `core + media + automation + web + chat + site + publishing + federation`              |
| `team`         | `core + media + automation + web + chat + site + team`, plus `docs` and `action-board` |

Identity, seed content, site, theme, permissions, and secret references remain visible instance-owned choices.

## Legacy migration

Preview an old built-in model/preset config without writing it:

```bash
brain config migrate
```

An unversioned canonical file already containing explicit overlapping bundle IDs is ambiguous and requires an explicit reviewed target:

```bash
brain config migrate --recipe professional
```

Review the output, then apply it deliberately with the matching runtime version. The command never writes `brain.yaml`, and the active runtime does not parse either the retired preset contract or unmarked canonical bundle selections.
