# Plan: The agent works through a plugin's own reads and actions

## Status

**In progress.** Phases 1 and 2, the Inbox read and acting on Inbox items, are complete;
Phase 3, the Board, is next. The plan replaces `workspace_read` and `workspace_run` as the agent's way into a
plugin's work.

## Problem

The brain's agent reaches a plugin's work through Studio's pages. `workspace_read` and
`workspace_run` take a workspace id, read the page's loader with `reading: "agent"` and
run the page's actions. A workspace is a page: a navigation entry with a label and a
section, a loader that feeds a view, and buttons. The agent inherits each of those:

- **Page ids.** The agent is told about the Inbox and the Board, but `workspace_read`
  takes `unified-inbox:inbox`, which it learns only from a listing call. On yeehaa.io,
  asked for the Inbox, it sent `Inbox`. In four runs on `alpha.1015`, two answered, one
  reported both of its calls as rejected, and one made no call and reported a failure.
  The Board's instructions name its id (`action-board:board`); the Inbox's do not.
- **Page data.** The agent reads the page's state: the query echo, pagination and each
  entry's Studio follow-ups, which were over half of each Inbox entry until #1475. The
  loader takes a `reading` flag to serve both audiences.
- **Buttons.** To act on an Inbox item the agent calls `run-inbox-action` and echoes back
  a capability object, `{ id, label, confirmation: "prepared" }`.
- **Two routes for one act.** `directory-sync` has the `sync` tool and the `sync-now`
  action; `site-builder` has `build` and `build-preview`/`build-production`;
  `content-pipeline` has `publishing_manage` and seven actions.
- **The eval passes on failure.** `list-inbox.yaml` checks only that `workspace_read` was
  called, so a read refused as `Unknown workspace` passes.

Underneath, an action is not tied to its page. A workspace action is declared with
`defineWorkspaceAction` (typed input and output, permission, confirmation, `prepare`),
bound with the plugin's own binding context, and only registered by being passed into
`workspace.bind`. The Inbox's domain layer is its source registry: each source offers
`list()` and `act(itemId, actionId, actor)`.

Plain service tools (`defineTool`) are not the answer either: `execute` is handed its
input and a signal, not the caller, so it cannot run as the operator or prepare a
confirmation from current state.

## Goal

A plugin declares each read and action once, in its own terms. The shell registers them
with the brain; the agent gets them as typed tools named for the plugin; Studio
pages compose the same reads and actions for their views. Permission, lifecycle and
confirmation hold the same way on both routes.

## Design

### Contracts

- `defineAction` is `defineWorkspaceAction` lifted out of the workspace: name, input,
  output, permission, confirmation (static or prepared), `destructive`, bound with the
  plugin's binding context, run as the caller. The Studio-only fields (`label`,
  `palette`, `catalog`, `launch`) move to the workspace's reference to the action.
- `defineRead` is new: name, input schema, output schema, permission, and a `load` that
  runs as the caller. Its output is the plugin's data, not a view's. Each request parses
  its wire input once, including transforms, on both the direct agent and MCP routes;
  MCP must not transform it before the handler parses it. Output is also parsed once.
- A read's signal combines the request's cancellation with the plugin's shutdown signal.
  The runtime checks it before and after `load`: a cancelled read never returns successful
  data, even if its loader ignores the signal.
- A plugin registers its bound reads and actions in a new `operations` hook, beside
  `studioWorkspaces`. A workspace binds by reference: its page `load` may call a read and
  add what only the page needs (selected detail, follow-ups); its buttons reference
  actions.
- An action that only Studio runs, such as one that launches the browser or returns a
  credential, stays a workspace action and is never registered for the agent. That
  replaces `agent: false`.
- A workspace's `lifecycle` (states and the steps its actions take) and its permission
  floor move with its actions to the plugin's registration, so a step the entry's state
  does not allow is refused on both routes. Preserve each action's effective floor
  (the higher of its own permission and its former workspace's), rather than applying
  one plugin-wide floor to actions that previously had different permissions.

### Public authoring

`defineRead` is public: `@rizom/brain/services` exports it with `ReadDefinition`, the
export ledger and `AUTHORING_API_0.2.md` list both, and the packed operator fixture
declares a read. `defineAction` follows the same path in Phase 2, so external plugins
have both before their workspaces leave `workspace_read` and `workspace_run`.

### Agent tools

Per plugin, the shell builds tools from what it registered:

- `<plugin id>_<read name>`: one tool per named read, with that read's input schema.
  A list read is named `list`; a plugin may register more than one read.
- `<plugin id>_act`: at most one action tool, with an input discriminated on `action`
  and one to 50 items, so a batch gets one confirmation as `workspace_run` gives it today.

Names follow the service-tool convention, as `site-builder_build-site` does. The Inbox's
are `unified-inbox_list` and `unified-inbox_act`; their descriptions name the Inbox.

A read is offered only at its permission. An action tool's discriminated union contains
only the branches the caller may run, including their effective permission floors;
with no permitted actions, the tool is not offered. Discovery is not authorization:
execution rechecks the caller's permission for the chosen read or action, including on
a confirmed replay. Lifecycle and current source availability are checked per item.

### Read flow

```
unified-inbox_list(sourceId?, urgency?, facets?, offset?, limit?)
├─ caller below the read's permission → not offered; execution also refuses
├─ input fails the read's schema → invalid_input with the issues
├─ request cancelled or plugin shuts down, before or during load → cancelled, no data
├─ a source fails → listed in errors; the others still answer
└─ ok → { summary, sources, items[ {sourceId, itemId, title, summary,
          urgency, receivedAt, actions[ {id, label, confirm} ]} ], total }
          no original mail text, no Studio follow-ups
```

### Act flow

```
unified-inbox_act(action, items[1..50])                         unconfirmed call
├─ caller below the action's effective permission → permission_denied, nothing runs
├─ an item fails the input schema, its source does not offer the action,
│  or its lifecycle disallows the step
│     → refuse the batch, naming the item and why; nothing runs
├─ prepared action → prepare each item: summary + revision
├─ one item of an action that neither confirms nor destroys → runs at once,
│     unconfirmed, as its Studio button does
└─ needsConfirmation: "<action> · N items?", one preview line per item

confirmed replay
├─ gate token missing, expired, used, or mismatched → error, nothing runs
├─ caller no longer meets the action's permission → permission_denied, nothing runs
└─ for each item, in order:
   ├─ recheck the offered action and lifecycle; no longer allowed → skipped
   ├─ prepared → prepare again; revision differs → "changed since you
   │     confirmed", skipped
   ├─ execute through the source's own act(), as the caller
   ├─ fails → item failed with its public message; continue
   └─ answer: done/skipped/failed counts and per-item results
```

The confirmation is runtime-owned, bound to the caller's actor reference, plugin,
action, ordered batch inputs and prepared revisions. It is single-use, expires after
five minutes, and lives in a bounded store cleared on plugin shutdown. Revisions supplied
by the caller cannot replace the stored ones. Studio and the agent share these guarantees.

### What goes

Once every plugin has moved:

- `workspace_read` and `workspace_run`;
- the `agent` surface on workspace registrations and `reading: "agent"`;
- `agent: false` on actions;
- the Board's workspace-id line in its plugin instructions, and the open-workspace list in
  the unknown-workspace error (#1458).

## Phases

Each phase ships on its own, with its tests and eval. Until a plugin moves, its
workspace stays reachable through `workspace_read` and `workspace_run`.

### Phase 1: the Inbox read

- `defineRead` and the `operations` hook; the shell builds `<plugin id>_<name>` from each
  read.
- The Inbox declares its read, `unified-inbox_list`, over `InboxOperatorService.read`;
  its Studio page reads through the same service and adds the selected detail and
  follow-ups.
- `list-inbox.yaml` expects `unified-inbox_list` and requires a successful read
  (`resultRefused: false`), the seeded item in its returned data, and that item named in
  the reply. The headless seed holds an agent sighting, Archive Atlas.

Review fixes, each with its regression test:

- A read's signal is the request's and the plugin's together. An aborted request and a
  plugin shut down mid-read both answer `cancelled` with no data, for a loader that
  ignores the signal and one that observes it; shutdown aborts the loader's signal.
- A read refuses a caller below its permission when called, not only when offered.
- The agent and MCP routes check a call against a transform-free form of the tool's
  input schema (`inputCheckOf`, read from its JSON schema) and pass the call on as
  sent, so the tool's own parse is the only one. A non-idempotent transform runs once
  through direct execution and through the real MCP protocol, and the output transform
  once.
- `list-inbox-eval.test.ts` holds `list-inbox.yaml` to failing a refused read whose
  reply still names Archive Atlas, and a read whose data lacks the seeded item.

Done when, on yeehaa.io, "What's in my Inbox?" answers from a successful
`unified-inbox_list` in ten of ten new conversations.

Met: on `@rizom/brain` 0.2.0-alpha.1024, each of ten new conversations made one
successful `unified-inbox_list` call and no `workspace_read` call, as each turn's
`assistantTurn.toolCalls` record shows. Turns record their tool calls since that release,
so later phases' live checks can read the same record.

### Phase 2: acting on Inbox items

- `defineAction`; the shell builds `<plugin id>_act` with the batch and prepared
  confirmation of the act flow.
- The Inbox's source actions run through `unified-inbox_act`; its Studio buttons reference the
  same action. The Inbox leaves `workspace_read` and `workspace_run`, and the Inbox
  loader loses its `reading: "agent"` branches.
- Test mixed-permission actions: lower-permission callers see only their permitted
  branches, and a forged call or replay of a now-forbidden action runs nothing.
- Test confirmation expiry, reuse, another caller, changed or reordered inputs, changed
  prepared revisions, and plugin shutdown. A refused preflight must leave every item
  untouched; a later per-item failure must not stop the remaining items.
- An eval closes two Inbox items in one confirmed run, and a successful read afterwards
  lists neither.

As built:

- A tool's input must be an object, so `<plugin id>_act` takes `action`, an enum of the
  action names, and `items`. Permission filters both the enum and descriptions on the
  agent route and over MCP. Strict models get a `batch` wrapper where needed so the
  action selects one shape for the entire array. The SDK removes that wrapper before
  execution. On the Board eval, pairing the action with its item shape passed 5/5;
  independent action and items passed 2/5.
- A service binds each `ActionOperation` before building tools. The operation checks
  permission again, parses the original items against the named action, runs preflight
  and owns confirmation replay. The tool renders the proposal or per-item results.
- The Inbox's action is `run`, with input `{ sourceId, itemId, actionId }`; the agent no
  longer echoes a capability object. `workspaceActionOf(action, { label, catalog })`
  makes the page's button from the same action.
- A `conditional` prepared confirmation no longer reads `capability.confirmation` from
  the input. A run without a token goes on with `confirmed: false` in its `execute`
  context, and the Inbox's source refuses an action it confirms.
- A workspace declares `agent: false` to leave `workspace_read` and `workspace_run`.
  It goes with them in the last phase.
- Lifecycle does not move in this phase: the Inbox has none, and the Board's moves with
  it in Phase 3. An Inbox item's "is this action still offered" check is its `prepare`,
  which refuses an action its source no longer offers.

Met: on `@rizom/brain` 0.2.0-alpha.1027 on yeehaa.io, asked to dismiss two agent
sightings, the agent made one `unified-inbox_act` call with one confirmation for both;
both were dismissed and the next read listed neither. The batch confirmation asked "run ·
2 items?", the action's name, so it now asks for one prepared item in its own words and
for several by their listed lines.

### Phase 3: the Board

`action-board_list` reads cards and members. Agents use `system_transition` for
`start`, `block`, `finish`, `reopen` and `drop`, and `action-board_act` for `create`,
`track` and `note`. Direct MCP retains all eight actions on `action-board_act`.

As built:

- An action names the lifecycle it is a step of, `defineAction({ lifecycle })`. The act
  tool refuses a batch with a step an entry's state does not allow, naming the item, and
  skips an item whose entry moved on since the batch was confirmed. Studio and the act
  tool share one check.
- One item of an action that neither confirms nor destroys runs at once, so "add a card"
  stays one step in chat. A batch, a destructive action, or one that confirms asks
  first.
- The Board's page and its tools run the same handlers. Its workspace is `agent: false`.

### Phase 4: the opportunity agenda

Its read and its actions; one that launches the browser stays in Studio.

As built: `opportunity-agenda_list` reads the agenda's sections (act now, next,
decide with each suggested call, waiting, passed) and the pass themes;
`system_transition` offers seven Admin moves. `done` and `decide-by` keep the
record's status and stay on `opportunity-agenda_act`. Direct MCP keeps all nine.
The page and tools use the same handlers, and the workspace is `agent: false`.
The `capabilities` eval brain includes a restricted opportunity.

### Phases 5 to 7: one route per act

One phase each for `directory-sync`, `site-builder` and `content-pipeline`. The existing
tool and the workspace action become one declared action; the duplicate goes. A tool's
command line name goes with it: nothing but this repo's own checks ran `brain sync` or
`brain build`, so the act tools carry no CLI.

As built, directory-sync: `directory_sync` and `brain sync` are gone. Sync is the
declared action `sync` on `directory-sync_act`, which Studio's Sync now also runs;
status and history are the reads `directory-sync_status` and `directory-sync_history`,
history only with git configured. The tool's routing guidance moved to the plugin's
instructions and the declarations' descriptions.

As built, site-builder: `site-builder_build-site` and `brain build` are gone, with the
CLI's `--preview` flag, which only `brain build` used. `build-preview` (whoever can open the preview, offered
only with a preview) and `build-production` (Admin, asks first) are declared actions on
`site-builder_act`, the same two Studio buttons run.

As built, content-pipeline: `publishing_manage` is gone. Publishing's seven actions are
declared once for Studio and direct MCP. Agents use `content-pipeline_act` for
`reorder`, `schedule` and `unschedule`, and `system_transition` for `queue`, `remove`,
`retry` and `publish`. The shell checks the entry lifecycle first, and
`publish` asks with a prepared confirmation held to the entry's content hash. The
`queue-list` action became the read `content-pipeline_list`, the whole pipeline the
Studio page shows. Entries are named by id, as Studio names them: the old tool's slug and
title lookup did not survive, since the lifecycle check reads the entry by id.

### Phase 8 onward: the remaining workspaces

One phase each, in this order: `public-spend`, `admin` (people, invitations, audit,
peers), `matrix-server`, `linkedin-import`, `linkedin-publishing`, `paperstage`,
`web-chat` guest monitor, conversation memory, Paperstage's drawn pieces. Each declares which of its actions the
agent gets; the rest stay workspace actions.

As built, conversation memory: the Memory page has no actions, so it became the read
`conversation-memory_list`, with the page's filters, search and opened entry. The agent's
read does not count as a visit, so it leaves what is New in Studio as it was.

As built, drawn pieces: the list is the read `paperstage-drawn-pieces_list`, and
`add-to-shelf` (asks first), `hide` and `show` are on `paperstage-drawn-pieces_act`. A
shelf edit records the agent's conversation as where it came from.

As built, public-spend: agents read `system_capacity` → `details.spending` (direct
MCP: `public-spend_status`). The budget changes only through the action
`set-budget` on `public-spend_act`, Admin only, asking first with the same summary as
Studio's Spending form; the page no longer reaches the agent through `workspace_read`.

As built, matrix-server: the person's own account is the read `matrix-server_account`;
`approve-device`, `decline-device` and `unlink-account` are on `matrix-server_act`, as
the workspace offered them before. Showing the recovery key and linking an account stay
Studio-only.

As built, admin: Administration no longer reaches the agent through `workspace_read`.
The reads `admin_people`, `admin_invitations`, `admin_peers` and `admin_audit` return what
each tab shows, and `admin_act` runs the tabs' actions that hand back no setup link:
`update-person-role`, `update-person-status`, `delete-person`, `revoke-person-passkey`,
`revoke-person-sessions`, `attach-person-identity`, `detach-person-identity`,
`unlink-external-peer`, `link-external-peer`, `cancel-invitation` and
`confirm-manual-delivery`, through the same handlers as Studio. The actions whose output
is a setup link, `start-person-passkey-registration`, `create-invitation`,
`resend-invitation` and `invite-external-peer-person`, stay Studio-only.

As built, LinkedIn: `system_connections` and `system_disconnect` each take a
`connection` of `linkedin-import` or `linkedin-publishing`. These are independent
Anchor credentials. Import previews fields; publishing reports expiry. Disconnect
asks first. `import-profile` stays on `linkedin-import_act`, and `inspect-shapes`
stays in Studio. Direct MCP keeps both packages' `_status` and `_act` tools.

As built, paperstage: its two pages have no actions, so each became a read: the use
counts are `paperstage-use_counts`, for a period, and the paid waitlist's counts are
`paperstage-waitlist_counts`. Counts only, as in Studio.

### Follow-up experiment: two reads as reports

A plugin can contribute an aggregate read to `system_analytics` at binding time
with `analytics.report("report-name", read.bind(context, load))`. This changes only how the agent calls
it. The same read handles the request as the caller, and direct MCP keeps the
individual tool. Caller permissions filter report and action descriptions as
well as the advertised inputs. The handler still rechecks permission.

Paperstage's `reportCounts` option on `paperstage-intake` is **off by default**.
With it on, the agent asks for `paperstage-use` or `paperstage-waitlist` through
`system_analytics` instead of seeing two dedicated tools. No other read moves.

Keep the dedicated reads. A five-run comparison on `gpt-6-luna`
found that naming the metric helped the model answer correctly. Combining the
reads did not save model tokens.

### Last phase: retire the workspace tools

Remove what "What goes" lists, once no workspace has an agent surface left.

## Non-goals

- Changing what Studio draws or how its pages are addressed.
- Running launch or browser-session actions from chat.
- A second store or cache: every read goes through the plugin's own service.
