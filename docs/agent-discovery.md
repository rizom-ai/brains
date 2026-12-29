# Agent Discovery

How a brain discovers capabilities within itself, and how it discovers and
calls _other_ brains across the network. This explains the **shipped**
mechanism, with a fenced-off "What's coming" section at the end for the planned
direction.

There are two independent senses of "discovery" here, and they operate at
different layers:

1. **In-brain capability discovery** — how a brain knows which tools/resources
   it can expose, and to whom. Mature and in production.
2. **Cross-brain (A2A) agent discovery** — how a brain finds other brains,
   reviews them, and is allowed to call them. Manual and seeded discovery, signed
   peer calls, and the bounded Jetstream consumer are implemented; ambient discovery
   remains disabled pending the policy correction described under "What's coming".

---

## 1. In-brain capability discovery

A brain is assembled from plugins. There is **no dynamic registry** — plugins
are declared statically in the brain definition. "Discovery" at this layer means
capability registration at boot, plus permission-filtered listing at runtime.

### Plugins declare capabilities

Each plugin's `register()` returns a `PluginCapabilities`
(`shell/plugins/src/interfaces.ts`):

```ts
interface PluginCapabilities {
  tools: Tool[];
  resources: Resource[];
  instructions?: string;
}
```

A `Tool` carries a `visibility` field that gates who can see and call it:

```ts
interface Tool<TOutput = ToolResponse> {
  name: string;
  description: string;
  inputSchema: ZodRawShape;
  handler: (input: unknown, context: ToolContext) => Promise<TOutput>;
  visibility?: ToolVisibility; // "public" | "trusted" | "admin"
}
```

### Registration flow

```
plugin.register() → PluginCapabilities
  → CapabilityRegistrar          (shell/plugins/src/manager/capability-registrar.ts)
      shell.registerTools(pluginId, tools)
      shell.registerResources(pluginId, resources)
      shell.registerInstructions(pluginId, instructions)
  → Shell.registerTools          (shell/core/src/shell.ts)
      → mcpService.registerTool(pluginId, tool)
```

### Listing by permission level

At runtime, tools are filtered by the caller's permission level. Default
visibility is the most restrictive (`admin`), so a tool is private unless it
deliberately opts down to `trusted`/`public`.

- `Shell.listToolsForPermissionLevel(level)` — `shell/core/src/shell.ts`
- `McpService.listToolsForPermissionLevel(userLevel)` — `shell/mcp-service/src/mcp-service.ts`
- `canExposeTool(permissionLevel, tool)` — `shell/mcp-service/src/mcp-registration.ts`
  (defaults missing `visibility` to `admin`)

---

## 2. Cross-brain (A2A) agent discovery

Other brains are stored as first-class **`agent` entities** and gated by an
approval lifecycle. A brain can be added by URL, from a supplied ATProto repo,
or through the opt-in bounded Jetstream consumer. All paths converge on the same
entity and lifecycle; Jetstream is not enabled in current fleet configuration.

### The agent entity

`entities/agent-discovery/src/schemas/agent.ts`:

```ts
export const AGENT_ENTITY_TYPE = "agent";

export const agentStatusSchema = z
  .enum(["discovered", "approved", "archived"])
  .describe("Discovered for review, approved for calling, or archived");
```

An agent's fields have two owners.

- The peer's card: `name`, `kind`, `organization`, `brainName` and `url` in
  the frontmatter, and the `about` and `skills` sections of the body. The
  brain reads them from the verified card and refreshes them from it. They are
  read-only in Studio, and `system_update` refuses any operation that would
  change one.
- The owner of this brain: `shownAs`, the name this brain shows the agent
  under in place of its own, and `status` in the frontmatter, and the `notes`
  section of the body.

Studio edits an agent's body as these three fields, not as markdown text. It
shows `about` and `skills` as facts and `notes` as a text field, and a save
keeps the stored `about` and `skills` whatever the request carries.

Chat and MCP clients change an agent's `notes` with `system_update`. Its
`edits`, `content`, `document` and `source` operations store a replacement
only when every read-only field, of the frontmatter and of the body, reads as
the stored document holds it. A replacement that would change one is refused
with the names of those fields, and nothing is written.

The brain also records where the agent came from: `discoveredAt`, the optional
ATProto provenance (`repoDid`, `brainDid`, `cardUri`), and `introducedBy` and
`hops` on an agent sighted through a peer's directory. These are read-only as
well. The schemas mark every read-only field with `studioWidget: "provenance"`:
`agentFrontmatterSchema` for the frontmatter and `agentBodyFieldsSchema` for
the body.

Stored and queried via `AgentDataSource`
(`entities/agent-discovery/src/datasources/agent-datasource.ts`), which can
filter by `status` and sorts by `discoveredAt DESC`.

### Agent Cards (the A2A wire format)

Each brain serves an Agent Card at the conventional well-known URL:

```
https://{domain}/.well-known/agent-card.json
```

Schema and parser live in `shell/plugins/src/a2a/agent-card-schema.ts`
(`name`, `url`, `description`, `skills[]`, `capabilities.extensions[]`).
Fetching is `fetchVerifiedAgentCard(host, { fetch })`
(`shell/plugins/src/a2a/fetch-verified-agent-card.ts`). It fetches
`https://<host>/.well-known/agent-card.json`, runs `parseAgentCard()`, and
accepts the card only when its endpoint is HTTPS on the same host, so neither a
call nor a saved contact can be redirected elsewhere. An optional anchor-profile extension
(`https://rizom.ai/ext/anchor-profile/v1`) carries operator identity.

### Skills at each visibility

A brain derives its skills twice: from public topics for everyone, and from
shared topics for the brains it trusts. The shared run
(`skill-derivation-shared`, `entities/agent-discovery/src/lib/skill-projection.ts`)
is told which public skills exist, adds only what they do not cover, and makes
no model call while no topic is shared. Its skills are `shared`, so the public
card, the public dashboard and the ATProto card never list them.

The public card sets `supportsAuthenticatedExtendedCard`, whether or not the
brain has shared skills. A peer asks for the fuller card with a signed
`agent/getAuthenticatedExtendedCard` request to `/a2a`. A peer this brain
trusts gets the shared skills beside the public ones. Every other caller, and
a trusted one when the shared skills cannot be read, gets exactly the public
card.

The other way round, `agent_connect` and the daily `agent-card-refresh` check
ask each approved peer for its fuller card over `a2a:trusted-skills:get`. The
skills it lists beyond its public card are kept in the
`agent-discovery.trusted-skills` runtime state, never in the agent's file: the
peer showed them to this brain, not to the readers of its content repo.
`network_ask` uses them to pick peers only for a trusted or admin asker, and
the agent network widget lists them only for the same people. A peer that
stops trusting this brain, or that this brain stops approving, loses them at
the next refresh. A peer that cannot be reached keeps them.

`network_ask` picks among the contacts the asker may see. One saved as Shared
is asked for a trusted or admin asker, one saved as Restricted for an admin,
and neither is named to anyone else.

### <a name="the-discovered--approved--callable-lifecycle"></a>The discovered → approved → callable lifecycle

This is the heart of cross-brain discovery: **discovery never implies access.**

- **Default on discovery is `discovered`.**
  `build-agent-content.ts`: `const status = options.status ?? "discovered";`
- **Calls are gated on an approval kept in runtime state.** The A2A client
  refuses any saved peer an admin has not approved
  (`interfaces/a2a/src/client.ts`):

  ```ts
  if (!(await deps.isContactApproved?.(agentId))) {
    return {
      success: false,
      error: `Agent ${agentId} is discovered but not approved yet. Approve it first.`,
    };
  }
  ```

  The approval lives in the `a2a.contact-approvals` runtime-state namespace,
  not in the agent's file. An agent is content: anyone who can write the
  content repo can edit its `status`, so the status shows the approval and
  never gives it. An entry edited to `approved` without one is put back to
  `discovered`, and an approved one edited back to `discovered` loses its
  approval, so nobody is contacted whom the directory shows as still to be
  approved.

- **Approval** is `agent_set_standing` with `contact: "approved"` (and
  `"archived"` to stop contacting a peer), an admin-only tool that confirms
  first. It records the approval and then writes the status to match.
  Connecting a new peer with `agent_connect` and the Inbox's connect action
  record it the same way. `agent_connect` never changes a saved contact's
  standing: it refreshes the card of an approved one and refuses a discovered
  or archived one.
- **What a peer is granted lasts as long as the contact.** The approval to
  contact it and its trusted inbound access both end when the contact is
  deleted or archived, whoever makes the change: a tool, the Inbox, an edited
  file or an expired card. The access also ends when the contact is given
  another address. A contact that went while the brain was stopped is caught
  up at the next start. One saved again starts as any new contact does. Only
  an admin can delete a contact, also where an owner lets others delete. Approving or restoring a contact never grants it, and an archived
  contact cannot be given it. When the access cannot be revoked, archiving
  stops there and says so, and the contact stays as it was.
- **Shared entities travel without a model.** A brain declares the
  `https://rizom.ai/ext/entity-sharing/v1` extension on its Agent Card and
  serves an entity its owner marked `shared` to a peer it trusts (content
  types only: the brain's own system records are never served or listed), when a
  signed `message/send` asks for it by type and id with the
  `X-A2A-Extensions` header. The request is answered before any model sees
  it, and every miss (not trusted, not shared, not published, not there) is
  the same `404`. What is served is signed: the owner signs the document's
  hash with its type, id and the time, using the key it publishes for A2A,
  and the asking brain takes nothing whose hash or signature does not check
  out against the peer it asked.
- **A copy is its own type.** An admin works with what a peer shares through
  one tool, `agent_shared_entities`: `list` names what the peer shares
  with this brain, `show` returns an entity's text and
  saves nothing, `take` saves a copy after confirmation, `drop` removes
  one. A copy is a `shared-copy` entity, never a note or a post of this
  brain's own, and it is taken only when the document fits this brain's own
  schema for its type. It is readable by this brain's trusted users and
  never by the public, cannot be edited, is not written to the content
  repo, and is never served onward to another brain: a peer's question is
  answered without the copies, however much this brain trusts that peer.
  An answer this brain gives from a copy is marked, and so is each answer
  given while that one is among the conversation's last 50 messages. An
  answer marked only for an earlier one marks none after it, so the effect
  ends 50 messages after the last read. Channel memory (decisions, insights
  and action items) is made without the marked answers, so a copy's text does
  not reach a peer that way.
- **An entry written from what a peer shared stays here.** This protection
  follows what the brain reads and writes. It is not a guarantee about text:
  words that leave the brain's own reads and writes, as the limits below say,
  leave it too. The entry names
  the peers in its `fromBrains` header, whatever its visibility. While it
  names any, this brain's own people read it as usual and nothing gives it
  to another brain or to the public: not an answer, a search, a list or a
  count, not the sharing protocol, not a site page, a feed or a published
  post, and topics and other derived entries are made without it.
  - It is marked when a turn, a confirmed action, a single tool call or a job
    creates, changes or generates it after reading a copy, an entry already
    marked, a peer's text (`agent_shared_entities` with `show`) or a peer's
    answer (`agent_call`, `network_ask`). A job also carries what the turn
    that queued it had read. A file import counts for each file on its own.
  - **The rule for a write.** A write is marked when content from what was read
    can be in the text or the fields it stores. One that only sets a link, a
    flag, a status or other bookkeeping is not: a cover set on a post, a note
    kept as history after it was refined, a card moved, an entry published. In
    code such a write says so with `carriesNoReadContent`, and any write that
    does not say it is marked.
  - A comment and a conflict hold an entry's own words, so each is marked
    while its entry is. Allow sharing on the entry frees them of the brains
    they had from the entry alone: one that itself holds words of a brain
    stays marked with it. A language version follows its entry as well.
  - Putting an answer into an entry from Studio's Ask panel marks the entry
    when it is saved: with the connected brain that answered, or with the
    brains this brain's own answer was made from. Deleting the answer from
    the draft does not undo that, since words of it can remain: discard the
    draft and make the change in the saved version instead.
  - **Only a read that hands over content counts.** Getting an entry, a search
    result that quotes it, an earlier version from its git history and its
    text given to a model all count. A list row counts when one of these
    fields holds text, since they hold the entry's own prose:
    `description`, `excerpt`, `subtitle`, `summary`; an image's `alt`; a
    comment's `quote`, `before` and `after`; a project's `goal`, `nextStep`
    and `value`; a skill's `examples`; a copy's `sourceHeader`; and in the
    brain's own page, profile and style guide `tagline`, `intro`,
    `currentFocus`, `contactNote`, `mapCaption`, `refusal`, `cta`,
    `sections`, `messaging`, `voice` and `visual`. Every other field, such as
    a title, an author, tags, a series, a status, dates and addresses, does
    not count, however many words it has. Neither does an entry a search
    looked at and did not return, listing contacts, reading a peer's card or
    listing what a peer shares.
  - An answer that read such content counts for the conversation while it is
    among the messages the model is given, the last 50. An answer that only
    had one of those before it does not pass it on, so the effect ends 50
    messages after the last real read.
  - **A public entry never leaves the site unannounced.** When a write would
    keep a public entry here, the approval names the brains and says what
    happens, and the person applies it or cancels. A direct tool call is
    refused with the same words until it says `keepHere: true`. Studio asks
    an Admin before it saves, before it keeps a save that came too late as a
    conflict, and before it applies one; the Inbox says it on the conflict. A
    save from a drive, a tool that has no approval of its own and a job are
    refused, and nothing is written: a job's result says why. A FAQ kept here
    is not merged into a public FAQ that asks the same; both stay, and the
    Inbox says why. A site build warns about each section text it leaves out.
  - What the brain says of itself (`anchor-profile`, `brain-character`,
    `site-info`) is told to anyone, so a write to it from such a turn is
    refused. Make the change in Studio, or in a conversation that did not use
    their content.
  - An admin ends it for one entry with **Allow sharing** in Studio, which
    the audit log records. Nothing else does: a save that leaves the field out
    keeps it. Removing `fromBrains` from the file in the content repo also
    ends it, since whoever can push there decides what an entry holds, and
    the repo's history records it. A file that did not change since the brain
    last wrote or read it, a document's `.meta.json` included, is written
    back instead and marks nothing again.
  - An image has no header, so its mark is stored with the entry only and is
    lost if the brain is rebuilt from its files, as an image's visibility is.
  - **The rule for an outside assistant.** Each MCP call is a turn of its own,
    so the brain cannot see what an assistant writes from an earlier call. A
    result that used a peer's content names the peers in `fromBrains`: pass
    those domains as `writtenFrom` to `system_create`, `system_update` or
    `system_generate` when saving anything written from it. It only adds
    brains to what the call itself read. Each must be a contact of this brain;
    for one that is not, pass `another brain`. Only an Admin may say it of an
    entry that is public, because it takes the entry off the site.
  - A brain that answers a seminar question answers for publication, and every
    message it receives in a seminar says so. The answers peers give to a
    seminar therefore do not mark it. What its question was asked with does.
  - **What it does not cover.**
    - Text a person types, pastes or quotes in a channel or a room.
    - The brain's own words two steps on. An answer that repeats an earlier
      answer after the last read has left the 50 messages is not marked, and
      neither is what is saved from it.
    - A title. It is shown wherever its entry is listed or linked, and
      reading one does not count.
    - What the brain sends in a question. Asking a peer, or holding a seminar,
      sends the question to them, whatever was read before it was written.
    - An outside assistant that leaves `writtenFrom` out.
    - Entries written before this existed.
- **A copy stays current while its owner shares it.** A daily check asks the
  owner again. New text replaces the copy. When the owner answers that it
  shares the entity no longer, the text is erased and a stub stays: the
  title, the source, the dates, and the signed hash. An owner that cannot
  be reached, or whose answer does not verify, changes nothing. Archiving a
  peer erases every copy taken from it the same way, and the confirmation
  says how many.
- **Adding by URL is not approving.** `system_create` for an `agent` with a
  URL runs `agent:generation` (`entities/agent-discovery/src/lib/agent-generation.ts`),
  which fetches and verifies the card and saves the agent as `discovered`
  unless the job is given another status. A status alone approves nobody: only
  `agent_connect`, the Inbox's connect action, or `agent_set_standing`
  records the approval in runtime state, and only then can the peer be called.

So the gate is held in exactly one place — the `agent_call` tool, through
`isContactApproved`, which reads the `a2a.contact-approvals` runtime state —
and every discovery path only adds or enriches entries for it to check. The
agent's `status` mirrors that approval for people reading the directory.

### ATProto card discovery (the shipped network slice)

A brain publishes a signed `ai.rizom.brain.card` record to its PDS under
record key `self` (`buildBrainCardRecord` in `plugins/atproto/src/records.ts`).
There is no tool for it: the `atproto` plugin queues a `publish-card` operation
once the brain is ready, and again whenever a `skill` entity or the brain's
identity changes (`plugins/atproto/src/plugin.ts`). It carries brain identity
(DID, name, role, purpose), a minimal anchor snapshot, public skills, and the
site URL.

Discovery is seeded:
`discoverBrainCards()` (`plugins/atproto/src/plugin.ts`) takes supplied repo
DIDs/handles (from the Jetstream consumer, or
`plugins/atproto/scripts/smoke-discovery.ts`; no tool exposes it), resolves each PDS, fetches the card through
`com.atproto.repo.getRecord`, validates it against the lexicon, and emits an
`ATPROTO_BRAIN_CARD_DISCOVERED` event. The agent-directory side
(`atproto-card-events.ts`) upserts an `agent` entity from that event —
**preserving an existing `approved` status and only defaulting new entries to
`discovered`** — so a card refresh can enrich a known peer but never silently
grant it call access.

### Signed peer identity

A2A requests use RFC 9421 HTTP Message Signatures. Each brain serves its public
keys, peer trust stores the approved domain/key binding and permission grant,
and inbound tasks bind the verified caller rather than accepting a claimed role
from request content. This replaces bearer-token identity for trusted peers
without making discovery itself an approval.

### Bundle ownership

The `agents` capability lives in the posture-independent `core` bundle. Web and
federation bundles provide publication/discovery channels; they do not own the
agent entity or approval lifecycle.

### Seminars

A brain with the `seminar` capability holds seminars between its approved
peers. `seminar_hold` puts one question to every approved peer at once, has
them answer each other, and keeps each peer's turn verbatim, with its sources,
as a draft `seminar` entity the owner reads and publishes. A brain that answers
answers for publication, and each message tells it so. Each turn goes out
through the A2A interface, so the same approval gate applies: only approved
contacts take part. See
[Seminars](./seminars.md).

---

## What's coming

> Everything above is shipped. This section is the planned trajectory, owned by
> the plan docs cited in each bullet. Treat it as direction, not current
> behavior — and expect these plans to be deleted once they ship, so verify
> against code before relying on any of it.

- **Safe ambient network discovery** — [AT Protocol integration](./plans/atproto-integration.md).
  The bounded Jetstream consumer, durable cursor/dedupe state, authoritative PDS
  refetch, and egress checks exist, but no fleet instance enables them. Before a
  canary, discovery must be corrected to known-peer monitoring so an unknown valid
  card cannot create an approved or implicitly trusted relationship. Configurable
  allow/deny filters and later ingestion/feed work follow only after that gate.
- **Trust calibration in real use** — [Identity and trust](./architecture/identity-and-trust.md).
  Signed transport and runtime identity are shipped; sustained collective use must
  now show whether peer grants, attribution, and review surfaces communicate the
  right trust boundaries.
