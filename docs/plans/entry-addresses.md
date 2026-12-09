# Plan: Entry Addresses

## Status

Accepted 2026-12-07. Built: phase 1, the walking skeleton (#1295); phase 3, linking in the editors (#1299); phase 4, search across brains (#1297); Ask's sources from other brains carrying their address and opening through the resolver (#1305); Related across brains, the editors' option, off by default; and phase 5, meaning, not text. Phase 2, one address everywhere, is built (#1322): references and shared copies hold `address`, moved on start; trusted brains resolve shared entries; a link that stops resolving is flagged in the Inbox; shared copies sit on the drive and in the editors at `@brain/type/id`, read-only; `agent/` is off the drive. The brain's resolver answers from a shared copy held here, as the person asking may see it, and following a link to an entry a trusted brain shares opens its text, read-only, in Neovim, Obsidian and Studio (PR pending). Everything in this plan is built. Related across brains sends the title and opening together cut to 500 characters, the most a `search` op takes. The owner decided that one entry address is the foundation, that linking to connected brains' entries and searching, asking and (as an option) finding related entries across them are built on it in this plan, and settled the questions listed under Decisions.

## Goal

An entry anywhere in the network has one address: its brain, its type and its id. Everything that points at an entry holds that address, and one resolver turns it into what each place needs. On that:

- a note links to an entry of a connected brain as easily as to one of its own, in Studio, Obsidian, Neovim and on the site;
- search and Ask in the editors reach connected brains, and what they find from another brain is marked as theirs and opens from its address.

## Context

Today three things name another brain's entry, and they disagree:

- **Shared copies** (`entities/agent-discovery`, type `shared-copy`) record `sourceBrain` as the peer's **domain**, plus `sourceEntityType` and `sourceEntityId` (`src/schemas/shared-copy.ts`). The copy's own id is `peer--type--id` slugified (`sharedCopyId` in `src/lib/shared-copies.ts`), which cannot be read back into an address.
- **References** (`entities/reference`) record `sourceBrain` as the brain's **DID**, plus `sourceUri` (`at://`), `url` (the page) and the source type and id (`src/schemas/reference.ts`, `src/lib/source-record.ts`).
- **Connected brains** (`agent` entities) are keyed by **domain** (`agent_connect` in `entities/agent-discovery/src/tools/agent-connect.ts`).

Links cannot name another brain at all. `[[type/id#heading|words]]` (`shared/utils/src/wiki-link.ts`) resolves within the brain only: `parseWikiTarget` splits at the last `/`, so `[[yeehaa.io/post/x]]` today reads as type `yeehaa.io/post`. The site resolver (`shared/site-engine/src/site-link-resolver.ts`), Studio, Obsidian and Neovim all resolve locally, and a link nothing places renders as its words.

Between brains there is one signed, model-free channel: the A2A extension `https://rizom.ai/ext/entity-sharing/v1` with ops `get` and `list` (`shared/contracts/src/a2a.ts`). It serves only entries marked `shared`, published, to a caller the owner trusts (`interfaces/a2a/src/entity-sharing.ts`). `network_ask` asks up to three approved peers a question through a full model turn (`entities/agent-discovery/src/tools/network-ask.ts`), and the editors' Ask already reaches it: their questions run as an ordinary chat turn at the asker's level (`plugins/webdav/src/dav-ask.ts`). A peer's sources come back with a URL and no path.

Found on the way: the drive lists every registered type, so `agent/` and `shared-copy/` appear on it and sync into vaults (`plugins/webdav/src/dav-tree.ts` filters only file types and conflicts). Saving into them is refused.

## Design

### The address

An entry address is `{ brain?, type, id, heading? }`, defined once with Zod in a shared package and used everywhere an entry is pointed at.

- **brain** is the brain's domain, lowercased: `yeehaa.io`. Absent, it is this brain. The DID, the A2A endpoint and the display name are properties of the `agent` entry for that domain, never part of an address.
- **type** is a registered type name. Registration enforces `^[a-z][a-z0-9-]*$`, which every type already meets, so a type can never be mistaken for a brain.
- **id** is the entry's id as stored, `:` included for contained entries.

Written forms, each with one parser and one formatter:

| Where                      | Form                                                        |
| -------------------------- | ----------------------------------------------------------- |
| A link in Markdown         | `[[@yeehaa.io/post/scale-without-a-center#heading\|words]]` |
| A link to this brain       | `[[post/scale-without-a-center\|words]]`, as today          |
| A field holding an address | `@yeehaa.io/post/scale-without-a-center`                    |

The `@` marks the brain: unambiguous against types, ids and headings, and read as a handle the way atproto shows `@yeehaa.io`.

### What holds an address

- **Links** in any entry.
- **References** stay what they are, a curator's choice to feature another brain's entry, and hold its address: `sourceBrain`, `sourceEntityType` and `sourceEntityId` fold into one `address` field; `sourceUri` stays as provenance for those captured from atproto. A link does not make one: a site's references list shows drafts in preview, so a reference per link would feature every link.
- **Shared copies** hold the address of their source in place of the three fields. The copy's own id stays a local id.
- **Ask sources** from another brain carry the address beside the URL.

### Resolving

One resolver, in the brain, turns an address into the best it can offer the person asking, in this order:

```text
address
  ├─ no brain, or this brain → the local entry ─── missing → "names no entry"
  ├─ a shared copy of it here, visible to the asker → the copy (read-only)
  ├─ the brain is connected and answers resolve
  │    ├─ public published entry → title + page URL        (anyone)
  │    ├─ shared entry, asker's brain trusted → signed text (as get today)
  │    └─ neither → "not shared with you"
  ├─ the brain does not answer → the last resolve, marked stale
  └─ never resolved, brain unknown → the link's words, and the address
```

- **A new `resolve` op** on the entity-sharing extension answers an address with `{ title, url }` for a public, published entry to any caller, and with the signed document for a `shared` entry to a trusted caller, under the existing rules. No model runs.
- **The site** renders a link to another brain as a link to the page URL from the last resolve, gathered when it builds (`site:entry-links`). A link whose entry is not public renders as its words, never as a dead link.
- **Resolving is recorded**: when an entry that links to another brain is saved, agent-discovery, which holds this brain's relation to other brains, resolves each new address and keeps the answer in its runtime state (`agent-discovery.entry-links`); it re-resolves them daily, as shared copies are refreshed, and a brain that does not answer keeps its last page. A link that stops resolving is flagged in the Inbox, not removed.

### Linking from the editors

```text
type [[@ → the connected brains (agent entries, approved)
  └─ pick yeehaa.io → its entries: what it shares with you, and its public ones
        └─ pick one → [[@yeehaa.io/post/x|Its title]]
gf / click on such a link
  ├─ a shared copy → its file in the vault, @yeehaa.io/post/x.md, read-only
  ├─ a shared entry not taken → its text, read-only (Neovim: a nomodifiable
  │                             buffer; Obsidian: a read-only view)
  ├─ public only → the page opens in the browser
  └─ not reachable → says so, with the last known title
```

The drive gains `.brain/brains` (connected brains) and `.brain/resolve?address=` (the resolver's answer); `brain vault --json` passes both on, as it does `related` and `search`.

### Searching and asking across brains

```text
search "tea ceremonies", across connected brains
  ├─ this brain's search, as today
  └─ each connected brain, in parallel, a `search` op (no model):
       ├─ answers → results with address, title, excerpt, page URL
       ├─ slow (> 5 s) → left out, named as not answering
       └─ refuses (not connected, not trusted) → left out silently
  → one list, this brain's first, each result marked with its brain
```

- **A new `search` op** on the entity-sharing extension searches the owner's entries the caller may see: public ones for any brain, `shared` ones too for a trusted one. It sends only the words the person typed, never their notes. Its cost is set by the brain asked (see Load on the brain asked).
- **The drive's search** takes `brains=all` (or a list of domains); the editors offer "this brain" and "across brains".
- **Ask** keeps using `network_ask`; its sources carry addresses, so the editors open them through the resolver like any link.
- **Related** stays within this brain and its shared copies unless the person turns on Related across brains (below).

### Related across brains, as an option

Off by default; a setting in each editor ("Related across connected brains" in Obsidian, `related = { other_brains = true }` in Neovim).

```text
the note you are in, the pane open, the option on
  ├─ this brain's related entries, at once, as today
  └─ after 2 s on the note, each connected brain, in parallel, a `search` op with
     the note's meaning, or its title and first 500 characters (see below)
       ├─ answers → added below, each marked with its brain
       ├─ busy (its limit reached) → not asked again until its hour is up
       └─ slow (> 5 s) → left out, named as not answering
  the answer is kept per note until the note is saved
```

The pane's heading says "across brains" while the option is on, so the person always knows what leaves their brain: the title and opening of the note they are in, to brains they connected with, and nothing else.

### Load on the brain asked

The brain asked sets the cost, not the one asking:

- **Its own limits.** A brain answers at most 60 `search` ops an hour from any one brain, and the `a2a.publicAsks` daily budget caps them all; past either it answers `busy`. The owner can lower both or turn searches from other brains off.
- **A frugal asker.** The asking brain asks only on a person's search, or for Related after 2 s on a note with the pane open; it keeps each answer until the note changes, and stops asking a brain that said `busy` until its hour is up.
- **Meaning, not text, when it can.** The `search` op carries, beside the words, a `vector` of exactly those words, with the model, dimensions and prompt revision that made it. The asker embeds the words once per search, only when at least one brain will be asked, and sends the words alone when embedding fails or is slow. When the brain asked indexes with the same model, dimensions and prompt revision, and the vector holds that many finite numbers, it compares directly, with no embedding call of its own; otherwise it embeds the words, as a brain from before vectors does, which drops the unknown key. There is no refusal and no second ask. The brain asked counts the search against its limits either way. The fleet indexes with one model today, so most asks cost a lookup only. A vector is never of a stored entry, only of the words sent: it carries their meaning, and goes only where they would.

### The drive and other brains' entries

- **Shared copies** are laid out on the drive by their address: `@yeehaa.io/post/scale-without-a-center.md`. A link `[[@yeehaa.io/post/scale-without-a-center]]` is then a path in the vault: Obsidian follows it and shows it in its graph and backlinks, Neovim's `gf` opens it, and grep and Telescope find it, offline. The editors open these files read-only; the drive refuses saves to them, as it does now.
- **Connected brains' records** (`agent/`) leave the drive: they are system records nobody edits there.

## Phases

Each phase is one PR, ends usable, and needs a brain release before deployed brains have it.

1. **Walking skeleton.** The address schema, parser and formatter in a shared package; type names enforced; `[[@brain/type/id]]` in the link grammar; the `resolve` op for public entries; agent-discovery resolving such a link when it is saved, and daily; the site rendering it as a link to the other brain's page. Proven between two test apps.
2. **One address everywhere.** References and shared copies hold `address`; a one-time move of existing entries; `shared`-entry resolve for trusted callers; the Inbox flag for a link that stops resolving; shared copies on the drive under `@brain/type/id`, read-only in both editors; `agent/` off the drive.
3. **Linking in the editors.** `.brain/brains` and `.brain/resolve`; completion after `[[@` and opening such a link in Obsidian and Neovim; Studio's editor the same.
4. **Search across brains.** The `search` op with its limits (per-brain hourly limit, `busy`, the daily budget), the drive's `brains=` and the editors' choice; results marked with their brain.
   . **Related across brains.** The editors' option, the 2 s wait and the per-note cache.
5. **Meaning, not text.** A vector of the words, with its model, on the `search` op beside them, compared directly where the model matches, the words embedded otherwise.

## Decisions

Settled with the owner on 2026-12-07:

1. **Link form.** `[[@yeehaa.io/post/x|words]]`; this brain's entries keep `[[post/x]]`.
2. **Public entries.** Any brain may resolve and search a brain's public entries; `shared` ones only a trusted brain.
3. **Shared copies in the vault.** Laid out by address under `@brain/type/id`, read-only; `agent/` off the drive.
4. **Related across brains.** An option in each editor, off by default, sending the note's title and first 500 characters, or its meaning as a vector.
5. **Load.** The brain asked sets the limits (60 an hour per brain, the daily budget, `busy`); the asker is frugal; vectors replace text where the model matches.

## Verification

- Two test apps connected to each other: a link from one to the other's public post renders on the site as a link to its page; agent-discovery holds its address, title and page.
- A shared entry resolves for a trusted brain and not for a public one; a stopped brain leaves the last title in place and flags it.
- Obsidian and Neovim: completion after `[[@`, opening the link, search across brains with a stopped peer named as not answering.
- No note text leaves the brain in search, nor in Related with the option off; with it on, only the title and first 500 characters, or a vector; checked in the request bodies of the `search` op.
- A brain asked more than 60 times in an hour by one brain answers `busy`, and the asker stops until the hour is up.
- With matching models a `search` op with a vector makes no embedding call on the brain asked; with different models the brain asked embeds the words, which always go too.
