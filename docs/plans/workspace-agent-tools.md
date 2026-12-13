# Plan: Workspaces for the agent

## Status

**In progress.** Phase 1 is on the `workspace-agent-tools` branch. Phase 2 is on
`workspace-registry-shell`, stacked on it.

## Problem

Studio workspaces are the brain's operator surfaces: the Inbox, the opportunity agenda,
the action board, publishing, people, invitations and others. Each one is declared once
with `defineStudioWorkspace`:

- a `query` schema for its filters;
- a typed `data` loader;
- `actions`, each with its own input schema, permission and confirmation;
- a `permission` floor;
- a `view` that Studio draws.

Only Studio consumes this contract. The brain's agent, and every MCP client that reaches
it through `chat`, gets parts of it again through tools written by hand per plugin:

- `inbox_list` loads the Inbox's data, then strips each item's id and offered actions, so
  nothing listed can be acted on.
- `action_item_create` and `action_item_update` repeat the board's workspace actions with
  their own glue.
- The agenda has no tool at all.

Closing 41 npm notices in the yeehaa brain's Inbox therefore took 82 raw `system_update`
calls. Those calls wrote status fields directly, bypassing the source's own actions, and
the chat agent could not do it at all.

## Goal

The agent becomes a second consumer of the workspace contract, next to Studio. Any
workspace a plugin declares can be read and acted on from chat, with no new tool per
plugin. It runs under the same permission, admission, lifecycle and confirmation rules
Studio applies.

## Design

Two tools, owned by the Studio plugin because it owns the workspace registry today:

- `workspace_read`
  - Without a workspace, it lists the workspaces the caller may open, each with its
    actions.
  - With a workspace, it returns the workspace's query schema, its action catalog (input
    JSON schemas, confirmation kind, destructive flag) and its typed data, loaded through
    its own loader with the given query.
- `workspace_run`: runs one declared action on 1 to 50 inputs, with one confirmation for
  the whole batch.

Both are agent tools. Like every tool except `chat` and `confirm`, MCP clients see them
directly only in debug mode, and otherwise reach them through `chat`.

### What the shell runtime adds

The declarative workspace runtime (`shell/plugins/src/operator/studio-workspace-runtime.ts`)
gives each registration an optional `agent` surface:

- `query`: the query schema as JSON schema.
- `actions`: the action catalog. It leaves out:
  - actions that launch the browser;
  - actions marked `agent: false`.
- `dataProvider(actor, query, signal)`: loads with the new `reading: "agent"` and returns
  the parsed data. The data must be JSON-native.

The other parts change as follows:

- **Agent actor:** `StudioWorkspaceActor.interfaceType` widens to `"studio" | "agent"`. An
  agent call runs as its caller with `interfaceType: "agent"` and no browser session, so
  account-settings claims do not bind a session.
- **Action requests:** they gain the mode `check`. It runs admission, permission, input
  parsing and the lifecycle step check, then answers `{ kind: "checked" }`. It adds the
  action's own prepared summary when the action has a `prepare` callback, so an Inbox item
  reads `Mark done "…"?` and not as a row id. It never executes.
- **`agent: false`:** a new opt-out on `defineWorkspaceAction`, for actions whose output is
  a credential or that need a browser session:
  - Matrix `show-recovery-key` and `link-account`;
  - people `start-person-passkey-registration`;
  - invitations `create-invitation` and `resend-invitation`;
  - peers `invite-external-peer-person`.

### Read flow

```
workspace_read(workspace?, query?)
├─ no workspace → list registered workspaces with an agent surface
│                 the caller is admitted to (id, label, section, action names)
└─ workspace
   ├─ unknown, or caller not admitted → not_found (no existence leak)
   ├─ query fails the workspace's schema → invalid_input with the issues
   ├─ loader fails → handler_failed (diagnostic stays in the brain's log)
   ├─ data over the size cap → invalid_input: narrow the query
   └─ ok → { workspace, querySchema, actions[], data }
```

Each `reading` mode behaves as follows:

- `agent` loads are not page visits, so Memory does not record one.
- The Inbox loader returns no open-item detail for an `agent` reading. This keeps original
  mail text out of the agent's context, as `inbox_list` did.

### Run flow

```
workspace_run(workspace, action, inputs[1..50])        unconfirmed call
├─ unknown workspace/action, not admitted, or agent: false → refused
├─ for each input, in order:
│  ├─ prepared action (or conditionally prepared and this input requires it)
│  │    → mode "prepare": summary + prepared token
│  └─ otherwise → mode "check": summary if the action prepares one,
│       else "<action label>: <input>", plus any static confirmation message
│  any input refused (invalid, wrong lifecycle state, below permission)
│       → refuse the whole batch, naming the input and why; nothing runs
└─ needsConfirmation: "<action label> · N items in <workspace>?",
   preview = one line per input, args carry the shown summaries

confirmed replay (agent service re-calls with the gate token)
├─ gate token missing/mismatched → error, nothing runs
└─ for each input, in order:
   ├─ prepared → prepare again; summary differs from the one shown
   │     → item "changed since you confirmed", skipped
   │     → else execute with the fresh token
   ├─ otherwise → execute
   ├─ execute fails → item failed with its public message; continue
   └─ result → { input index, ok, output } (outputs are JSON-native)
   answer: counts of done/skipped/failed and per-item results
```

Every run asks for confirmation, even when Studio would run the action in one click. This
matches the agent's other write tools, and a batch is a decision about many items. Static
confirmations are not enforced on the server, so for agent runs the tool enforces them by
showing them.

The agent service passes `isAnchor` on the confirmed replay. Today it drops it, so an
anchor-only check would see a non-anchor after confirmation.

## Phases

### Phase 1: the two tools (this branch)

1. **Shell runtime:**
   - the `agent` reading and the agent actor;
   - the `agent` surface on declarative registrations;
   - the `check` mode;
   - `agent: false` on actions.
2. **Studio plugin:**
   - the registry keeps the agent surface;
   - `workspace_read` and `workspace_run` as first-party tools.
3. **Agent service:** `isAnchor` on the confirmed replay.
4. **Plugins:**
   - mark the credential-returning actions `agent: false`;
   - the Inbox loader skips detail on an `agent` reading.
5. **Administration:** its composed workspace gets an agent surface built from its tabs,
   since the runtime builds one only for declared workspaces.
6. **Docs:** `docs/studio.md` and `docs/architecture-overview.md`, plus a changeset.

Phase 1 is done when, on a test app, chat closes several Inbox items in one confirmed run
through their source's own action, and the remaining Inbox reads back without them.

### Phase 2: the registry in the shell (stacked branch)

The Inbox is part of `core`, but Studio was part of `web`, so a core-only brain had no
workspace registry and no `workspace_read`. Done on `workspace-registry-shell`:

- `StudioWorkspaceRegistry` lives in `shell/plugins`. The shell creates one per brain
  (`getStudioWorkspaceRegistry()`), and an unloaded plugin's workspaces are withdrawn.
- `context.studio` registers into it directly, in every serving process and never in a
  job worker. The `studio:register-workspace` and `studio:unregister-workspace` bus
  contracts are gone.
- Studio mounts as the registry's host (`mountHost`). It supplies the workspace URLs and
  keeps its own ids (Account, Chat, Home, History). A registration answers a URL only while
  Studio is mounted. Studio reads the registry through `runtime.workspaceRegistry()`, which
  any other package is refused.
- `workspace_read` and `workspace_run` are shell system tools.
- `packages/brain-cli/test/core-workspace-read.test.ts` boots a core-only brain and reads
  its Inbox through `workspace_read`.
- `inbox_list` stays. The tools serve a signed-in person only, and an MCP stdio client acts
  for no account, so on a headless brain it is still the stdio operator's Inbox reader.

Open: whether a caller with no account, such as the stdio operator, may read and run
workspaces, and as whom. `inbox_list` goes once that is settled.

### Phase 3: the board through its workspace

The action board's `action_item_create` and `action_item_update` repeat its workspace
actions. Done on `retire-board-tools`, so the workspace covers what the tools do:

- the Board's New card takes a due date (a new `date` form control, in Studio too);
- a card the agent adds in a conversation records that conversation as its origin: the
  operator caller carries the conversation the agent acts in;
- the Board's data names the caller's own member id (`you`), so a card can be theirs;
- `workspace_run` runs one item of an action Studio runs in one click at once, as Studio
  does; a batch, or an action that confirms in Studio, still asks first;
- a system tool's refusal of an action its policy never allows points to the workspace
  tools, and the system instructions name them;
- evals can check a list item's argument (`inputs.0.dueDate`).

The two tools stay. Removed, the agent did go to the Board, but the workspace tools refused
the eval caller, who has no account: the same open question as `inbox_list`, and it
matters more here, since any trusted chat speaker adds cards today. They go once callers
with no account have a way into workspaces.

`email_triage_list` lists mail items with filters the Inbox does not have (bulk and
automated mail), so it is not a copy and stays.

## Non-goals

- Changing the view or what Studio draws.
- Running launch actions or browser-session actions from chat.
- A second store or cache of workspace data: every read goes through the workspace's
  loader.
