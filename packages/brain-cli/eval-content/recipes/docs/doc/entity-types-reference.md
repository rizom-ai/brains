---
title: "Entity Types Reference"
section: "Technical reference"
order: 275
slug: "entity-types-reference"
description: "The built-in content types and their fields"
---

# Entity Types Reference

`brains` stores durable knowledge as typed markdown entities. Each entity type is registered by an entity plugin, validated with Zod, indexed for search, exposed through system tools, and optionally rendered by the site builder.

## Storage conventions

Directory sync maps files in `brain-data/` to entities by path:

- top-level `.md` files are notes, with `entityType: "note"`; only files directly in `brain-data/` are notes
- every subfolder is read as an entity type: files under `brain-data/<entity-type>/` use the folder name as the entity type, so `brain-data/research/idea.md` is an entity of type `research`, not a note
- nested paths below the entity-type folder become colon-separated ids: `site-content/home/hero.md` becomes entity type `site-content` with id `home:hero`
- a contained type lives in its container's folder: a `book-section` is stored under its book, at `brain-data/book/<book>/<section>.md`
- `form`, `reference`, `traffic-snapshot`, `discussion`, and `grouping-definitions` are stored as `.yaml` files
- images are stored as image files under `brain-data/image/` and documents as `.pdf` files under `brain-data/document/`
- `shared-copy` entities stay in the database and are never written to `brain-data/`

Most content entities use YAML frontmatter plus a markdown body:

```markdown
---
title: My first post
status: draft
---

Markdown body goes here.
```

The header is flat: each key holds a scalar or a list of scalars, so Obsidian shows every key as a property. Structured fields, such as a style guide's voice or a profile's links, are written as `##` sections in the body. The brain still reads files written in the older form, with nested objects in the header, and rewrites them in the current form. See [The stored format](/docs/external-plugin-authoring#the-stored-format).

Core fields such as `id`, `entityType`, `visibility`, `created`, `updated`, and the markdown body are managed by the runtime and adapters. The fields listed below are each type's metadata. Where a file states a field differently, for example as flat keys or as a body section, the section says so.

## Bundle availability

| Entity type                                     | Member (package)                                 | Selection     | Notes                                                                                       |
| ----------------------------------------------- | ------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------- |
| `brain-character`                               | identity service                                 | always        | Singleton persona and instructions source.                                                  |
| `anchor-profile`                                | identity service + `profile` (`@brains/profile`) | `core`        | Singleton person, team, or organization profile.                                            |
| `prompt`                                        | `prompt` (`@brains/prompt`)                      | `core`        | Prompt and template overrides.                                                              |
| `conflict`                                      | `conflict` (`@brains/conflict`)                  | `core`        | An edit that lost to a newer version, kept for the Inbox.                                   |
| `comment`                                       | `comment` (`@brains/comments`)                   | `web`         | A thread of comments on a passage of an entry.                                              |
| `style-guide`                                   | `style-guide` (`@brains/style-guide`)            | `core`        | Messaging, voice, and visual generation guidance.                                           |
| `note`                                          | `note` (`@brains/note`)                          | `core`        | Top-level notes and general markdown knowledge.                                             |
| `refined-note`                                  | `refined-note` (`@brains/refined-note`)          | `core`        | Worked-out notes written from notes, which they replace.                                    |
| `link`                                          | `link` (`@brains/link`)                          | `core`        | Captured links and extracted summaries.                                                     |
| `topic`                                         | `topics` (`@brains/topics`)                      | `core`        | Derived topic clusters.                                                                     |
| `agent`, `skill`, `shared-copy`                 | `agents` (`@brains/agent-discovery`)             | `core`        | Peer contacts, advertised skills, and copies peers share.                                   |
| `image`                                         | `image` (`@brains/image-plugin`)                 | `media`       | Uploaded or generated images.                                                               |
| `document`                                      | `document` (`@brains/document-plugin`)           | `media`       | Uploaded or rendered PDFs.                                                                  |
| `playbook`                                      | `playbooks` (`@brains/playbooks`)                | `automation`  | Guided workflows the agent runs with the operator.                                          |
| `grouping-definitions`                          | `studio` (`@brains/studio`)                      | `web`         | Singleton set of admin-authored groupings.                                                  |
| `review`, `assignment`, `milestone`             | `studio` (`@brains/studio`)                      | `web`         | Reviewed work, delegated work records and dated outcomes.                                   |
| `project`                                       | `studio` (`@brains/studio`)                      | `web`         | Work brief for an exact grouping value, separate from published case studies.               |
| `ask-content`                                   | `ask-content` (`@brains/ask-content`)            | `chat`        | Singleton copy for public Ask surfaces.                                                     |
| `decision`, `insight`, `action-item`, `summary` | `conversation-memory`                            | `chat`        | Decisions, insights, and tasks (`action-item`) picked up from chat spaces; older summaries. |
| `faq`                                           | `faq` (`@brains/faq`)                            | `chat`        | Draft FAQs captured from chats at the turn's visibility.                                    |
| `site-info`                                     | `site-info` (`@brains/site-info`)                | `site`        | Singleton site metadata and CTA settings.                                                   |
| `site-content`                                  | `site-content` (`@brains/site-content`)          | `site`        | Route and section content blocks.                                                           |
| `form`                                          | `form` (`@brains/form`)                          | `site`        | Public form definitions.                                                                    |
| `traffic-snapshot`                              | `analytics` (`@brains/analytics`)                | `site`        | A week of site traffic, restricted.                                                         |
| `post`                                          | `blog` (`@brains/blog`)                          | `publishing`  | Blog posts.                                                                                 |
| `series`                                        | `series` (`@brains/series`)                      | `publishing`  | Series pages derived from their members.                                                    |
| `case-study`                                    | `portfolio` (`@brains/portfolio`)                | `publishing`  | Portfolio and case-study projects.                                                          |
| `deck`                                          | `decks` (`@brains/decks`)                        | `publishing`  | Presentation decks.                                                                         |
| `pamphlet`                                      | `pamphlet` (`@brains/pamphlet`)                  | `publishing`  | Arguments printed on A4 pages in the brain's theme, fitted to them.                         |
| `social-post`                                   | `social-media` (`@brains/social-media`)          | `publishing`  | Social publishing drafts and history.                                                       |
| `newsletter`                                    | `newsletter` (`@brains/newsletter`)              | `publishing`  | Newsletter drafts, schedules, and send records.                                             |
| `reference`                                     | `references` (`@brains/reference`)               | `federation`  | Pointers to entities other brains publish.                                                  |
| `wish`                                          | `wishlist` (`@brains/wishlist`)                  | add-only      | Requests for capabilities no installed tool can fulfill.                                    |
| `swot`                                          | `assessment` (`@brains/assessment`)              | add-only      | Assessment output from capability evidence.                                                 |
| `doc`                                           | `docs` (`@brains/doc`)                           | add-only      | Documentation pages. The `team` recipe adds it.                                             |
| `guide`                                         | `guides` (`@brains/guide`)                       | add-only      | Moving-in guides for one kind of user.                                                      |
| `method`                                        | `method` (`@brains/method`)                      | add-only      | Reusable instructions with a version and ordered steps.                                     |
| `book`, `book-section`                          | `book` (`@brains/book`)                          | add-only      | Imported books and their sections, read-only.                                               |
| `seminar`                                       | `seminar` (`@brains/seminar`)                    | add-only      | One question put to approved peers, with their answers.                                     |
| `event`                                         | `calendar` (`@brains/calendar`)                  | add-only      | A calendar event; a site lists public ones.                                                 |
| `contact-request`                               | `contact` (`@brains/contact`)                    | add-only      | Contact form submissions, restricted.                                                       |
| `quiz-result`                                   | `quiz` (`@brains/quiz`)                          | add-only      | A quiz taken, and the report written from it, restricted.                                   |
| `mail-item`                                     | `email-workflows` (`@brains/email-workflows`)    | add-only      | Restricted routing summaries of inbound email.                                              |
| `email-reply-draft`                             | `@brains/email-workflows`                        | not installed | Declared for the reply-drafting flow; no brain installs it yet.                             |
| `discussion`                                    | `discussions` (`@brains/discussions`)            | add-only      | Threads elsewhere that link to the brain's domains, restricted.                             |
| `opportunity`                                   | `opportunity` (`@brains/opportunity`)            | add-only      | One grant, fellowship, programme, call, client or partnership, restricted.                  |

The table describes built-in defaults. Selection names the bundle whose members include the capability. An add-only capability is in no bundle: list its member under `add` in `brain.yaml` to install it. `add` and `remove` adjust individual members; removing a member also removes its attached config and policy contributions. The `team` bundle has no members of its own: it adjusts permissions for members the other bundles bring, and the `team` recipe adds `docs` and `action-board`.

## Common authoring surfaces

You can create and update entities through several paths:

- chat or MCP clients using `system_create`, `system_update`, `system_delete`, `system_get`, `system_list`, `system_search`, and `system_analytics`
- the generated Studio when the Studio plugin is active
- direct edits to markdown files in `brain-data/` when `directory-sync` is active
- generation jobs owned by entity plugins, for example link capture, image generation, newsletter generation, and social-post generation

Some fields are the brain's own record, such as where an entry came from or the state of its processing. A schema marks them `studioWidget: "provenance"` or `"hidden"`. Studio shows them read-only or leaves them off its form, and `system_create` and `system_update` do not set them. A type that cannot do without one has no **New** in Studio. `system_update` refuses a `fields` operation that names one, and refuses an `edits`, `content`, `document` or `source` operation whose result would change one, naming the fields. Values are compared as the fields read them, so restating a field in another order or quoting changes nothing.

## Identity entities

### `brain-character`

Singleton file: `brain-data/brain-character/brain-character.md`

Defines the brain's display identity and behavioral center of gravity.

Key fields:

- `name`
- `role`
- `purpose`
- `values`

The file states `name` and `role` in the header and `purpose` and `values` as body sections.

### `anchor-profile`

Singleton file: `brain-data/anchor-profile/anchor-profile.md`

Defines the public identity behind the brain. A2A and site surfaces can use this as profile data. Whether the anchor is a person, team, or organization is set by `anchor` in `brain.yaml`, not in the profile.

Key fields:

- `name`
- `organization`
- `description`
- `avatar`: URL or asset path to an avatar or logo
- `photo`: a photo of the people behind the anchor, as `![alt](entity://image/<id>)`
- `website`
- `email`
- `socialLinks`: a list of `{ platform, url, label }`, where `platform` is `github`, `instagram`, `linkedin`, `podcast`, `email`, or `website`

The `@brains/profile` capability adds fields for the profile kind that `kind` in `brain.yaml` selects. Every kind has `tagline`, `intro`, and `audience`:

- `professional`: `role`, `expertise`, `currentFocus`, `availability`, `headline`, `industry`, `location`
- `team`: `purpose`, `focusAreas`, `capabilities`, `workingPrinciples`
- `organization`: `mission`, `focusAreas`, `offerings`, `values`

The file states the short facts in the header. `description`, `intro`, `purpose`, `mission`, `currentFocus`, `availability`, `workingPrinciples`, and `socialLinks` are body sections, and the long-form profile story closes the body under `## Story`. Tone and visual direction do not belong in the profile.

### `style-guide`

Singleton file: `brain-data/style-guide/style-guide.md`

Defines durable generation guidance independently from represented identity. The brain writes a neutral default once startup content has settled, and never overwrites a synced or authored guide.

Key fields:

- `name`
- `messaging`: `positioning` and `audiences`
- `voice`: `summary`, `traits`, `principles`, `preferredTerms`, and `avoid`
- `visual`: `artDirection`, `composition`, `mood`, `palette`, `preferred`, and `avoid`

The file states `name` in the header. `messaging`, `voice`, and `visual` are `## Messaging`, `## Voice`, and `## Visual` body sections, each one-line value a labeled line and each list a `###` list. Free-form guidance follows under `## Guidance` and can hold examples, rationale, and exceptions:

```markdown
---
name: Default style guide
---

## Voice

- **Summary:** Clear and direct

### Avoid

- jargon

## Guidance

Quote people as they spoke.
```

Styled generation selects `voice`, `visual`, or both; neutral extraction and transformation workflows opt out.

## Core knowledge entities

### `note` — notes

Top-level markdown files in `brain-data/` become note entities.

Example paths:

```text
brain-data/README.md          # id: README, entityType: note
brain-data/meeting-ideas.md   # id: meeting-ideas, entityType: note
```

A file in a subfolder is not a note: the folder names its entity type.

Key frontmatter:

- `title` optional; falls back to the body's first `#` heading, then its first nonblank line (cut at 80 characters), then `Untitled`; a title taken from the body is shown without its Markdown marks
- `status` and `error`: set while a generation writes the note (`generating` or `failed`)

An upload kept as a note (`system_create` with the upload and `transform: "extract-markdown"`) can be a text, JSON, or PDF file. Its title is the title the request gives, else the upload's first level-1 `#` heading, else its file name. A PDF's text is extracted, one paragraph per page, with no heading, list, or table detection; a PDF over 5 MB or 50 pages is refused. To keep a PDF as a file instead, create a `document`.

Use notes for general knowledge, imported markdown, scratch material, and content that does not need a specialized workflow.

### `method` — reusable instructions

Include `method` in `add` in `brain.yaml`. Keep one Markdown file per method, such as `method/decision-tracing.md`. The same entry is editable in Studio and readable in chat. Keep individual responses and completed worksheets separate from these reusable instructions.

```markdown
---
title: Decision tracing
purpose: Find out how advice reached a decision.
version: "0.10"
maturity: pilot
visibility: restricted
---

## Before starting

Agree who can see the map.

## 1. Trace a question

Ask each person who they consulted first.

## 2. Compare routes

Mark where the accounts differ.

## Limits

A referral is not necessarily an endorsement.
```

- Required: `title`, `purpose`, `version` (quote the major and minor numbers together so `"0.10"` stays distinct from `"0.1"`) and `maturity` (`draft`, `pilot`, `ready` or `retired`).
- Optional: `steward` and `timeRequired` as text, `audience` and `outputs` as lists of text. `audience` says who the method is for. Only `visibility` controls who can read it. A draft is not automatically private.
- Use one or more consecutive `## 1. Title` headings starting at 1. Give each step instructions. Use `###` for subsections within a step. Keep preparation before the first step and supporting sections after the last.

A method is not a playbook. Reading one does not start a run or publish anything.

### `refined-note` — refined notes

A refined note is one worked-out note written from one or more notes. Saving it keeps the original notes as history. Existing links still open the originals. Notes, refined notes and documents can carry `superseded: true` independently of their processing status. `supersededBy` names a replacement as `type/id` (for example `refined-note/push-beats-pull`); Refine omits that address if the new note is more private. `system_search` and `system_list` exclude superseded entries by default. For history, pass `includeHistory: true`.

Example path:

```text
brain-data/refined-note/push-beats-pull.md
```

Key frontmatter:

- `title` required
- `summary` required; one sentence saying what the note is
- a value in at least one grouping, such as `projects: [Lighthouse]`, where a grouping applies to refined notes; the brain chooses it when it refines

Refine a note with `system_generate`: operation `prompt-from-source`, `entityType: "refined-note"` and the note as `source`; name further notes in `additionalSourceIds` to refine several into one. `prompt` is optional and gives the writing a direction. The confirmation names every note that will be kept as history. The caller must be allowed to update those notes and create the refined note. A refined note keeps no reference to the notes it came from and cannot be refined again.

### `prompt`

Prompt entities customize named generation templates.

Example path:

```text
brain-data/prompt/blog-generation.md
```

Key frontmatter:

- `title`
- `target`: template registry key, such as `blog:generation` or `link:extraction`
- `defaultHash`: hash of the default body the copy was written from; written by the brain, not by hand

At startup the brain writes a copy of every template default that has none, and keeps copies in step with their defaults:

- a copy whose body still matches `defaultHash` is untouched and is replaced when its default changes;
- an edited copy is kept, and logged once its default has changed;
- a copy without `defaultHash` that equals the current default is stamped; one that differs is kept and logged as an unverified override.

Delete a prompt to reset it: the current default is written back on the next start. Edits apply to the next generation without a restart.

### `link`

Link entities store captured web URLs and their extracted summaries. The body is the summary.

Example path:

```text
brain-data/link/example-com-article.md
```

Key frontmatter:

- `status`: `pending`, `failed`, `draft`, or `published`
- `title`
- `url`
- `description`
- `capturedAt`
- `source`: `{ ref, label }`, where the link was captured from; the file states it as `sourceRef` and `sourceLabel`
- `processingError`: why a `failed` link could not be captured, or what its page did not give; its body is empty until somebody writes in it

A link has no `domain` field; readers take the host from `url`.

Creating a link with `system_create` and `source: { kind: "url", url }` uses the standard confirmation flow, then can enqueue the link-capture workflow instead of requiring hand-written frontmatter.

### `wish`

Wish entities record a capability or outcome the brain was asked for and no installed tool could fulfill. The assistant creates one unless the user declines; a repeated request raises `requested`. [Wishes](/docs/studio#wishes) says who can make one, who sees it and how to decline it.

Key frontmatter:

- `title`
- `status`: `new`, `planned`, `in-progress`, `done`, or `declined`
- `priority`: `low`, `medium`, `high`, or `critical`
- `requested`: count of repeated requests
- `declinedReason`

### `conflict`

A conflict is an edit made over a newer version of an entity, kept so it is not lost. The brain writes one when an edit from Studio, the drive, a file, or git arrives after the entity changed. Whoever made the edit applies or dismisses it from the editor, or an admin does from the Inbox. Nobody edits a conflict, it is never public, and it stays out of search, embeddings, and projections.

Key frontmatter:

- `targetType`, `targetId`: the entity the edit was for
- `origin`: `studio`, `drive`, `file`, or `git`
- `actor`: the user who made the edit, when known
- `base`: the content hash the edit started from, when recorded
- `current`: the content hash of the version the edit would have replaced
- `edit`: the content hash of the losing text

The body is the losing file exactly as it arrived.

### `comment`

A comment is a thread of remarks on a passage of an entry: what one person said about those words, the replies, and whether it is resolved. People write them from Studio, the Obsidian plugin, and Neovim; whoever can read the entry can read and answer its threads, and no thread is ever public. The passage is kept by its words and the words around it, not by its position, so a thread stays with its passage while the entry is edited, and says so when the passage is gone. Threads move with a renamed entry and are deleted with a deleted one. A thread the brain proposes from a conversation (see [Conversation entities](#conversation-entities)) carries `proposedFrom`, and `proposedPlace` and `proposedFor` when known, until someone accepts it; it is in no list of threads before that. Nobody edits a thread as a file: it is not on the drive or in a vault, and it stays out of search, embeddings, and projections.

Key frontmatter:

- `targetType`, `targetId`: the entry the thread is about
- `quote`: the passage, as it reads in the entry now
- `before`, `after`: the words around the passage, which tell it from the same words elsewhere
- `author`: the user who opened the thread
- `resolved`, and when it is: `resolvedBy`, `resolvedName`, `resolvedAt`

The body holds the remarks, oldest first, each under a heading with the name of who made it.

## Derived knowledge entities

### `topic`

Topic entities are derived from the brain's projection sources, such as notes, refined notes, posts, decks, docs, guides, book sections, links, and the anchor profile. The exact corpus follows active bundles and members.

Key frontmatter/body:

- frontmatter `title`
- body `content`

Topic metadata is empty. Aliases used to canonicalize and merge topics are kept in the topic extractor's own store, not on the entity.

### `skill`

Skill entities are capabilities advertised through agent and A2A surfaces. With skill derivation on, the brain derives them from its topics and agents.

Key fields:

- `name`
- `description`
- `tags`
- `examples`

The file states `name` and `tags` in the header and `description` and `examples` as body sections.

The brain derives skills from its topics. One that somebody wrote, edited, or made private stays as they left it.

### `swot`

SWOT entities are derived assessment outputs. The brain derives it again when its skills or agents change, until somebody edits it or changes who may read it: then it stays as they left it. Once it is deleted, the brain derives a new one at the next such change.

Key fields:

- `strengths`
- `weaknesses`
- `opportunities`
- `threats`
- `derivedAt`

Each SWOT item has a `title` and optional `detail`. The file states `derivedAt` in the header and the four lists as body sections.

## Conversation entities

`decision`, `insight`, `action-item`, and `summary` belong to `@brains/conversation-memory`. Their files state a time range as `startedAt` and `endedAt`, and list each person in full in a People section that closes the body.

The brain picks up memory in the chat spaces listed under `spaces` in `brain.yaml`. As messages arrive there, it records tasks and decisions, and insights when the plugin's `captureInsights` option is on (it is off by default). With `captureComments` on (also off by default), what people say there about a passage of an entry they linked to is proposed as a [comment](#comment) on it, for a person to accept or dismiss. The same is proposed from a room about an entry, which is read for that and nothing else. It announces each batch in the channel, on Discord and Slack each line with an Undo, in Matrix rooms as plain text (a project's room shows its Undo in Studio); a notice it could not post becomes an Inbox item. What it records takes the plugin's `memoryVisibility`: `restricted` unless set, `shared` with the `team` bundle. Where guests can read along, it uses only [what team members say](/docs/interface-setup#what-the-brain-shows-in-a-shared-place), never what a guest says.

People see it in Studio: tasks on the **Tasks** page under Work (with the `action-board` add-on), blocked ones also in the **Inbox**; decisions and insights on the **Memory** page under Brain, open to trusted members, with who decided or stated each, where it came from, whether it still holds, and what it replaced or was replaced by.

### `decision`

Decision entities store decisions a conversation settled, or one recorded by hand, in Studio or through `system_create`, at `shared` or `restricted` visibility; it starts `shared`, and a decision is never public. The body is a heading and its text.

Key metadata:

- `conversationId`, `channelId`, `channelName`, `interfaceType`: the conversation it was said in
- `timeRange`: the span of messages it was picked up from
- `status`: `active` or `superseded`
- `supersededBy`: the id of the decision that replaced it
- `decidedBy`, `mentionedBy`: lists of people

When a later message overturns a decision the brain picked up and nobody has edited, the brain marks it `superseded` and names the decision that replaced it.

### `insight`

Insight entities store what a conversation learned or concluded, or one recorded by hand, in Studio or through `system_create`, at `shared` or `restricted` visibility; it starts `shared`, and an insight is never public. The body is a heading and its text.

Key metadata:

- `conversationId`, `channelId`, `channelName`, `interfaceType`, `timeRange`: as for a decision
- `status`: `active` or `superseded`
- `supersededBy`: the id of the decision or insight that replaced it
- `statedBy`, `mentionedBy`: lists of people

A later finding supersedes an insight as a later decision supersedes a decision.

### `action-item`

Project planning uses three optional fields: `commitment` (a boolean on the existing task), `dependsOn` (up to 50 distinct action-item IDs), and `milestone` (a milestone ID). A commitment follows the task's existing status and due date; it is not a second entity or a permission grant.

Action item entities, which Studio calls tasks, store follow-up work captured from a conversation, tracked from an Inbox item, or added on the Tasks page. `system_create` cannot create one. The body heading is the item's text.

Key metadata:

- `status`: `open`, `doing`, `blocked`, `done`, or `dropped`; dropped items leave the board
- `origin`: `conversation`, `inbox`, or `board`
- `capturedAt`
- `conversationId`, `channelId`, `channelName`, `interfaceType`: required for a conversation item
- `sourceRef`: `{ sourceId, entityType, entityId }`, the Inbox item an Inbox item came from; the file states it as `sourceRef`, `sourceEntityType`, and `sourceEntityId`
- `assignedTo`: each with `name`, optional `id` and `aliases`
- `requestedBy`: each with `id`, optional `name` and `aliases`
- `dueDate`

### `summary`

Summary entities are narrative conversation memory written by earlier versions. Nothing writes new ones; stored summaries stay readable for retrieval and agent context, and nobody creates, edits, or deletes one.

Key metadata:

- `channelId`
- `channelName`
- `interfaceType`
- `timeRange`: `{ start, end }`
- `messageCount`
- `participants`: each with `identity`, `identityAliases`, `displayName`, and `roles`
- `sourceHash`

The body contains chronological summary entries.

### `faq`

FAQ entities are questions the brain answered in chat, captured as drafts at the visibility of the turn that answered them. The owner reviews them from the Inbox and publishes them. FAQs stay out of broad search, so unreviewed answers do not feed new ones.

Key frontmatter:

- `question`
- `status`: `draft` or `published`
- `asked`: how many chat replies asked this question
- `rank`: the owner's place for it on a site, 1 first

The body holds the answer, then `Sources` the answer drew on, then any `Alternative answers` a repeated question received.

## Publishing entities

### `site-info`

Singleton file: `brain-data/site-info/site-info.md`

Defines website channel configuration and selects the represented identity. It does not own profile or generation style.

Key fields:

- `represents`: `brain` or `anchor`; defaults to `anchor`
- `title`: optional override; otherwise derived from the represented identity
- `description`: optional override; otherwise derived from the represented identity
- `copyright`
- `logo`: show the logo instead of the title text in the header
- `themeMode`: `light`, `dark`, or `system` (follow each visitor's own light or dark preference)
- `cta`: `{ heading, subtitle, buttonText, buttonLink }`
- `sections`: per-section blurbs, keyed by section id
  The file states the CTA as flat `ctaHeading`, `ctaButtonText`, and `ctaButtonLink` header keys. The CTA subtitle and the section blurbs are body sections. A file with a nested `cta` header is still read. The site in another language is site-info's language version, `site-info/site-info.<lang>.yaml`: the header's title, description, copyright and CTA keys in that language. A `translations` block in an older file is read, and moved to versions once on start.

### `site-content`

Route and section content used by configurable site packages. The id is `route:section`; the section's template comes from the site's route definition.

Example path:

```text
brain-data/site-content/home/hero.md # id: home:hero
```

The type has no metadata of its own. A frontmatter key a file keeps is kept in its stored document, which a site build reads. `routeId` and `sectionId` are retired: the id carries them.

### `doc`

Doc entities render documentation list and detail pages.

Key frontmatter:

- `title`
- `section`
- `order`
- `description`
- `slug`: optional; derived from the title when the file states none

The body contains the documentation markdown. `sourcePath` is retired.

### `guide`

Guide entities are moving-in guides: how one kind of user, such as a writer, researcher, consultant, or team, brings their material and habits into a brain.

Key fields:

- `title`
- `slug`
- `order`
- `persona`
- `for`: who the guide is for
- `recipe`: `personal`, `professional`, or `team`; unset for a guide that starts from none
- `brings`: what the guide uses from its recipe
- `section`: the docs section the guide is listed with
- `summary`: a short line shown under the persona in a docs listing
- `material`: each source of material, with `from`, `where`, `becomes` (an entity type), and `how`

The file states `for` and `material` as body sections, one `material` heading per source, above the guide's own sections. An unset field is written back unset.

### `book`

Book entities hold a published book's details and contents. An importer writes books as files; the brain never creates, edits, or deletes them. A book's text is in its sections.

Key frontmatter:

- `title`
- `source`: the URL the text came from
- `author`
- `year`
- `kind`: `work`, `nachlass`, `letters`, or `excerpt`
- `edition`
- `license`: `public-domain`, `CC-BY-SA-4.0`, or `CC-BY-NC-ND-4.0`
- `attribution`
- `published`: published in the author's lifetime, including private prints
- `length`: bytes of the book's text, summed over its sections
- `sections`: the number of sections the edition prints
- `continuations`: reading orders of entries that continue the entry before
- `shortTitle`

Only `title` is indexed as metadata; the rest stays in the file.

### `book-section`

Book section entities hold one section of a book, verbatim, cited by its section. A section is stored in its book's folder and is deleted with it.

Example path:

```text
brain-data/book/<book>/<section>.md
```

Key frontmatter:

- `title`
- `book`
- `order`: reading order within the book, from 1
- `section`: the citation unit, such as an aphorism number, `§`, or edition siglum
- `page`
- `headings`: the headings the section stands under, outermost first
- `source`

### `image`

Image entities store images as durable assets. The entity's content is an `asset://sha256/<digest>` reference; the bytes are kept content-addressed in the brain database's asset tables, in 1 MiB chunks, beside the entity row. When synced, each image is written as an image file in `brain-data/image/`. An image is generated (`system_generate` with `standalone-image` or `cover-image`), rendered from another entity's attachment, or promoted from a PNG, JPEG, GIF, or WebP upload. A generated image never replaces a stored one that only has the same title: it gets the next free id. Generating the cover of an entry again replaces the cover generated for that entry before. Rows stored inline as `data:` URLs before assets are moved into assets with `brain assets:migrate`.

Key metadata:

- `title`
- `alt`
- `altSource`: `fallback`, `generated`, or `owner`
- `format`: `png`, `jpg`, `jpeg`, `webp`, `gif`, or `svg`
- `mediaType`, `sizeBytes`
- `width`
- `height`
- `description`, `descriptionSource`: one line saying what the document is, written by the brain from its text (`generated`) or by a person (`owner`, never replaced)
- `status`: `pending`, `draft`, or `failed`; a stored document is published unless it is `pending` or `failed`; a pending or failed image has no bytes yet
- `processingError`
- `sourceUrl`
- `sourceEntityType`, `sourceEntityId`, `attachmentType`: the entity it was rendered from
- `sourceUploadId`, `sourceFilename`, `sourceMediaType`: the upload it was promoted from

Images are non-embeddable and are commonly referenced by `coverImageId` fields on posts, series, decks, projects, and social posts, and by `ogImageId` on posts, decks, and projects.

### `document`

Document entities store PDFs as durable assets, the same way images do: the content is an `asset://sha256/<digest>` reference and the bytes are in the asset tables. When synced, each document is written as a `.pdf` file in `brain-data/document/`. A document is rendered from another entity's attachment or kept from a PDF upload (`system_create` with `transform: "preserve"`). A rendered document shows pictures from elsewhere only when they are at a public `https` address.

Key metadata:

- `title`
- `mimeType`: currently `application/pdf`
- `filename`
- `pageCount`
- `sizeBytes`
- `status`: `pending`, `draft`, or `failed`
- `processingError`
- `sourceEntityType`, `sourceEntityId`
- `sourceUploadId`, `sourceFilename`, `sourceMediaType`
- `attachmentType`, such as `carousel`
- `dedupKey`

Documents are durable file artifacts. An uploaded document is found by the text read from its file: a background job reads a PDF's pages or an EPUB's sections, up to 200, and search, Chat and embeddings use that text; Studio's details panel says how far it was read. Once read, the brain writes a one-line description from the text, which Studio shows on the document's card and lets a person rewrite. A rendered document is a view of another entry and is not read. A common flow is rendering a deck carousel into a durable PDF document, attaching it to a social post, and publishing it as a native LinkedIn document/carousel post.

### `pamphlet`

A pamphlet is an argument for the public, printed on one to four A4 pages in the brain's own theme: its colors and typefaces are the theme's roles. It is made from the user's text or from a post or note (`system_create` with `source.kind: "entity"`). Its text is a copy, so fitting it never changes the source.

Key metadata:

- `title`
- `subtitle`: the line under the title
- `author`, `date`: printed in the masthead, the date as its month
- `pages`: how many pages it fills; when absent, the count nearest its text
- `status`: `generating` while it is fitted, `ready`, or `failed`
- `error`: why it could not be fitted

Its text's marks become the design: `##` a section label, `###` cards under it (a code title such as `A1` numbers its card), `{.dark}` after a label a dark block, `{.columns}` plain columns, a paragraph in italics alone a statement, a quote ending in a `— Name` line a quote with its byline, and `#` a new page under a page title.

Making a pamphlet fits it to its pages. Its page lays the text out in the browser once its fonts have loaded, splitting plain sections between paragraphs or words where a page ends and moving cards, dark blocks and statements whole, and picks the largest type that fills exactly its pages with the last at least 90% full. When no type size does, the layout names the words to cut or add, and the pamphlet's generation has the AI make the smaller edit and lays it out again, up to three times. A pamphlet that still does not fit keeps its text and is marked `failed` with the reason. Its printable attachment renders it as a PDF `document`.

## Content and marketing entities

### `post`

Blog post entities render through the blog/site packages.

Key frontmatter:

- `title`
- `slug`
- `status`: `generating`, `draft`, `queued`, `published`, or `failed`
- `publishedAt`
- `excerpt`
- `author`
- `coverImageId`
- `ogImageId`: the image used for social previews
- `series`: the one series the post is in, as a list of one name. Its place in the series is not stored: published posts come by when they were published, drafts after.
- SEO fields: `ogImage`, `canonicalUrl`

### `series`

Series entities group related posts and content. A type joins a series by declaring a `series` field, a list of names, in its own frontmatter; Studio shows the built-in Series group for it. The brain builds each series from its members and writes its description.

Key frontmatter/body:

- `title`
- `slug`
- `coverImageId`
- `generatedDescriptionHash`: the brain's mark on a description it wrote itself; it no longer fits once somebody edits the text
- body `description`

A series renamed on its members keeps its description, cover, and visibility, also when they are renamed one at a time. When the last member leaves, they go to the one newer series it joined, unless somebody wrote a description there. A text the brain wrote gives way to one a person wrote, never the other way around.

A series made private stays private, with its text, when public posts join it. A series that no public member names is removed, except a private one that somebody made by hand or that still has members.

### `deck`

Deck entities store presentation content.

Key frontmatter:

- `title`
- `slug`
- `description`
- `author`
- `status`: `generating`, `draft`, `queued`, `published`, or `failed`
- `publishedAt`
- `event`
- `coverImageId`
- `ogImageId`

When creating a deck from text without `---` separators, `slides: headings` or `slides: paragraphs` says where the slides break. The deck stores its slides, not this field.

### `review`, `assignment` and `milestone`

Studio provides three non-public Markdown records. Each has a `title`, a `status`, a free-text body and the same optional grouping fields as other contributors. Project membership does not grant access. These records are not published, embedded or used as projection sources.

- `review`: `kind` is `meeting`, `retrospective`, `pulse`, `planning`, `decision` or `progress`. Status is `draft`, `reviewed` or `archived`. Optional `periodEnd` is a date. A decision review does not replace a standing Memory decision.
- `assignment`: `proposed`, `working`, `in-review`, `completed` or `cancelled`, with optional `dueDate`. This is the human-maintained record, not a job or an instruction to the runtime.
- `milestone`: `planned`, `active`, `reached` or `cancelled`, with a required `target` date. The linked tasks hold the relationship.

Assignments and milestones can name one coordinator in `owner` as a list of member references. Dates use quoted `YYYY-MM-DD` strings.

### `project`

Create work briefs in **Chat → Projects**. Each file in `project/` has `title`, `goal`, `grouping`, `value` and `phase` (`planned`, `active`, `completed`, `archived`). The body contains working instructions. Its stable `work-` ID comes from the exact grouping key and value, not the display title. Briefs can be shared or restricted, never public. Cards and documents carry membership; private conversation links are not stored in this file. Before upgrading a legacy portfolio, [move its files to `case-study/`](/guides/self-hosting#portfolio-to-case-study) and migrate typed references.

### `case-study`

Case studies describe portfolio work. Their files live under `case-study/`. A site can call them Projects and set `pluralName: projects` to keep `/projects/<slug>`. This publishing type is independent of the `projects` grouping used for ongoing work.

Key frontmatter:

- `title`
- `slug`
- `status`: `generating`, `draft`, `published`, or `failed`
- `publishedAt`
- `description`
- `year`
- `coverImageId`
- `ogImageId`
- `url`

Structured body sections:

- `context`
- `problem`
- `solution`
- `outcome`

### `social-post`

Social post entities store platform-ready post drafts and publishing results.

Key frontmatter:

- `title`
- `platform`: currently `linkedin`
- `status`: `generating`, `draft`, `queued`, `published`, or `failed`
- `coverImageId`
- `documents`: array of `{ id }` references to `document` entities for native document/PDF posts; the file states them as `documentIds`, a list of document ids
- `publishedAt`
- `platformPostId`
- `sourceEntityId`
- `sourceEntityType`: `post` or `deck`

For LinkedIn, social posts support text-only posts, image posts via `coverImageId`, and native PDF/document posts via `documents`.

### `newsletter`

Newsletter entities store email drafts and delivery metadata. The entity type is defined by the compound `@brains/newsletter` package (`plugins/newsletter`) alongside generation and selectable Buttondown or Resend delivery workflows. Resend delivery uses Contacts assigned to a configured Segment and sends through Broadcasts.

Key frontmatter:

- `subject`
- `status`: `generating`, `draft`, `queued`, `published`, or `failed`
- `entityIds`
- `scheduledFor`
- `sentAt`
- `sourceEntityType`

A brain selects at most one delivery provider. Resend configuration requires an API key, a Segment ID, and a verified sender; Buttondown configuration may enable its native double opt-in behavior. With Resend, public signups confirm through a link the brain mails, so the signup UI also needs the brain's outgoing email. With no provider configured, newsletter drafts and generation remain available while subscriber tools, signup UI, and external publishing stay disabled.

```ts
newsletter({
  provider: {
    type: "resend",
    apiKey: "${RESEND_API_KEY}",
    segmentId: "${RESEND_NEWSLETTER_SEGMENT_ID}",
    from: "Newsletter <newsletter@example.com>",
    replyTo: "hello@example.com", // optional
    topicId: "${RESEND_NEWSLETTER_TOPIC_ID}", // optional
  },
});
```

Use `type: "buttondown"` with `apiKey` and optional `doubleOptIn` for Buttondown. The previous flat `{ apiKey, doubleOptIn }` newsletter configuration is not accepted.

## Brain configuration entities

### `playbook`

Playbook entities are guided workflows the agent runs with the operator, such as onboarding. `playbook_manage` reports a run's status, current state, and valid events.

Key frontmatter:

- `title`
- `status`: `draft`, `active`, or `archived`; defaults to `active`
- `audience`: `admin`, `trusted`, or `public`; defaults to `admin`
- `trigger`
- `lifecycle`
- `once`
- `starterText`
- `description`
- `starterPrompt`
- `completionMode`: `agent-confirmed` or `manual`; defaults to `agent-confirmed`

The body defines the workflow: its `purpose`, `operatingRules`, `initialState`, `states` (each with `id`, `title`, `prompt`, `requiredDetails`, `instructions`, `doneWhen`, `provenBy`, and `transitions`), `finalStates`, and `nextPrompts`. A body that is not a valid playbook is refused.

### `grouping-definitions`

Singleton file: `brain-data/grouping-definitions/grouping-definitions.yaml`

Holds the groupings an admin authored in Studio. Only admins create, update, or delete it.

Key fields:

- `groupings`: at most 20, keyed by grouping key, each with `label`, `multiple`, optional `excludeTypes`, and optional allowed `values`

### `ask-content`

Singleton file: `brain-data/ask-content/ask-content.md`

Holds the copy public Ask surfaces share. It is presentation only, never model instructions or access policy, and stays out of embeddings.

Key fields:

- `title`
- `topics`: suggested topics, at most 20
- `topicsHeading`
- `contactLabel`
- `contactNote`
- `mapCaption`
- `refusal`: what a visitor reads when their question is outside what the site's work speaks to
- `faqHeading`

The body is the introduction. The file states `contactNote` and `refusal` as body sections under it.

A site reads the public copy through the `@brains/ask-content:content` data source: nothing while the brain keeps none or keeps it private.

## Private operational entities

### `contact-request`

`contact-request` records are created only by the explicitly added `@brains/contact` capability, from its contact form or another form that targets them. They are always `restricted`, excluded from embeddings, full-text search, and projection inputs, and shown only through the Admin-only contact Inbox source. Submitted name, email, and message stay in the Markdown body/frontmatter rather than query metadata. Requests are kept until the owner deletes them.

Key frontmatter:

- `name`
- `email`
- `receivedAt`
- `status` (`new` or `handled`)
- `notification` (`pending`, `sent`, or `failed`)

A request written before requests were kept, with an `expiresAt`, is still read; the field is never written again. Startup and recurring maintenance re-enqueue pending notification jobs and delete nothing.

### `quiz-result`

`quiz-result` records are created only by the explicitly added `@brains/quiz` capability, one for each quiz taken. They are always `restricted` and excluded from embeddings, full-text search, and projection inputs. Each says what was asked and answered and which results were shown, so a later edit to its quiz never changes it, and is filed under its quiz (`<quiz>:<key>`). It is an Inbox to-do only when its taker left an email.

Key frontmatter:

- `quiz`, `quizTitle` (as the taker saw it), `language` (when taken in a translation), `receivedAt`
- `results` (`dimension`, `title`, `outcome`, `outcomeTitle`, and `secondary`, `secondaryTitle` when its dimension names a second outcome)
- `answers` (`field`, `label`, `value`)
- `name`, `email` (when given)
- `status` (`new` or `handled`)
- `notification` (`pending`, `sent`, `failed`, or `none`)
- `report` (`pending`, `written`, `sent`, or `failed`), for a quiz that asks for a report
- `scores` (each dimension's `title` and its `outcomes`, each a `title` and `points`)
- `readings` (each reading's `reading` id and `title`, with its `value`, `band`, `bandTitle` and `line`, or a profile's `of` and `axes`)
- `reportText`: the report written from it, for a quiz whose form has a `report` block, as it was sent

The file states `results`, `scores`, `readings` and `answers` in the body, under `## Results`, `## Scores`, `## Readings` and `## Answers`, and the report last, under `## Report`, its own headings two levels deeper. The report is written in a queued job from the result and the form's `report.instructions`; the model is never given the taker's name or email. A taker who left an email is sent it, and `report` says where it stands.

### `traffic-snapshot`

A traffic snapshot is one week of site traffic, Monday to Sunday, captured daily from Cloudflare Web Analytics by `@brains/analytics`. Only the capture writes it. It is always `restricted` and stays out of search, embeddings, and projections. It is stored as a YAML file of its days.

Key fields:

- `days`: each with `date`, `pageviews`, `visits`, `estimated` (counts scaled up from a sample), `paths`, `referrers`, `pathReferrers`, and `countries`

Metadata indexes only the week's `title` and its total `pageviews` and `visits`.

### `discussion`

A discussion is a thread on another site that links to one of the brain's domains, such as a Hacker News story, written by `@brains/discussions` from what a source (`@brains/hacker-news`) observes. Only the discussions service writes it. It is always `restricted`, stays out of search, embeddings, and projections, and is stored as a YAML file of its fields. The comments are never stored: the thread's source reads them when the thread is opened in the Inbox.

Key fields:

- `title`, `url` (the thread), `matchedUrl` (the link to the brain's domain), `author`, `createdAt`
- `source` and `sourceName`: where the thread is, such as `hacker-news` and `Hacker News`, and `externalId`, its id there
- `points`, `commentCount`, and `latestCommentAt`: what the source saw last
- `seenCommentCount`: the comment count when the Anchor last marked it done; unset until they do
- `dismissed`: the Anchor muted it for good

### `opportunity`

An opportunity is one grant, fellowship, programme, call, competition, client, partnership, investment or job, and where it stands. The pipeline is the list of these records. It is always `restricted` and stays out of projections. A create request must carry a body: it then gets the brain's `defaultApplicant` when it names none, `watch` when it names no status, and the existing record when its title is already held. Admins work the open ones on the **Opportunities** board in Studio, under Home.

Key fields:

- `title`, `kind`, `status` (`watch`, `in`, `drafting`, `submitted`, `won`, `lost`, `passed`), and `applicant`: who applies or receives
- `organization`, `url`, and `amount`, as the funder writes it
- `deadline`, `decisionBy`, and `submittedAt`, as `YYYY-MM-DD`; a `submitted` record needs `submittedAt`
- `passedReason`: required when `passed`
- `passedTheme`: a short label grouping pass reasons; the brain assigns one when a record is passed without it
- `suggestedCall`, `suggestedReason`, `suggestedFit`, `suggestionBasis`, `suggestionPreparedAt`: the brain's prepared go or pass for a `watch` record, hidden in Studio and written only by the brain
- `nextStep`: one line
- `applications` and `sources`: entry addresses, such as `note/x` or `@brain/note/x`

While an opportunity is `submitted`, `won` or `lost`, each local `note` or `refined-note` in `applications` is frozen, including when the address points to a heading. It cannot be updated, renamed, folded into another note or deleted. Make a new copy for edits. This policy depends on the live links: it ends when no such opportunity references the entry. It does not affect `sources` or addresses on other brains. Use `includeHistory: true` with `system_search` or `system_list` to find frozen entries.

The Dashboard shows admins two lists: open records due within 30 days, and submitted records by expected decision.

### `mail-item`

A mail item is a restricted routing summary of one inbound email, written by `@brains/email-workflows`. The original stays in the mailbox. Metadata indexes only the routing fields, so no address or sender detail is indexed, searched, or embedded.

Key frontmatter:

- `title`
- `category`: `opportunity`, `recruiting`, `work`, `administrative`, or `personal`; unset only on the system fallback
- `priority`: `high`, `normal`, or `low`
- `status`: `new`, `reviewed`, `handled`, or `archived`
- `needsReply`
- `receivedAt`
- `sourceRef`, `threadKey`, `threadOrdinal`, `personId`: where the email is and which thread it belongs to
- `senderLabel`
- `organization`
- `requestedActions`

The body is the summary.

### `email-reply-draft`

An email reply draft is an operator-editable reply the brain wrote to a mail item, without a copy of the source email. `@brains/email-workflows` declares the type for the reply-drafting flow, but no brain installs it yet. It is always `restricted`.

Key frontmatter:

- `mailItemId`
- `revision`
- `status`: `draft` or `sent`
- `sentAt`
- `providerDeliveryId`

## Site forms

### `form`

A `form` entity (`@brains/form`, in the `site` bundle) defines a public form on the brain's site: its frontmatter is the definition (`target`, `path`, copy, `steps` of fields, optional `scoring`, `report`, `notify`), its body the intro, and its id the form's. The package that owns the target type serves it; a form with a built-in form's id rewords that form. A definition the engine would not run is refused on persist. Forms are never knowledge; a quiz's `report.instructions` are model input when its reports are written. See `shared/forms/README.md`.

## Network entities

### `agent`

Agent entities are saved peer-brain contacts in the local agent directory. They are created from A2A agent cards.

Frontmatter from the peer's card, read-only and refreshed from the card:

- `name`
- `kind`: `person`, `team`, or `organization`
- `organization`
- `brainName`
- `url`

Frontmatter the owner of this brain sets:

- `shownAs`: the name this brain shows the agent under, in place of its own name
- `status`: `discovered`, `approved`, or `archived`

Frontmatter the brain records about where the agent came from, read-only:

- `repoDid`: the peer's ATProto repo DID
- `brainDid`: the peer's ATProto brain DID
- `cardUri`: the peer's ATProto brain card
- `discoveredAt`
- `introducedBy`, `hops`: on an agent sighted through a connected peer's directory

Studio shows the read-only fields as facts, and `system_update` refuses any operation that would change one.

The body has three sections, which Studio edits as fields rather than as markdown text:

- `about`: from the peer's card, read-only
- `skills`: from the peer's card, read-only
- `notes`: the owner's own, editable

A Studio save keeps the stored `about` and `skills` and writes only `notes`. A `system_update` that replaces or edits the document is stored only when `about` and `skills` read as they are stored, so it can change `notes` and nothing else of the body.

`did` is retired; `repoDid` and `brainDid` replace it.

Creating an agent from a URL through `system_create` uses the standard confirmation flow, fetches and verifies the agent card, and saves the agent as `discovered`. `agent_connect` verifies a new domain and saves it as approved; it never approves or restores one already saved. To approve, restore, or archive a saved agent, use `agent_set_standing`. Only approved agents can be called, and production builds publish only approved agents' pages.

### `shared-copy`

A shared copy is a read-only copy of an entity another brain shares with this one, taken with `agent_shared_entities` (`take`) and removed with its `drop`. The brain keeps it current while the owner shares it. A copy is its own type, apart from this brain's own entities: it stays in the database, is never written to `brain-data/`, and never feeds derivation. Attribute what it says to the brain its `address` names. On the drive and in a synced vault it is the read-only file `@brain/type/id.md`, holding the owner's document; a link to the entry opens it there.

Key metadata:

- `title`
- `address`: the entry's address, `@brain/type/id`, the brain being the peer's domain
- `sourceState`: `active` or `withdrawn`
- `sourceContentHash`, `receivedAt`
- `sourceSignedAt`, `sourceKeyId`, `sourceSignature`: the owner's signature, verified when the copy was taken
- `withdrawnAt`
- `sourceHeader`: the owner's document header, as written

The body is the owner's text.

### `seminar`

A seminar is one question put to the brain's approved peers, kept as their exchange. `seminar_hold` holds one; its job writes the seminar and nobody edits it, so each peer's turn is what that peer's brain answered. The owner reads it and an admin publishes it.

Key frontmatter:

- `question`
- `asked`: the date it was asked
- `status`: `draft` or `published`
- `language`: the language the peers were asked to answer in

The body holds the turns in the order they were taken, then the chair's closing. Each turn names its `round` (`opening`, `challenge`, or `rejoinder`), its speaker, whom it addresses, and either its text with the sources it returned or why the peer did not answer.

### `event`

An event is something planned on the brain's calendar, from the `calendar` add-on. `calendar_act` plans and moves events from a day and clock times; `calendar_list` reads them as the times they happen. An event is restricted unless its creator says shared or public, in a file too; a site lists the public ones. See [Calendar](/docs/calendar).

Key frontmatter:

- `title`
- `start`: when it starts, as a date and time with its offset, such as `2027-03-15T10:00:00+01:00`
- `end`: when it ends; for an all-day event, its last day
- `allDay`: `true` for an event that lasts whole days; its `start` and `end` are then at midnight UTC
- `timezone`: the IANA zone its clock times are in, which a repeating event follows when the clocks change
- `location` and `url`
- `recurrence`: an RFC 5545 rule, such as `FREQ=WEEKLY;BYDAY=MO`, and `excludedDates`, the days it skips
- `cancelled`: `true` for an event that is off but stays on the calendar
- `dateLabel`: how the date reads while it is not fixed, such as `Early February 2027`; a site shows it in place of the day

The body holds the event's notes.

### `reference`

`reference` records belong to `@brains/reference`, in the `federation` bundle. Each points to an entity another brain publishes that has a page on its author's site: a post, deck, case study, series, link, note, topic, social post, newsletter, doc, guide or book. It holds what a reader is shown and where the entity lives, never its content. It has no body of its own and is stored as a YAML file.

A reference is created from the entity's address on its author's brain, with `system_create` and `source: { kind: "url", url }`. The capture finds the author's AT Protocol repo, reads the record whose `canonicalUrl` is that address, and writes a draft. Publishing the draft features it. A daily check keeps the fields and byline current and marks the entry `withdrawn` when the author's record is gone.

Key frontmatter:

- `status`: `draft` or `published`
- `title`, `summary`, `series` (the author's own words)
- `author` (the anchor name on the author's brain card), `authorSite`
- `url`, `publishedAt`
- `sourceState`: `active` or `withdrawn`
- `sourceUri` (the record's `at://` URI, kept as provenance)
- `address`: the entry's address, `@brain/type/id`. The brain is the domain a `did:web` DID names, or else the host of `url`

A site shows the selection with the `references:list` template on the `references:entities` data source.
