# Identity & trust architecture

Who is talking to a brain, and why it believes them: the shared model behind
the [`auth-service`](../../shell/auth-service/README.md) for people, signed A2A
requests (RFC 9421, `shared/http-signatures`) for brains, and the platform
channels that carry both. Each decision below is implemented; the open ATProto
identity work is in [atproto-integration.md](../plans/atproto-integration.md).

## The map

Three kinds of subject talk to a brain, over five kinds of channel:

| Subject                           | Channel                                          | Identity primitive                                                                                                  | Owning plan                                               |
| --------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Humans (operator, collaborators)  | Session interfaces (dashboard, web-chat, Studio) | Passkey → `usr_<uuid>` session                                                                                      | shipped (`shell/auth-service`)                            |
| Humans signing in through a brain | Session interfaces and MCP, through `/login`     | Linked brain: `oauth:<issuer>:<sub>` claim → `usr_<uuid>` session, with the Matrix account that brain runs for them | [cross-brain-sign-in.md](../plans/cross-brain-sign-in.md) |
| External clients (agents, IDEs)   | MCP over HTTP                                    | OAuth bearer, `sub` = user id                                                                                       | shipped (`shell/auth-service`)                            |
| Peer brains (directed RPC)        | A2A                                              | Domain, proven by RFC 9421 signature                                                                                | shipped (`shared/http-signatures`)                        |
| Peer brains (ambient pub/sub)     | AT Protocol                                      | DID (`did:web:<domain>` by convention)                                                                              | [atproto-integration.md](../plans/atproto-integration.md) |
| Platform users                    | Discord, Slack (and future platform adapters)    | Platform id (`discord:<snowflake>`) + rules                                                                         | interface config / `brain.yaml` rules                     |
| Platform users                    | Matrix                                           | Matrix user id (`matrix:@user:<domain>`)                                                                            | [matrix-server](../../plugins/matrix-server/README.md)    |

Everything downstream of identity is the same: the resolved subject maps
into the single permission model (`admin` / `trusted` / `public`) through
`permissionService`, while Anchor ownership remains an independent identity facet. The agent enforces tool visibility per permission level. No
channel gets its own authorization scheme — channels differ only in how
they _prove_ who the caller is.

## Decisions

### 1. The permission model is the single authority

Already true in code and restated here so no plan re-litigates it: every
channel resolves its caller to `admin`/`trusted`/`public` and hands off.
A2A signing changes what feeds the identity column, not the model.
Multi-user changes who the subjects are, not the levels. MCP's CQRS
redesign gates commands behind the agent, which filters by the same
levels. Anything proposing a new authorization vocabulary is wrong by
default.

Where people read along, one more thing counts: the **place**. A channel or
room has a level, the lowest among those who can read it, and never above
`trusted`. An interface passes it as the turn's `audience`, next to the
asker's own level; without one the conversation is private. From there on:

- `userPermissionLevel` is the lower of the two. Everything that reads or
  shows by it keeps to the place, so a path that ignores the place shows too
  little rather than too much.
- `actorPermissionLevel` is the asker's own level. It only authorizes what
  they do.

An action above the place's level runs without the place's address and
reports only whether it worked; one that needs approval is refused there. How
each platform finds its level is in
[Interface Setup](../interface-setup.md#what-the-brain-shows-in-a-shared-place).

### 2. A brain's canonical identity is its domain

A brain runs at a domain; the domain is the identity peers trust. The two
brain-to-brain channels express the _same_ identity in their native form:

- **A2A** uses the bare domain, proven per-request by an RFC 9421
  signature whose `keyid` resolves to `https://<domain>/.well-known/jwks.json`.
- **ATProto** uses the DID form. `did:web:<domain>` _is_ domain identity
  (it resolves to a key document at a well-known path on that domain), so
  the existing `did:web:<site-host>` convention for the brain DID is
  confirmed — it is not a second identity, it is the same one spelled for
  the ATProto ecosystem. A `did:plc` from a PDS account is **repo**
  identity (who owns the data repository), never brain identity.

No new identifier scheme is invented anywhere. If content portability
ever demands DID-first identity (a brain moving domains without losing
its history), that is a deliberate future migration in which the domain
becomes the human-legible alias of a portable DID — not something any
current plan should half-build.

### 3. One key-custody home; purpose-bound keypairs; one publication point

A brain holds exactly two keypairs, and `shell/auth-service` owns the
lifecycle (generate on first boot, persist under runtime auth storage,
reload, rotate) for both:

- **ES256** — OAuth/JWT signing, including the ID tokens auth-service issues as an
  OpenID Connect provider.
- **Ed25519** — A2A request signing, and the signature over the content hash of
  every entity the brain shares with a peer.

Both are published in the single `/.well-known/jwks.json`, distinguished
by `alg`. Purpose separation is deliberate: rotating the OAuth key must
not invalidate A2A peer relationships, and vice versa.

ATProto record-signing keys are **not** brain-held in the current phase:
the PDS custodies them, and the brain authenticates _to_ the PDS
(app-password today, OAuth per the atproto plan). If a brain ever runs
its own PDS, those keys join the same custody module — but that is a
hosting decision, not an identity decision.

### 4. The agent directory is the single trust-establishment flow; grants live on the runtime plane

Both brain-to-brain channels converge on the existing `agent` entity's
discovered → approved lifecycle:

- A2A peer approval fetches the peer's agent card and JWKS.
- ATProto discovery ingests signed brain cards into the same directory as
  reviewable `agent` entities (already implemented as the bounded
  discovery slice).

Approval is one anchor-confirmed action covering **both directions**: an
outbound contact approval is written to the `a2a.contact-approvals`
runtime state, and a peer-trust record — **domain + pinned key
fingerprint + granted inbound level** (`trusted`/`public`; `admin` is
never grantable to a peer) — is written to runtime auth storage. The
entity's `approved` status only displays the approval. The runtime
records, not the entity, are what outbound calling and inbound
verification consult. This is the same content/runtime
split as decision 3 in reverse: agent entities are git-synced brain-data
ingested automatically by directory-sync, so an entity-borne grant would
let anyone with a commit to the content repo mint themselves inbound
trust. Authorization state never rides the content plane.

The fingerprint pin is trust-on-first-use: if a peer's published keys
later change without overlap (no grace-window rotation via JWKS
multi-key publishing), the peer drops back to discovered and requires
re-approval. No secret is ever exchanged in any trust flow.

### 5. Humans and brains stay distinct actors; peer association grants nothing

Auth users attach to stable person subjects that own verified human identity claims such as Discord and email. External brains remain independent actors with their own DIDs, domains, keys, peer trust, and attribution.

A person may have an optional `person_external_peers` association for Admin-console discovery and profile display. That association is not representation or delegation: it never turns a brain into a human login identity, inherits no person role, changes no A2A trust, and creates no `onBehalfOf` attribution. Actions by the external brain remain attributed to that brain.

Peer-first invitation may create an invited local account and the independent peer association atomically, but setup still requires human control of a verified delivery channel and passkey. Raw provider subjects and machine identifiers remain private runtime evidence, and auth administration remains non-model-visible.

### 6. An individual read grant is the only exception to role-based record visibility

Roles determine ordinary access. In Studio’s **Shared with me**, an active Admin can give one active local person read access to one content record: a note, post, Board card, image, stored PDF or EPUB, or any other type its definition does not exclude. The reader sees only what the type declares for readers, in **Library → Shared with me**. This changes neither the recipient’s role nor the record’s visibility. A Public invitation establishes an account, not a grant or a collaborator role. Signing in, receiving a notice or following a link is never sufficient evidence of access.

An Admin can also name a set of people as a group and grant the group read access to a record. The group is a second way to name the readers of one record, not a role: it grants nothing until a record is shared with it, and it never widens ordinary role-based reads. Membership is live. A person reads the group's records while they are an active member, so adding them reaches everything already shared with the group and removing them ends it. An editor's audience review covers the group's current members and asks again when the group gains a reader.

Like peer trust, grants live in private runtime storage (`auth.db`), outside synced content. Each read must match the signed-in person’s current grant and the record’s current sharing key. Revocation, replacement or tightening visibility ends the exception. Only **Shared with me** can search individually granted records, and only by their reader-visible text and title. The grant cannot authorize edits, related records, general search, regular Chat retrieval, exports or public site output.

**Private chat** in **Shared with me** requires existing Chat permission. It uses a separate encrypted thread bound to one person and account, with no agent tools or memory events. Each exchange inherits the original grant IDs behind its selected records and every earlier exchange sent to the model. Studio checks the role and all those grants before replaying the exchange, returning an answer or delivering a text summary. A new grant to the same record cannot restore old answers, and neither can rejoining a group.
