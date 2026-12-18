# Plan: Shared skills for trusted brains

## Status

Agreed; being built.

A brain describes what it can do at each visibility it holds content at. Public skills come from Public content and everyone sees them. Shared skills come from Shared content and only brains it trusts see them.

## Today

- Skill derivation reads and writes Public only: `targetVisibility` is `z.literal("public")` (`entities/agent-discovery/src/lib/skill-projection.ts:41,63`). The per-visibility partitions from `e543a31a7f` (`scopedDerivedId`) are still in place, unused above Public, since the move to projection rules in `dd238a095a`.
- Skills can be Shared again (#1601), but nothing derives them and nothing shows them to another brain.
- The agent card lists Public skills only (`shell/plugins/src/a2a/public-skills.ts`). There is no card for trusted brains.
- A connected agent's skills come from its public card into our agent record (`entities/agent-discovery/src/lib/build-agent-content.ts:51`, `tools/agent-connect.ts:273`). Agent records are public by default and the public Dashboard's network widget lists them.
- A2A requests carry HTTP signatures. `resolveCaller` turns a verified peer into its trust level (`interfaces/a2a/src/a2a-interface.ts:220-246`).
- `@a2a-js/sdk` 0.3 defines `supportsAuthenticatedExtendedCard` and the `agent/getAuthenticatedExtendedCard` method.

## 1. Content changes → skills are derived per visibility

1. The skill projection runs once for Public and once for Shared. Restricted gets no run: no other brain ever reads at Restricted.
2. The Public run is unchanged.
3. The Shared run reads topics and agents at Shared scope, which includes Public. It is given the Public skills as already covered, so it adds only what they do not cover, and a generated skill named like a Public one is dropped. It writes at `shared` under `scopedDerivedId(name, "shared")`, by its own rule `skill-derivation-shared`.
4. Each run owns only its own partition. Hand-written skills keep their own visibility; neither run rewrites them.

**Failures:**

- **The Shared run fails:** the Public skills are untouched. The run retries as projection rules do.
- **A topic moves from Shared to Public:** the next Public run may derive the skill. The next Shared run then drops its own copy, because the Public set now covers it.
- **A brain has no Shared topic:** the Shared run makes no model call and changes nothing, as the Public run does when it has no topics. A brain that extracts topics at Public therefore never pays for a second call.

## 2. A trusted brain asks → it gets the fuller card

1. The public card adds `supportsAuthenticatedExtendedCard: true`. It never lists Shared skills or says how many exist.
2. `/a2a` answers `agent/getAuthenticatedExtendedCard`. The request must carry a valid HTTP signature, and `resolveCaller` decides the level.
3. A **Trusted** caller gets the card with Public and Shared skills.
4. **Any other caller** gets the public card: unsigned, invalid signature, unknown or Public peer. The answer looks the same as for a brain with no Shared skills.

**Failures:**

- **Signature check fails or the keys cannot be fetched:** the public card, with no error that reveals more exists.
- **Shared skills cannot be read:** the public card, logged. Never a partial fuller card.

## 3. We connect to or refresh a peer → we keep what it shares with us apart

1. On connect and on each card refresh, if the peer's public card advertises the fuller card, our brain asks for it with a signed request.
2. The **agent record** stays exactly what the public card says. The network widget, public card events and the content repository only ever see it.
3. Skills that appear only in the fuller card are kept in **runtime state** for that peer, beside the card refresh state, and replaced on each refresh. They are a cached answer from another brain, not our content: they never enter the content repository, whose readers the peer did not share them with. Which peers a brain contacts moved to runtime state for the same reason (`08e8ee536d`).
4. `network_ask` ranks peers by their public skills plus, for a Trusted or Admin asker only, the cached trusted-only skills.
5. Studio's agent page shows the cached skills to Trusted and Admin users under "Also shared with us". They are read-only: nobody edits another brain's skills.

**Failures:**

- **The peer does not trust us:** we receive its public card. We drop the cached skills for it.
- **The peer cannot be reached:** keep the cached skills and mark them stale, as the card refresh does today.
- **We archive or remove the peer:** drop its cached skills.
- **Runtime state is lost (a rebuilt server):** the next card refresh fetches the fuller card again.

## Slices

One PR, one commit per slice, tests first. Real projection runs and signed requests against a second in-process brain; fake only the network edge.

| Slice                  | Proof                                                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Derivation per tier | Shared topics give Shared skills, never duplicates of Public ones. A Public reader never sees them. A Shared run failure leaves Public intact.                          |
| 2. Fuller card served  | A trusted signed request gets Public and Shared skills. Unsigned, invalid or untrusted requests get exactly the public card.                                            |
| 3. Fuller card read    | Connecting to a trusting peer caches its trusted-only skills. The agent record, the content repository and the public Dashboard do not change. Losing trust drops them. |

Update the agent-discovery and A2A docs and the capability catalog with the change, and add a changeset. Delete this plan when it ships.
