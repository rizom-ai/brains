# Public API `0.2`

This is the patch-stable public API ledger for the `0.2.x` line, covering
external authoring and headless browser contracts. A symbol is stable only when
it appears below. The machine-readable source is
[`export-ledger.json`](../../packages/brain-cli/test/fixtures/public-authoring/export-ledger.json).
For a first package, follow the [quickstart](../package-quickstart.md). To choose an import, use the [package family guide](../external-plugin-authoring.md#choose-the-narrowest-package-family).
Authoring packages beside that ledger and the separate packed headless Chat
consumer are the compatibility fixtures.

## Rules across the contract

These hold in every family below. Each family's section adds what is particular to it.

- **One definition per package.** A package default-exports the definition a family helper returns, and a brain composes it with `use(definition, config)`. `use()` takes a partial config in the schema's input form. The brain checks the complete config at startup, after instance overrides and defaults. Callbacks receive parsed output.
- **The runtime names the package.** A package's owner is the name in its installed `package.json`. Author source uses local names, and the runtime scopes them to the installed package: tools, jobs, templates and data sources. A package's runtime state and interface state are kept under its owner, and it answers only channels its owner names (`<package name>:<name>`). Author source never reads its own manifest.
- **Two stages.** `defineServicePlugin`, `defineInterface` and `defineMessageInterface` take a header and a behavior. The header says what the package is: its `id`, its `config`, what it owns or declares, and `setup`. The behavior says what it does with that. `setup` runs once when the package registers, and what it returns is the `state` every behavior slot reads. A slot written in the wrong argument is refused.
- **Capabilities by slot, data by call.** In a service or an interface, a behavior slot is given the package's capabilities once, and the handlers it returns are given only their call's data. An entity definition and an operator surface have no slot functions: each of their callbacks is handed its capabilities with its call, and an operator surface is declared at module scope and bound with `bind(context, …)`.
- **Authority follows the caller.** What reads and writes on a call's behalf acts as its caller: a tool's caller, a route's signed caller or nobody on a public route, a job's requester, resolved again when the job runs, and the operator or viewer of an operator surface. With no caller, in an answer to another package or in work the package queued for itself, the package acts as itself: it reads and writes its own types at every visibility and past the action policy, and reads other types at its own grant, public unless the brain grants more.
- **Failures in public form.** A failure crosses every boundary as an `SdkError` publishes it: its `code`, and its `publicMessage` or else the code's standard message. The message it was thrown with stays in the brain's logs. Check the code, not the class or the wording.
- **Values by schema.** What a package writes or answers, metadata, a tool's or job's output, a contract's answer, a route's response, is its schema's input, checked before it is used. Written inline, it keeps its literal types without a cast. An array literal under a conditional (`tags: done ? [] : ["later"]`) widens before the schema can type it: choose between whole literals, return each from its own branch, or write `as const` on the array.
- **Declarations without Node.** Public declarations name no Node types and no runtime-only package, and bytes are `Uint8Array`, so a package compiles them with `types: []`.

## `@rizom/brain`

Composition:

- `defineBrain`
- `defineBundle`
- `use`

Types:

- `BrainAnchorConfigKind`
- `BrainDefinition`
- `BrainIdentity`
- `BundleConfigContribution`
- `BundlePermissionContribution`
- `CapabilityBundleDefinition`
- `ConfiguredPluginDefinition`
- `DeploymentConfigInput`
- `PermissionConfig`
- `PluginPackageDefinition`
- `ReasoningEffort`

## `@rizom/brain/chat`

Headless Chat domain and transport:

- `CHAT_API_VERSION`
- `DEFAULT_CHAT_API_PATH`
- `ChatApiError`
- `createChatApiPaths`
- `createChatClient`
- `readChatProtocolEvents`

Client and transport types:

- `ChatApiErrorKind`
- `ChatApiPaths`
- `ChatClient`
- `ChatClientOptions`
- `ChatFetch`

Domain types:

- `ArchiveChatSessionResponse`
- `ChatActionRequest`
- `ChatActionResponse`
- `ChatApprovalResponse`
- `ChatApprovalResponsePart`
- `ChatCard`
- `ChatContextHandoffRequest`
- `ChatContextHandoffResponse`
- `ChatEventAction`
- `ChatFilePart`
- `ChatHistoryAttachment`
- `ChatHistoryAttachmentSource`
- `ChatHistoryMessage`
- `ChatJobStatus`
- `ChatJobStatusValue`
- `ChatMessage`
- `ChatMessageRequest`
- `ChatMessageRole`
- `ChatMessagesResponse`
- `ChatProgressEvent`
- `ChatProtocolEvent`
- `ChatSession`
- `ChatSessionsResponse`
- `ChatTextPart`
- `ChatToolStatusEvent`
- `ChatToolStatusValue`
- `ChatUploadPart`
- `ChatUploadPartData`
- `ChatUploadRef`
- `ChatUploadResponse`
- `DeleteChatSessionResponse`
- `RenameChatSessionRequest`
- `RenameChatSessionResponse`

`ChatSession.contextHandoff` is optional bounded domain metadata. It contains
only the versioned source locator and title seed accepted by
`ChatContextHandoffRequest`; resolved source detail is never returned.

Schemas:

- `archiveChatSessionResponseSchema`
- `chatActionRequestSchema`
- `chatActionResponseSchema`
- `chatApprovalResponsePartSchema`
- `chatApprovalResponseSchema`
- `chatCardSchema`
- `chatContextHandoffRequestSchema`
- `chatContextHandoffResponseSchema`
- `chatEventActionSchema`
- `chatFilePartSchema`
- `chatHistoryAttachmentSchema`
- `chatHistoryAttachmentSourceSchema`
- `chatHistoryMessageSchema`
- `chatJobStatusSchema`
- `chatMessageRequestSchema`
- `chatMessageSchema`
- `chatMessagesResponseSchema`
- `chatProgressEventSchema`
- `chatProtocolEventSchema`
- `chatSessionSchema`
- `chatSessionsResponseSchema`
- `chatTextPartSchema`
- `chatToolStatusEventSchema`
- `chatUploadPartSchema`
- `chatUploadRefSchema`
- `chatUploadResponseSchema`
- `deleteChatSessionResponseSchema`
- `renameChatSessionRequestSchema`
- `renameChatSessionResponseSchema`

This subpath contains only server-owned domain state, protocol schemas, bounded
paths, and fetch-injected transport. Active selection, reducers, routing,
navigation, cache behavior, browser storage, UI-message transforms,
presentation copy, components, hooks, styles, and stores are not public API.

## `@rizom/brain/entities`

Definitions and schema vocabulary:

- `defineChannel`
- `defineDashboardWidget`
- `defineDataSource`
- `defineEntity`
- `defineEntityAnalyticsReport`
- `defineEntityJob`
- `defineEntityPackage`
- `ProjectionJsonObjectSchema`
- `defineProjection`
- `defineProjectionRule`
- `PublishNotSentError`
- `z`

Types:

- `AnyEntityJobDeclaration`
- `AtprotoBlobRef`
- `AtprotoLexicon`
- `AttachmentProvider`
- `Channel`
- `DashboardOperatorViewBlock`
- `DashboardWidgetDefinition`
- `DataSourceDefinition`
- `EncodedEntityMarkdown`
- `EntityAgentContextProvider`
- `EntityAnalyticsReportContext`
- `EntityAnalyticsReportDeclaration`
- `EntityAtprotoProjection`
- `EntityAtprotoPublishConfig`
- `EntityAtprotoRecordInput`
- `EntityAttachmentDeclaration`
- `EntityCheckAlert`
- `EntityCheckCadence`
- `EntityCheckContext`
- `EntityCheckDeclaration`
- `EntityCheckResult`
- `EntityDashboardBindingContext`
- `EntityDashboardWidget`
- `EntityCreateAllocation`
- `EntityCreateAttachment`
- `EntityCreateCheck`
- `EntityCreateContext`
- `EntityCreateDelegation`
- `EntityCreateResolution`
- `EntityCreateRoute`
- `EntityCreateRouting`
- `EntityCreateUploadReader`
- `EntityDataSourceDefinition`
- `EntityDefinition`
- `EntityDefinitionConfig`
- `EntityEvalContext`
- `EntityEvalDeclaration`
- `EntityEvalFixtures`
- `EntityFeedBuild`
- `EntityFeedDeclaration`
- `EntityGenerationContext`
- `EntityGenerationDeclaration`
- `EntityGenerationLink`
- `EntityGenerationRequest`
- `EntityGenerationResult`
- `EntityInboxActionContext`
- `EntityInboxChange`
- `EntityInboxDeclaration`
- `EntityInboxDetailContext`
- `EntityInboxEdits`
- `EntityInboxListContext`
- `EntityJobContext`
- `EntityJobDeclaration`
- `EntityJobHandleContext`
- `EntityMarkdownCodec`
- `EntityMarkdownDocument`
- `EntityOf`
- `EntityPackageConfiguration`
- `EntityPackageDefinition`
- `EntityBytes`
- `EntityReader`
- `EntityRecordReader`
- `EntityPublishAssetDeclaration`
- `EntityPublishDeclaration`
- `EntityScheduledGenerationDeclaration`
- `EntitySeedDefinition`
- `EntitySeedTrigger`
- `EntitySlotBinding`
- `EntityTypeClassification`
- `FeedItem`
- `InboxAction`
- `InboxActor`
- `InboxFacetDefinition`
- `InboxItem`
- `InboxItemDetail`
- `MediaAttachmentContext`
- `ProjectionDefinition`
- `ProjectionJsonObject`
- `ProjectionRule`
- `ProjectionRuleDefinition`
- `ProjectionWriteIntent`
- `PublishAttemptInfo`
- `PublishImageData`
- `PublishLookup`
- `PublishMediaData`
- `PublishProvider`
- `PublishResult`
- `PublishVideoData`
- `SharedStateReader`

`defineEntity` accepts plugin-owned `classification: "content" | "system"` (default `content`). Use `system` for operating instructions, identity, configuration and other brain machinery. System entities never participate in groupings; Studio consumes the classification rather than guessing from type names. Classification is registration metadata, not user-authored frontmatter or a permission/embedding/projection setting.

The runtime owns base entity fields, persistence, markdown validation, search indexing, projection scheduling, and worker execution.

`defineProjection({ id, source, target, project })` derives an entity of one definition from an entity of another. `project` is given the `source` record and writes through `target.upsert({ id, content, metadata, visibility? })`; an entry written without a visibility takes its source's, so a restricted source never yields a public entry.

A record read through an `EntityReader`, or handed to any declared slot, is an `EntityOf` the type's definition: its `metadata` parsed by the type's schema and its `content` the body as stored, decoded by the type's `markdown` codec when it has one. A text type's codec `encode`s its record back to markdown; omitted, its metadata is its frontmatter. The body carries no frontmatter, and an image reference stays the reference (`entity://image/{id}`) that the site's image pipeline renders, rather than the image's data. `get` and `list` hand back the same record, so one written back unchanged is stored byte for byte.

`EntityReader.readBytes(definition, id)` reads the bytes of a record of a type that declares `binaryStorage`, through the record the reader can see: an `EntityBytes` of `bytes` (`Uint8Array`), `mediaType` and `sizeBytes`, or `null` when the record is not visible to the reader or holds no bytes yet. A type without `binaryStorage` is refused with `invalid_input`. Bytes are never read by reference: a record the reader cannot see answers `null`, even when a visible record holds the same bytes.

`EntityDefinitionConfig` is the optional `config` slot on `defineEntity`: the entity-type settings a type may declare, validated when the package is installed and copied so later edits to the declaring object have no effect. Omitted keys keep the runtime defaults.

- `weight`, `embeddable`, `fullTextSearchable`, `includeInBroadSearch`, `projectionSource` and `projectionSourceRole` shape search and projection sourcing. System configuration typically opts out of embeddings and projection sourcing; `includeInBroadSearch: false` keeps derived answers out of searches that name no type, while a search naming the type still finds them.
- `binaryStorage: "data-url" | "asset"` declares a binary representation; absent means text content. An `"asset"` type keeps its bytes as a durable asset: a record's `content` is the opaque reference `asset://sha256/<hex>` to those bytes, an identity rather than a URL, and the bytes are read with `readBytes`. Every read hands back that reference, never the bytes or a data URL in its place. A binary type stores its content unchanged, with no frontmatter, and keeps its metadata beside it: its `markdown` codec needs only `decode`, which is handed the content and returns what the bytes say, partial metadata that an import merges with the metadata handed beside the file; the type's schema checks the record when it is stored. Its metadata is not re-derived from its content at startup, and a binary type declares no `coverImage`, which is recorded in frontmatter.
- `assetMaxBytes` (an `"asset"` type only) is the largest one record's bytes may be when the type keeps larger files than the default: the brain imports its mirrored files up to this size, never less than the importer's own limit (25 MB unless configured).
- `storage: "markdown" | "yaml"` is how a text type's records are stored as files: markdown, the default, or YAML for a type whose record is data with no body.
- `contentRepo: false` keeps the type's records out of the content repository: no file is written for one and no file is read as one. The default is `true`.
- `deletedHistory: "kept" | "purged"` says what happens to a deleted record's file in the content repository's history. The default is `"kept"`; a `"purged"` type's deleted files are taken out of every commit, locally and on the remote.
- `defaultSort` sets the default `system_list` order: at most ten `{ field, direction: "asc" | "desc", nullsFirst?, nullsLast? }` entries with field names of 1–100 characters.
- `dates: [{ field, label, statuses? }]` names the calendar days its entries wait for, one to six, such as `{ field: "deadline", label: "Deadline", statuses: ["open"] }`. The Calendar page shows each on its day under that label, to those who may read the entry, and opens the entry from there. The field holds a `YYYY-MM-DD` day and must be in the metadata schema. With `statuses`, only entries in one of them show the date.
- `nextStep: { field, statuses? }` names the metadata field that says in words what is to be done next about an entry, such as `{ field: "nextStep", statuses: ["open"] }`. The Tasks page lists it under To do, to those who may read the entry, and opens the entry from there. It is not a task of its own: the entry holds it. With `statuses`, only entries in one of them have a step to do.
- `markdownImport: true` opts into upload text extraction through `system_create`; it grants no write permission.
- `retiredFields` and `translatedFields` name frontmatter keys the type no longer owns: retired keys are read past and removed on start, translated keys are still read and moved to their new field.
- `guardedFields` names fields an ordinary write leaves as stored, and a create leaves out, whoever writes. Only an action of the brain that names the field, or the import of the record’s own file, sets one.
- `containedIn` names the type whose records contain this one, as a book contains its sections.
- `memberGroup: { label, multiple }` declares the group this collection type's members join it through, as posts join a series: a list field on the member named after this type, holding the collection's title.
- `freezesReferences: { field, statuses, types }` holds local entries read-only while an owner has a matching status and names them in its array of entry addresses. Only the listed target types are affected. A heading freezes the entire entry. Remote links have no effect. Frozen entries remain readable but are excluded from normal search.
- `supersedesSources` names the source types a generation keeps as history. Their schemas must support `superseded: true` and optional `supersededBy: type/id`. After saving the result, the runtime updates unchanged originals under the requester's update policy. Studio offers this action as Refine.
- `consumesSources` names the source types this type's generation uses up: once the generated record is saved, the sources of these types are deleted under the requester's delete policy, and a source of any other type is refused. Absent, a generation keeps every source.
- `requiresGroupingMembership: true` refuses a create or update of a record that carries no value in any grouping that applies to the type. A brain with no grouping for the type asks nothing more.
- `fixedVisibility: "public" | "shared" | "restricted"` stores every record of the type at that one visibility: a create or update at any other is refused, and Studio offers no visibility choice for the type. Absent, each record has its own.
- `defaultVisibility: "public" | "shared" | "restricted"` is where a new record starts when nobody names a visibility: in Studio's form, through `system_create`, from the drive and from an imported file. Someone who may not write `restricted` starts it `shared`. Whoever makes or edits the record can choose another. The files of such a type state `visibility: public` for a public record. Absent, a record starts public.
- `actionPolicy` is the type's minimum action policy. It tightens a brain's wildcard defaults; a brain's explicit rule for the type still overrides it.
- `publish.publishStatuses` lists the statuses that require the `publish` action when entered or changed. A write that enters one, or writes a record already in one, also requires the `update` action when it changes anything besides the status: permission to publish is not permission to edit, so a type nobody may update is published as it stands. It does not change which records count as published for published-only reads. `publish.requiredFields` lists the fields an entry must fill before it is queued or published; a draft may leave them empty.

`classification` stays top-level and is refused inside `config`.

Metadata a definition writes — a seed, a `stub`, a decoded document, a create resolution or allocation, a generation result — is the schema's input, also accepted read-only. Written inline in `defineEntity`, it keeps its literal types without an annotation, including from a callback that takes no parameters, so an enum value needs no cast; one the schema does not accept is still refused. One case TypeScript does not yet narrow: an array literal under a conditional, such as `labels: fresh ? ["new"] : []`, widens to `string[]` before the schema can type it. Choose between whole literals instead (`fresh ? { labels: ["new"] } : { labels: [] }`), return each from its own branch, or write `as const` on the array.

The other basic slots on `defineEntity`:

- `metadataFrom(stored)` migrates stored metadata into the current schema before every parse, so records written in an older shape still read and validate. It must return current metadata unchanged.
- `readText: { appliesTo?, read }` makes an `"asset"` type findable by the text read from its file instead of by its content, the file's reference. `read(bytes)` returns the file's text and how much of the file it covers (`{ status: "read", text, unit, read, total }`), or `{ status: "no-text", unit, total }` for a file with no text layer, and throws for bytes it cannot read. `appliesTo(metadata)`, given migrated, validated metadata, picks the records that are read; omitted, every record is. The runtime reads each file once, in the background, keyed by the record's content hash, so records sharing a file share the reading; search, Chat and embeddings then use the text. A type that stores no file is refused.
- `singleton: true` limits the type to one record whose id is the entity type, and marks it as a single file for Studio. `hasBody: false` declares that the type has no free-form body below its frontmatter.
- `displayTitle({ content, metadata })` labels a record wherever the runtime shows it. It receives migrated, validated metadata, never writes the record, and a record whose metadata does not validate gets no label, so callers fall back to its title or id.
- `validatePersist({ content, visibility })` is a persistence invariant checked before every create and update of the type, including entity-only installs. It receives a frozen view; throwing rejects the write.
- `actions` is the type's own rule in the brain's action policy, for example `{ create: "never" }` for a record only the brain writes. It overrides the brain's wildcard defaults action by action, and the brain's own rules for the type override it in turn.
- `coverImage: true` declares that the type carries a cover image in `coverImageId`; `system_update` refuses a cover on a type that does not declare one.

`EntitySeedDefinition` is the optional `seed` slot: a default record the brain holds before anyone authors one. `EntitySeedTrigger` names when it is planted; `startup-content-settled` fires once startup content is in place, after a successful initial sync or at boot when none was pending, and never after a failed sync. Seeding is create-if-absent: `content()` is built only when no record with the seed's id exists at any visibility, so a seed never overwrites authored content.

Presentation on `defineEntity` and `defineEntityPackage`:

- `defineEntityPackage({ id, entities, dataSources })` declares the data its templates read. Data sources belong to the package: their ids are scoped to it, so two in one package cannot share an id, and every definition they read already exists when the package is assembled. A source cannot be declared inside the entity it reads, which would read the definition before it exists.
- A package's own settings are its `config`, an object schema; `use()`, a bundle's config and a brain's config give its values, and a value the schema refuses stops the brain from starting, with an error that names the package. Without `config` a package takes none. What reads the settings is bound by `configure({ config })` (`EntityPackageConfiguration`), run once each time the package is instantiated with the parsed config: `dataSources` that join the static ones, under the same checks, and `entities`, each an `EntitySlotBinding` naming one of the package's entities with the slots that read the config: its `create` routing, `evals`, `publish` provider, `projectionRules`, `jobs` or `generation`, such as a provider or a job that needs an API token. A binding for an entity outside the package, the same entity twice, a slot the entity already declares, or a slot `configure` does not bind is refused.
- `defineDataSource` has two forms, told apart by `fetch` or `entity`; declaring both or neither is refused.
  - **Fetching** (`DataSourceDefinition`): `fetch(query, entities, context)` reads through an `EntityReader` — `get(definition, id)`, `list(definition, { limit?, offset?, sort? })`, `count(definition)` and `readBytes(definition, id)`, each typed by the definition it names — and returns plain data.
  - **Entity** (`EntityDataSourceDefinition`): `entity` names a definition in the same package, and the runtime derives its full schema from it, as `EntityOf` does; authors never declare the runtime-owned base fields. `defaultSort` (`{ field, direction, nullsFirst?, nullsLast? }`), `defaultLimit` (default 100), `lookupField` (`"slug"` by default, or `"id"`), `enableNavigation` and `navigationLimit` (default 1000) configure the reads. `transform(entity)` receives the definition-typed entity; `list(items, pagination, query)` returns a JSON object, with `pagination` set when the query names a `page`; `filter(query)` may narrow the list to an exact match on the type's own metadata, applied before paging; `detail({ item, navigation, siblings, entities })` answers a query naming an `id`, and a source without one refuses such a query.
  - Reads see public records, and only published ones in a production build; a fetching source reads `context.publishedOnly` to know which. The runtime validates what either form returns against the caller's schema.
  - A fetching source reads beyond its own package through its `context`. `context.sharedState(state)` reads a runtime-state record another package declared shared with `defineSharedState` (see `@rizom/brain/services`) and exported: a `SharedStateReader`, whose `get(key)` answers the record parsed by the declaration's schema, or `null`. A package's private runtime state is never readable this way. `context.dataSources.fetch(source, query, schema)` fetches another package's data source by `<package name>:<local id>`, whatever scope the brain registers it under, and validates the answer with `schema`. It reads at the calling build's reads, public records and only published ones in a production build, so it shows nothing a site route naming that source could not. It answers `null` when no installed package serves the source, and a read that would come back to a source the build is already reading through the chain is refused.
- `templates` registers templates keyed by local name under the type's scope. A template whose `dataSourceId` names one of its package's data sources follows it to the scoped id; any other id is kept as written.
- `feed` (`EntityFeedDeclaration`) syndicates the type: `path` (relative to the build output, no parent steps), an optional channel `title` and `description` for a site config that gives none, and `toItem(entity, { environment })`, which returns a `FeedItem` (`title`, `slug`, `description`, `content`, `author`, ISO `publishedAt`, optional `category`) or `null` to leave a record out of that build. Every site build writes the feed into its staged output: a preview carries every record, a production build only those the type counts as published, which `toItem` may narrow. The channel links the site URL as configured; the feed's self link is that URL, a slash and the path. A malformed item fails the build, which keeps the previous generation.

Creating and deriving on `defineEntity`:

- `create` (`EntityCreateRouting`) decides how `system_create` treats the type, keyed by how the caller expressed the request: `fromUpload` (an upload reference), `fromAttachment` (another entity's attachment), `fromContent` (content, including a conversation message) and `fromPrompt` (a description). Unrouted shapes go on to ordinary creation.
- A route (`EntityCreateRoute`) is `{ reject }` or `{ check?, resolve }`. `check(context)` answers before the user confirms, with an `EntityCreateCheck`: `ready` (optionally with the title and fields it derived), a `question` to ask first, or an `error`; a rejecting route answers `error` with its message. `resolve(context)` returns an `EntityCreateResolution` — `create`, `existing`, `update` or `refuse` — and the runtime performs it and reports what it did.
- The runtime validates created and updated metadata against the type's schema, writes with the caller's visibility and attribution, refuses to create an id that already exists at any visibility, and requires an `existing` or `update` id to exist at the caller's visibility. An `EntityCreateAttachment` builds the result's link from the id actually written.
- `EntityCreateContext` is frozen: a copy of the request, definition-typed reads at the caller's visibility, and an `EntityCreateUploadReader` over the runtime's shared upload store, the one a request's upload reference points into. `fromUpload.mediaTypes` also claims those uploads from the upload endpoint, through the same route. `fromUpload.maxBytes` is the largest file the type takes there; without it the endpoint's own default applies.
- `attachments` declares source-derived artifacts as `EntityAttachmentDeclaration`s: an attachment `type` and a `provider(context)` factory returning an `AttachmentProvider`. The runtime builds each provider once the type is registered, with a frozen `MediaAttachmentContext` — `domain`, `themeCSS`, `identity.getProfile()`, `entityService.getEntity`/`listEntities` and `views.get`, all read-only — registers it, and releases it on shutdown. The reads see public records only: a request names a record, or a type with a `limit`, `sortFields`, `source` (as stored) and `metadataPrefix` (records whose metadata field starts with a prefix, such as a book's sections), and nothing that widens visibility. A provider whose output depends on more than its source record names it all in `key(request)`, one string that changes when any of it does; whoever keeps the attachment makes it again when the key changes. A document attachment says whether it is a PDF or an EPUB in `mimeType`.

Jobs and generation on `defineEntity`:

- `jobs` declares durable jobs keyed by local name; the runtime registers each under the type's scope. `defineEntityJob({ input, handle })` declares a job that does its own work (`EntityJobDeclaration`); `defineEntityJob({ input, generate })` declares one that generates an entity of the type (`EntityGenerationDeclaration`). The job is queued with its input as written, and the runtime parses it with `input` once, when the job runs, before the callback.
- `EntityJobContext` is frozen: the parsed `input`, definition-typed `entities` reads, `messaging.publish(channel, payload)`, `progress.report` and the cancellation `signal`. The reads are the job's requester's, recorded when the job is queued and checked again when it runs; a job the package queues for itself, such as a scheduled generation, reads as the package. A job whose requester's account is gone by the time it runs is refused. A job that does its own work is handed an `EntityJobHandleContext`: the same context, whose `entities` also writes, the `OwnedEntityWriter` a service slot is given (`create`, and `update` and `delete` of a record as it was read), with the same conflicts. It writes only the records of the type whose `jobs` slot declares the job: a job is declared on its own, before the type it belongs to is known, so the writer is typed for any definition and the runtime refuses every other type, even one its package declares. It writes as the job reads: as its requester, held to the type's action policy at their level and to the visibility they may write, or as the package, past the policy, when the package queued the job. `EntityGenerationContext` adds the allocated `entityId` (when the job was given one) and `ai.generate(request, schema)`. A generation's context reads only: the runtime persists what it returns. An `EntityGenerationRequest` names a template the type declares by its local name; `voice: true` writes in the brain's voice, the style guide governing voice and form.
- A generation writes as it reads: held to the type's create policy at the requester's level. It returns an `EntityGenerationResult`: its text, as `body` (text it or a model wrote, never read for a header, so one that opens with a `---` block keeps it as text, framed by the runtime with the metadata as its fields) or as `document` (a whole document it built itself, its header read as the type's file is) and never both, metadata (the type's schema input), an optional `visibility` (unset, an entry written from a source is no more visible than its source, and one with no source is public; never more visible than the requester may write), an optional `id` when nothing was allocated (default: the slugified title), `resultExtras` for the job result, and an optional `linkInto` — an `EntityGenerationLink` setting a target's `field` or extending a target's `list` (dropping `replaces`). A list the target's metadata declares as plain text takes the id itself, so a flat header holds it; any other list takes `{ id }` entries. The runtime checks the link target before saving, refusing a missing target, a cover on a type that declares none, and, on a declared type, a field or list its metadata cannot hold: a declared type's metadata is its frontmatter, so a link it does not declare would be stored where no read reaches it. It then fills the allocated entity (keeping fields edited while it generated), or creates one, and writes the link. An allocated entity whose text or status someone changed meanwhile keeps what they wrote, and the job fails. If its status is still `generating`, it is then labeled `failed` with the reason in its `error` field; under any other status it is left as they made it. A refusal or an error before the save marks the allocated entity failed; an error after it fails the job and leaves the saved entity alone, and the retry finishes the link and the other steps without generating again. A used-up source that could not be removed fails the job too, and each retry tries to remove it again.
- `generation` registers a generation as the type's `{type}:generation` job, which `system_generate` queues after writing the `stub` placeholder. Without a `stub`, `system_generate` refuses the type.
- A create route may also return an `EntityCreateAllocation`: `create` (a placeholder, deduplicated) or `existing` plus a `delegate` (`EntityCreateDelegation`: a job this type declares and its input), so the runtime writes or finds the entity, queues the job with its id and reports `generating`; or a bare `delegate` that queues any declared job. A delegation naming `generation` queues the type's own `generation` as its `{type}:generation` job, for the caller who asked: allocated, it fills the placeholder; bare, it writes a new record. A type therefore declares no job named `generation`. An allocation must delegate to a job that generates; the job and its input are checked before anything is written, and a placeholder is removed again if the job cannot be queued.

The agent, the schedule and evals on `defineEntity`:

- `instructions` is plain text telling the agent how and when to reach for the type.
- `agentContext` (`EntityAgentContextProvider`) grounds the agent's next turn: given the `request` and definition-typed `entities` reads scoped to the asker's permission, it returns context items (`id`, `source`, optional `title`, `content`). An item that fails validation is dropped rather than costing the turn.
- `scheduledGeneration` (`EntityScheduledGenerationDeclaration`) answers the content pipeline's schedule for the type, and requires `generation`. `from` names the source type, an optional metadata `status` and a `limit` (1–100). `mode: "each"` writes from the first source no entity of this type already names in its `sourceEntityType`/`sourceEntityId` metadata; `"batch"` writes from all of them (`sourceEntityIds`). The runtime queues the type's `{type}:generation` job, reports back to the pipeline when nothing qualifies, and reports each generation's success or failure.
- `evals` (`EntityEvalDeclaration`) registers eval handlers keyed by id. Each receives the eval input and a frozen `EntityEvalContext`: `ai.generate` (as a generation has it), `entities` reads as the package, and `EntityEvalFixtures` — `seed` an entity of any type, `settleEmbeddings` (60-second bound), and `reset`, which removes this type's records up to a visibility (public by default) plus everything seeded. Reset deletes, so evals use isolated evaluation data.

Deriving with projection rules on `defineEntity`:

- `projectionRules` declares rules that derive entities of the type from many sources, or from sources no single `defineProjection` names. `defineProjectionRule` (`ProjectionRuleDefinition`) takes an `id` and `version` (durable and brain-wide: a new version re-derives), entity `sources`, the `targetType`, an optional `sourceChangeBatchDelayMs`, an `inputSchema` over JSON (`ProjectionJsonObject`; `ProjectionJsonObjectSchema` validates a JSON field), `selectInput(trigger, context, signal)` and `derive(input, context, signal)`, which returns `ProjectionWriteIntent`s that upsert or delete entities of the target type.
- The runtime fingerprints the selected input and derives again only when it changes, so everything a derivation depends on, a voice included, belongs in its input.
- A rule declared on a type writes that type only; one that names another is refused when the package is instantiated. `selectInput` is given bound entity reads, `resolvePrompt`, `appInfo` and `identityInput`; `derive` is given `ai.generate` and `ai.generateObject` and a logger — never the services behind them.
- The function form, `projectionRules: ({ template }) => [...]`, hands a rule the registered name of each template the type declares; naming one it does not declare is refused.

Operator slots on `defineEntity`:

- `dashboardWidgets(context)` returns the type's Dashboard widgets (`EntityDashboardWidget`), each a `defineDashboardWidget` (`DashboardWidgetDefinition`, the same contract services use) bound with `bind(context, load)` to the `EntityDashboardBindingContext`. An entity type has no config, state or account settings, so `load` reads with the caller (`entities` at the caller's visibility, `caller`, `permissions`, `signal`). The brain registers the widgets once every plugin is in, renders them from the widget's `view` and `digest` (`DashboardOperatorViewBlock`s), and unregisters them with the package.
- `inbox` (`EntityInboxDeclaration`) puts what the type needs from the operator in the Inbox: a brain-wide kebab-case `sourceId`, a `displayName`, optional `facets` (`InboxFacetDefinition`), and `list`, optional `resolveDetail` and `act`. `list` returns `InboxItem`s — an id, a title, when it arrived, an urgency, optional summary, entity reference and facets, and up to ten `InboxAction`s — reading as the package (`EntityInboxListContext`): `records`, an `EntityRecordReader` of the declaring type, and `entities` for any other. `resolveDetail` returns plain `InboxItemDetail` and `act` handles an action id; the brain refuses both to an `InboxActor` below admin before the type runs, and both read at the actor's visibility. `act` writes through `EntityInboxEdits` — `update`, `publish` and `delete` of a record of the declaring type, each with an `EntityInboxChange` of content or metadata — which the brain refuses when the actor may not take that action on the type, or when the record changed after it was read. The brain validates every item, and removes the source with the package.
- `checks` (`EntityCheckDeclaration`) are runs the brain schedules for the type: a local `id` (scoped to the declaring plugin; one id per type), a `cadence` of `daily` or `weekly` (`EntityCheckCadence`), and `run(context)`, which returns an `EntityCheckResult` of `EntityCheckAlert`s — each a stable `dedupeKey` for one condition, a `title` and a `body`, no secrets. The brain delivers each alert once per condition and shows it in the Inbox; `deliverAlerts: false` or `includeInInbox: false` turns either off. `EntityCheckContext` gives definition-typed `entities` reads as the package, the brain's `siteUrl` for links, and the run's `signal`.
- `analyticsReports` adds reports to `system_analytics`, each declared with `defineEntityAnalyticsReport` (`EntityAnalyticsReportDeclaration`): a kebab-case `type` the agent names (durable and brain-wide), a `description`, a `params` object schema that types `report`, and an optional `minVisibility` floor. The tool validates params before `report(params, context)` runs; `EntityAnalyticsReportContext` gives definition-typed `entities` reads at the caller's `visibility`, published records only for a public caller. The runtime removes the reports when the package goes.

Publishing on `defineEntity`:

- `publish` (`EntityPublishDeclaration`) hands the brain's publish pipeline the `PublishProvider` that publishes the type, once every plugin is registered. When a record goes out, the pipeline calls `provider.publish(content, metadata, imageData, documentData, videoData)` with the record's body, its metadata, its cover image (`PublishImageData`), attached documents (`PublishMediaData`, bytes as `Uint8Array`) and, when the record names one, a video (`PublishVideoData`: an MP4 whose `open()` streams its bytes, never held whole; it is passed alone, without the image and documents), and records the outcome on the record: its `status` becomes `published`, the time goes in `timestampField` (`publishedAt` by default) and the `PublishResult` id in `resultIdField` when one is named. Both fields are metadata fields of the type.
- A publish ends in one of three ways, and the provider says which. It returns a `PublishResult` when the record went out. It throws `PublishNotSentError` when the record certainly did not: for anything that goes wrong before the call that cannot be taken back, and when that call is refused. The record's `status` becomes `failed` and **Retry** sends it. The person who published it reads the error's `publicMessage`, as in `new PublishNotSentError(reason, { publicMessage: reason })`. Give one for a refusal they can correct, such as a text that is too long, and never for a service's own answer, which can name hosts and credentials. Without one they read "It could not be published.", and the message goes to the log. Every other error, such as a timeout, means nobody knows. The record becomes `unconfirmed` ("It may already have gone out"), and only a person who confirms that warning sends it again. Declare `unconfirmed` in the type's `status` values. A type without it gets `failed` with the same warning, and **Retry** is refused.
- The sixth argument of `publish`, `attempt` (`PublishAttemptInfo`), names the publish: its `key` is the same each time an unconfirmed publish is sent again, so a service that takes an idempotency key can have it. A provider that can look up what it sent adds `findPublished(attempt, metadata)`. The pipeline asks it before it sends an unconfirmed record again. It returns a `PublishLookup`: `sent` with the result, after which nothing is sent; `not-sent`; or `unknown`. When it throws, nothing is sent either.
- `publishAssets` (`EntityPublishAssetDeclaration`) names images the pipeline renders before a record goes out, such as a social card: each renders from one of the type's `attachments` through the brain's image job and records the image's id in `field` — `ogImageId`, or `coverImageId` on a type that declares `coverImage`. `requiredWhen` limits it to records with a given `status` or `visibility`; a record whose field is already set keeps it. An asset that names an attachment the type does not declare, or a cover on a type without one, is refused when the entity is defined.

Publishing to AT Protocol on `defineEntity`:

- `atproto` (`EntityAtprotoProjection`) publishes the type's public records as AT Protocol records. Its `lexicon` (`AtprotoLexicon`) names the collection and must define a record key; `validate` asks the PDS to validate records too. The runtime registers the projection for the type and releases it on shutdown.
- `isPublishable(entity)` says whether a public record is ready, such as a post that is no longer a draft; without it every public record is. It sees validated records only: a record that does not validate fails to build and is reported, rather than withdrawn from the PDS.
- `buildRecord(input)` returns the record, which the runtime validates against the lexicon before writing. `EntityAtprotoRecordInput` is frozen: the validated `entity`, the brain's and anchor's DIDs (`EntityAtprotoPublishConfig`), the record's `pageUrl` when the site gives it one, `topics`, `dryRun` for a preview, definition-typed `entities` reads of public entries only, since the record is published to a public PDS, and `uploadBlob({ data, mimeType })`, which stores bytes on the PDS and returns an `AtprotoBlobRef` — in a preview, a placeholder of the same type and size.

## `@rizom/brain/services`

Definitions and schema vocabulary:

- `analytics`
- `capacityDetail`
- `connections`
- `transition`
- `defineAgentCapability`
- `contentGenerationResultSchema`
- `defineAccountSettings`
- `defineBusContract`
- `defineChannel`
- `defineStudioWorkspace`
- `entityLifecycleSchema`
- `lifecycleStepsFrom`
- `defineDashboardWidget`
- `defineEntityCatalog`
- `defineJob`
- `defineRead`
- `defineAction`
- `workspaceActionOf`
- `workspaceAskOf`
- `defineRoute`
- `defineServicePlugin`
- `defineSharedState`
- `defineTool`
- `defineWorkspaceAction`
- `protocol`
- `SdkError`
- `sdkErrorCodeSchema`
- `sdkErrorSchema`
- `z`

Types:

- `AgentCapability`
- `BusContract`
- `BusResult`
- `Channel`
- `EntityLifecycle`
- `EntityLifecycleInput`
- `EntityReader`
- `OwnedEntityWriter`
- `SdkErrorCode`
- `SdkErrorData`
- `AccountSettingsDefinition`
- `AccountSettingsFieldDefinition`
- `AccountSettingsSecret`
- `AccountSettingsValue`
- `StudioWorkspaceAsk`
- `StudioWorkspaceDefinition`
- `StudioWorkspaceView`
- `StudioWorkspaceViewBlock`
- `DashboardDigest`
- `DashboardOperatorView`
- `DashboardOperatorViewBlock`
- `DashboardWidgetDefinition`
- `OperatorCaller`
- `OperatorConversation`
- `OperatorCapabilityDefinition`
- `OperatorCardBlock`
- `OperatorColumnsBlock`
- `OperatorEntityCatalogDefinition`
- `OperatorQueryReader`
- `OperatorReading`
- `OperatorRegionBlock`
- `OperatorView`
- `OperatorViewBlock`
- `OperatorViewStatus`
- `ReadDefinition`
- `ActionDefinition`
- `ServiceContentGeneration`
- `ServiceContentGenerationContext`
- `ServiceContentGenerationItem`
- `ServiceContentGenerationResult`
- `ServiceContentGenerationSkipReason`
- `ServiceContentGenerationTarget`
- `ServiceContentGenerationTargetInput`
- `ServiceEntityIdPath`
- `ServiceJobDefinition`
- `ServiceJobReference`
- `ServiceJobStatus`
- `ServicePackageDefinition`
- `ServiceTemplateGenerationDefinition`
- `ServiceToolDefinition`
- `InterfaceRouteDefinition`
- `ProtocolSecurityDefinition`
- `ReturnToRouteDefinition`
- `SharedState`
- `WorkspaceActionConfirmation`
- `WorkspaceActionDefinition`
- `WorkspaceActionFormControl`
- `WorkspaceActionFormDefinition`
- `WorkspaceActionFormFieldDefinition`
- `WorkspaceActionFormFieldMap`
- `WorkspaceActionFormOption`
- `WorkspaceActionResultDefinition`
- `WorkspaceActionResultFieldDefinition`
- `WorkspaceActionResultFieldMap`
- `WorkspacePreparedConfirmation`

### Definition, state and slots

`defineServicePlugin(header, behavior)` takes two arguments. The header says what the package is: its `id`, its `config` schema, the `entities` it owns, its `accountSettings` when it declares any, and `setup`. The behavior says what it does with that: `instructions`, `resources`, `prompts`, `templates`, `jobs`, `tools`, `subscriptions`, `routes`, `operations`, `dashboardWidgets` and `studioWorkspaces`. A package with no behavior passes the header alone, and a slot the behavior does not have is refused. `setup` runs once when the package registers, and what it returns is the `state` every behavior slot reads; because the header is checked first, the behavior slots may be written in any order. A behavior slot written into the header is refused.

Capabilities belong to the slot, and a call's data to its handler. A slot is given what the package can do (`entities`, `messaging`, `jobs`, `templates`, `content`, `answer`, as the slot has them), once, and the handlers it returns close over them; a handler is given only its own call's data: a tool's `input` and `signal`, a job's `input`, `progress` and `signal`, an answer's `request` and `sender`, a route's `request`, `body` and `caller`. A capability that depends on who is calling, such as `entities`, resolves the current call when it is used. A handler written outside its slot is handed the capabilities it uses.

`setup` is given the parsed `config`, `lifecycle.onCleanup`, and `runtimeState({ namespace, schema })`: a store for bookkeeping that is not an entity, such as a cursor, a count or a claim. The namespace is local to the package; the runtime qualifies it by the owning package, so two packages naming the same namespace never share a record. Writes take the schema's input and are stored as written, after the value has been checked to survive a JSON round trip; every read parses what is stored, so a transform runs at the read and never twice. The store offers `get`, `has`, `set`, `setIfNotExists`, `compareAndSet` (replacing a value only while it still reads as the expected one), `delete`, `list` (in key order, by literal prefix, at most 1000 records) and `clear`.

A record the package shares with other packages is declared once with `defineSharedState(name, schema)` (`SharedState`), named `<package name>:<name>` as an answered channel is, and exported for the packages that read it. The owner opens it with the same `runtimeState(state)` call and gets the same store; registration refuses a package whose owner the name does not start with, so only the owner writes it. Other packages read it only from a data source, through `context.sharedState(state).get(key)`. A namespace opened with `runtimeState({ namespace, schema })` stays the package's own.

### Owned entities

`entities` in the header lists the entity types the package owns, each a `defineEntity` definition. Each is installed with the package, exactly as an entity package installs it; a type listed twice, or named like the service, is refused. The `jobs`, `tools`, `subscriptions` and `routes` slots are given one `entities`: an `EntityReader` (definition-typed `get`, `list` and `count`) and an `OwnedEntityWriter` for the header's types. It acts as the current caller: inside a tool, the tool's caller; inside a running job, the requester that started it, resolved again when it runs; inside a route, its signed caller, or nobody in particular (public access) on a public route. Reads see what that caller may see. With no caller, in an answer, in a job the package queued for itself or in other slot work, the package acts as itself, as a class plugin does: it reads and writes its own types at every visibility and past the action policy, which governs callers, and reads other types at its own grant, public unless the brain grants it more. A handler written outside the slot is handed the slot's `entities`, typed `EntityReader & OwnedEntityWriter<typeof definition>`. The writes:

- `create(definition, { id?, content, contentForm?, metadata, visibility? })` creates a record and returns its `id`, which the runtime picks when none is given. An id that already exists at any visibility is refused, so a create never writes over a record the caller cannot see.
- `update(definition, record, { content?, contentForm?, metadata? })` changes a record as it was read, and `delete(definition, record)` deletes one. Both refuse a record the caller cannot see, or one that changed after it was read.
- `content` is the record's body and is never read for frontmatter. `contentForm: "document"` says it is a whole markdown file, whose frontmatter is stored as written; a create route's `create` answer takes the same field.
- Metadata is the type's schema input, validated before anything is written; written inline it keeps its literal types without an annotation, so an enum value needs no cast.
- A definition the header does not own is refused, by the types and at runtime, even one that shares an owned type's name.
- Every write is attributed to the caller and held to the type's action policy at the caller's permission level; a write by the package acting as itself is attributed to the package and is not. A `never` rule closes a type to system tools, not to the package that owns it.

Refusals are `SdkError`s: `permission_denied` for an unowned type or a policy the caller does not meet, `invalid_input` for metadata the schema refuses, `not_found` for a record the caller cannot see, and `conflict` for a taken id or a changed record.

### Failures, tools and jobs

For new domain operations, start with reads and actions. Use `defineTool()` when the tool itself needs a specific contract, such as a pre-existing write that cannot take a batch. You can export the result of `defineTool()` directly, for example to call `brain.tool(greet, input)` in another module. TypeScript can name the inferred `ServiceToolDefinition` in your package's declarations without an annotation. The same applies to `defineRoute()` and `protocol()` on both the service and interface entries.

`SdkError` is a coded failure. Its `code` (`SdkErrorCode`, validated by `sdkErrorCodeSchema`) survives every supported boundary; its message is diagnostic and stays local, and only an explicit, bounded `publicMessage` is ever published. `toJSON()` returns `SdkErrorData` (`{ code, message }`, validated by `sdkErrorSchema`) with the public message alone. Check the code, not the class or the wording: a copy of the SDK bundled into another package, or an error that crossed a process, is not the same class.

A tool declared with `defineTool` returns its output schema's input; written inline, a returned literal keeps its literal type, from an `execute` with parameters or without, so an enum value needs no cast. The same TypeScript limitation applies as to entity metadata: an array literal under a conditional (`tags: done ? [] : ["later"]`) widens, so choose between whole literals, return each from its own branch, or write `as const` on the array. Its `confirmation` is the same text every time, or a function of the parsed input when what is being approved depends on it. A tool's failure reaches its caller in its public form, as an `SdkError` publishes it: `{ success: false, code, error }`, where `error` is the error's `publicMessage` or else its code's standard message, never the message a failure was thrown with. Input the schema refuses is `invalid_input`, its message naming each offending path and why (the issues describe the caller's own call against the published schema), cut between whole issues to fit the 1024-character bound; any other error from `execute` is `handler_failed` unless it is an `SdkError`, an answer outside the output schema is `invalid_response`, and a call whose caller has already gone is `cancelled`.

A durable job reports a failure by its code. `jobs.status(job, id)` gives a failed or retrying job's failure in its public form, as an `SdkError` publishes it: its `code` (`SdkErrorCode`) and, as `error`, its public message, which is the `publicMessage` the error was given or else the code's standard message. The message a failure was thrown with stays with the brain's diagnostics and never reaches a status reader. A handler that throws an `SdkError` keeps its code; any other error is `handler_failed`; an answer outside the job's output schema is `invalid_response`; a job whose requester's account is gone by the time it runs is `permission_denied`; a job no installed package handles is `no_handler`; and an attempt that outlives its lease is `deadline_exceeded`. A job's result is kept as its handler answered it and parsed by the output schema when it is read, so a transform runs once.

### Reads

A read is what the brain's agent asks a package about its work. `defineRead({ name, description, permission, input, output })` (`ReadDefinition`) is declared at module scope, its `input` a Zod object, and bound with `bind(context, load)` in the `operations` slot. By default the agent is offered it as the tool `<package id>_<name>`, a list read conventionally named `list`, with the read's `description` and its input schema, and only at or above its `permission`; a caller below it who calls the tool anyway is refused `permission_denied` and `load` does not run. Two reads, or a read and a tool, with the same name are refused when the package registers.

`load` acts as its caller, as an operator callback does, and reads only: it is handed `config`, `state`, `caller`, the caller's redacted `settings` and a sealed read of them, `accountSettings`, `entities` at the caller's visibility, `jobs`, `permissions`, `signal` and the parsed `input`. The runtime parses the call's input once, including its transforms, whether the agent called it directly or over MCP, and the answer once against `output`. Its `signal` ends with the caller's request or with the package's shutdown, and either way the read answers `cancelled` with no data, even when `load` ignored the signal. Its failures reach the caller in their public form, as a tool's do: input the schema refuses is `invalid_input`, an answer outside `output` is `invalid_response`, and any other error is `handler_failed` unless it is an `SdkError`.

### Agent capabilities

In `operations`, return a bound read or action for a dedicated route. To share an agent tool, wrap the binding once. The operation keeps its permission, validation and cancellation checks. Direct MCP and Studio keep their original contracts. Use unique member names within each tool: up to 50 lowercase letters or digits, starting with a letter, with single hyphens between words.

- `analytics.report("reading-count", read.bind(context, load))` → `system_analytics` (select by `type`): an aggregate read returning an object. Direct MCP keeps the individual read, not the report.
- `connections.status("calendar", status.bind(context, load))` → `system_connections` (select by `connection`): a no-input read returning an object with `status: string`.
- `connections.disconnect("calendar", forget.bind(context, run))` → `system_disconnect` (select by `connection`): a no-input action with confirmation returning an object with `disconnected: boolean`. Name distinct credentials separately.
- `transition(move.bind(context, run))` → `system_transition` (select by `action`): a lifecycle action with `entityType` and `entityId` inputs. Use `transition("start-review", move.bind(context, run))` to alias the step.
- `capacityDetail("storage", usage.bind(context, load))` → `system_capacity` under `details.storage`: an Admin-only no-input read returning an object.

`defineAgentCapability({ name, description, kind, input, output })` defines an `AgentCapability` for one family of reads or actions. Contributors import the same definition, reuse `family.input` and `family.output` and return `family.bind(member, boundOperation)` in `operations`. The agent sees `capability_<name>` with visible members only. A read takes `{ member, params }` (omit `params` for empty input); an action takes `{ action, items }` with the member as `action`.

`TestBrain.agentCapabilities(level)` lists visible contributions with tool, member, pluginId, operation, kind and permission. Use `agentTools(level)` for tool names and `agentTool(level, name, input)` to exercise the agent route.

### Actions

An action is what the brain's agent does to a package's work, one item at a time. `defineAction({ name, description, permission, confirmation, destructive, lifecycle, input, output })` (`ActionDefinition`) is declared at module scope, its `input` a Zod object holding one item's input, and bound with `bind(context, execute, prepare)` in the `operations` slot beside the package's reads; a `prepared` confirmation requires `prepare`. A package's actions together are the agent's one tool `<package id>_act`, whose input names an `action` and one to 50 `items`. Each caller is offered only the actions at or below their permission, and the tool not at all when there are none; a caller who names an action above their permission anyway is refused `permission_denied` and nothing runs.

A call runs in two steps. First every item is parsed and, where the action has `prepare`, prepared from current state: an item that fails either refuses the whole batch, naming the item, and nothing runs. The caller is then asked once for the batch, each item described by its prepared `summary`; one item of an action that neither confirms nor is `destructive` runs at once, unasked, as its Studio button does. The confirmed call is bound to the caller, the action, the items in order and each prepared `revision`; it is honored once, within five minutes, and forgotten when the package shuts down. A replay by another caller, with items changed, added, dropped or reordered, or after its permission is gone runs nothing. Each item is then prepared again and runs only if its revision is unchanged, otherwise it is skipped as changed; an item that fails does not stop the rest, and the answer counts the items done, skipped and failed with each one's result.

`execute` acts as its caller, as a workspace action's does, with the parsed `input` and `confirmed`, which says a confirmation the runtime checked covers the run. A Studio page offers the same action with `workspaceActionOf(action, { label, catalog, palette })`, which keeps its name, input, output, permission and confirmation; a `conditional` prepared confirmation lets the page run it without one, with `confirmed` false. An action only Studio runs, such as one that launches the browser or returns a credential, stays a `defineWorkspaceAction`.

`ask: workspaceAskOf(read, (query) => input)` lets people ask the brain about the whole page. `read` is one of the plugin's own reads; the function turns the page's filters into its input. The brain runs that read as the person asking, so it returns no more than they may see, and Studio offers the question only to someone who may open the page and run the read.

An action that is a step of an entity lifecycle names it, `lifecycle`, in the shape a workspace declares; the lifecycle must have a step the action takes. Its input names the entry as `{ entityType, entityId }`, and an item whose entry's state does not allow the step refuses the batch before anything runs, or is skipped once the batch is confirmed. Studio refuses the step by the same check.

### Templates

A template is one declaration, whatever it can do. Each entry in `templates` names its `schema` and an optional `description`, and then formats a value as text with `format({ value })`, renders it with `renderers.web`, a React component given the parsed value as props and mounted by the site builder like a site section, or both. A template that does neither is refused, as is one that generates content (`generation`) without formatting it. A template renders only a schema that produces JSON, since what it renders is stored and serialized to the browser: the types refuse a renderer for any other, and the runtime refuses props that are not JSON. `templates.format(name, value)` refuses a template that only renders.

### Contracts and stewardship

Packages talk over the message bus by contract. `defineBusContract({ channel, request, response, delivery })` declares one, the same contract the brain's own packages use: a `request` has one owner, which answers it, and a `command` is heard by every package that answers it and answered by none (its `response` is `z.void()`). Gathering every owner's answer stays inside the brain, and a contract declared with any other delivery is refused. A package exports its contracts for the packages that ask.

The `subscriptions` slot returns the contracts the package answers, each bound with `answer(contract, handler)`, contract first. The handler is given the parsed `request` and the `sender`, the package that asked, which the runtime supplies and nothing in a request can name otherwise. Inside an answer the slot's `entities` acts as the package's own grant whoever asked, since the bus carries a package and not a person, so an answering package authorizes a request by its `sender` and by what its contract permits. An invalid request never reaches it; its answer is the response schema's input, which keeps the literals it is written with (with the same limitation for an array literal under a conditional as a tool's output) and reaches the asker only when the schema accepts it. A package answers only channels its owner names, `<package name>:<name>` such as `@acme/reminders:due`, where the package name is the same owner its runtime state is kept under; any other channel is refused when the package registers. Declaring a contract and asking one are open, since an asker imports the owner's contract. A channel answered twice is refused, as is a request contract another package already answers. The answers are registered with the package, released when it shuts down, and answered in the brain's main process, not by its job workers.

Asking goes through `messaging`, which the `tools`, `jobs` and `subscriptions` slots are given. `messaging.publish(channel, payload)` sends an event every subscriber hears, on a `Channel` declared once with `defineChannel(name, schema)`: the payload is typed by the channel and parsed by its schema before it is sent, and one the channel refuses throws and is not sent. `messaging.request(contract, request)` returns a `BusResult`: `{ status: "answered", data }` with the answer parsed by the contract; `{ status: "unavailable" }` when no package answers it; or `{ status: "failed", error }`, where `error` is the failure's public form (`SdkErrorData`). An answer that throws an `SdkError` keeps its code and public message, any other error is `handler_failed`, and an answer outside the contract is `invalid_response`; the message a failure was thrown with stays in the answering package's log. `messaging.command(contract, request)` resolves once every package that hears it has. A request or command the contract refuses throws.

A package stewards the entity types its header owns: it alone writes them. Another package that needs one changed asks the steward through a contract the steward exports and answers, and the steward decides by the request's `sender`, the asking plugin (`<package name>:<service id>` for a service), and by what its contract allows; a refusal reaches the asker with its code. An answer acts as the package itself, so the steward writes its own type with no grant from the brain, as a class plugin writes its own types, and reads it at every visibility. A package cannot write a type it does not own, even with the steward's own definition, and cannot own a type another package already owns: the first is refused by the types and at runtime, the second when the package registers. Reading a stewarded type needs no steward.

### Routes and account settings

The `routes` slot returns the HTTP routes the package serves, each declared with `defineRoute` and `protocol`, the same an interface declares its routes with, and is given `entities`, `jobs` and `messaging`. Inside a route the package acts as the route's caller: a job it starts is admitted as that caller, as a tool's is. Operator console routes are not part of this contract.

A package that declares `accountSettings` writes its own settings through that definition with `accountSettings`, which the `tools` and `routes` slots are given, the slots with a caller, and which a workspace action's `execute` is handed with its call. The package never names an account; the runtime vouches for it. `save(values)` writes the current caller's own account: a tool caller signed in as a user, the browser session a route request came with, or the operator of a workspace action; a caller with no account is refused. `claim()` returns a single-use state, valid for ten minutes, naming the current caller's account and, when the caller came through a browser session, that session's account. `redeem(state, produce)` consumes a claim and writes what `produce` returns for the account it names: a claim made in a browser session is redeemed only from a session of the same account (the runtime resolves the redeeming request's session itself), and one made without a session, from a tool over MCP say, carries no session binding. A refused claim is refused before `produce` runs, so an OAuth callback exchanges no code for a bad state; if `produce` fails, nothing is written and the claim stays used. Values are checked by the definition's schema, and a refused value is `invalid_input` naming only its field: a value, secret or not, reaches neither the caller nor the log. `read()` returns the current caller's own settings, or `null` for a caller without an account or one who has none; it never reads another account's. It is given wherever the package has a caller: the `tools` and `routes` slots and every operator callback (`load`, `authorize`, `listEntityTypes`, `prepare`, `execute` and a widget's loader), while the writes stay with `execute`, tools and routes, and an operator callback's `settings` stays the redacted value for view data. Every field the definition marks `secret` comes back sealed, an `AccountSettingsSecret`: `reveal()` returns the value for the server-side call that needs it, and `toJSON()`, `toString()`, string interpolation and inspection give the marker `[secret]`, so a secret placed by accident in view data, a route answer, a tool result or a log line leaves as the marker. A sealed secret is not a string, so it is not saved back as one. The runtime's own uses of settings, the Account form, an account daemon's `account.settings` and the redacted operator `settings`, read the stored values and never need a sealed one revealed.

A declared route, a service's or an interface's, holds the body and the answer to their schemas. Its handler answers with the response schema's input; written inline, an answer keeps its literal types, with the same limitation for an array literal under a conditional as a tool's output, and an answer the schema does not accept is refused by the types. The route answers a failure in its public form, `{ error, code }`, with the HTTP status its code names: a protocol route nobody signed is `unauthenticated` (401); a body that is not JSON, or that its schema refuses, is `invalid_input` (400), the message naming each offending path within the 1024-character bound; a handler's `SdkError` keeps its code and public message; any other error is `handler_failed` (500); and an answer outside the response schema is `invalid_response` (500). The message a failure was thrown with stays in the declaring package's log.

### Operator surfaces

`StudioWorkspaceDefinition.lifecycle` takes an `EntityLifecycleInput`: the initial state, states and steps a workspace declares. `entityLifecycleSchema.parse(input)` produces an `EntityLifecycle`, defaulting the metadata field to `status`. `lifecycleStepsFrom(lifecycle, state)` lists the steps available from that state in declaration order, or an empty list for an unknown state. This is for rendering choices; the host checks the action when it runs.

A Dashboard widget, a Studio workspace and a workspace action are declared at module scope and bound with `bind(context, …)` in a service's `dashboardWidgets` or `studioWorkspaces` slot, or in an entity type's `dashboardWidgets`. Each callback (`load`, `authorize`, `listEntityTypes`, `prepare`, `execute`) is handed its capabilities with its call: `config`, `state`, `caller`, the caller's redacted `settings`, `entities`, `jobs`, `permissions` and `signal`, and an action's `input`.

An operator callback acts as its caller, the operator in Studio or the viewer on the Dashboard. Its `entities` is an `EntityReader` at the caller's visibility, and inside a service each callback runs as the caller, so any capability the package holds, a slot's `entities` captured elsewhere included, reads and writes as the caller too and never as the package. A workspace action's `execute` is also handed writes to the header's own types, the service's `OwnedEntityWriter`: attributed to the operator, held to the type's action policy at their level, and refused for a type the header does not own. `load`, `authorize`, `listEntityTypes`, `prepare` and a widget's loader read only. A viewer nobody signed in reads as public.

A workspace action can send the operator's browser to a URL it computes, such as a provider's consent page: `defineWorkspaceAction({ name, label, input, launch: { origins } })` declares one to ten absolute `https` origins and no `output`, and its `execute` answers `{ url }`. The runtime sends the browser there only when the URL is absolute `https`, on a declared origin, carries no user name or password and is at most 2048 characters; anything else, a `javascript:` or `data:` URL included, is `invalid_response` and the browser does not move. Studio sends the page itself there, as a consent flow expects, and a launch control declares no `result`. Studio acts through the operator's browser session, so an `accountSettings.claim()` made in a workspace action names their account and that session, and only a session of the same account can `redeem` it, as the provider's callback, a `protocol` route, does.

A workspace action's input reaches the view as written, the input schema's input, and the browser sends it back unchanged; the runtime parses it once, and `prepare` and `execute` are each handed that parsed value, including when a prepared confirmation is confirmed and `prepare` runs again to compare its revision. A request that goes while a callback runs is answered with the cancellation, whatever the callback returns. An operator callback's `jobs.status` reports a failed job as a service's does: its `code` and, as `error`, its public message, never the message it was thrown with.

An operator surface's failure reaches Studio in its public form, `{ error, code }`, with the HTTP status its code names, as a declared route's does. A callback's `SdkError` keeps its code and public message, and any other error is `handler_failed`. Input the schema refuses, an action's or a workspace's query, is `invalid_input`, its message naming each offending path within the 1024-character bound; an action the workspace does not declare is `not_found`; a workspace or action requested below its permission is `permission_denied`; a prepared confirmation that is no longer current is `conflict`; and a callback's answer outside what its surface declares, its data, view, output, prepared confirmation, badge, refresh interval or authorization, is `invalid_response`. A view or digest that only holds more than a page has room for is shown shortened instead: a text ends in `…`, a list of words in `+3 more`, and a list of rows is cut with a notice beside it saying how many are shown; ids, links and choices are kept whole. The package's log names each shortened place once. Page a list that can grow, so that every row can be reached. The message a failure was thrown with, and the surface's diagnostic, stay in the declaring package's log. A Dashboard widget that fails is left off the Dashboard, its diagnostic in the same log.

A service's `GET` route can end a browser navigation in one of the package's own Studio workspaces, as a provider's consent callback does: `defineRoute({ method: "GET", path, security, returnTo: workspace, handle })` names the workspace, which must declare a `query`, and the handler answers with that query's input instead of a response; written inline, the answer keeps its literal types. The runtime checks the answer against the workspace's query as the URL will carry it, flat strings, numbers and booleans, and answers `303` to the workspace's Studio URL with that query and `Cache-Control: no-store`. An answer the query refuses is `invalid_response`, not a redirect, and while no Studio hosts the workspace the route answers `no_handler`. A workspace the package does not bind, another package's included, is refused when the package registers, as is such a route in an interface, which declares no workspaces. A failure before the handler answers, such as an unsigned protocol call, is answered in its public form as any route's.

The account-settings runtime provides encrypted auth-DB persistence, redacted Account forms, principal isolation, and runtime-owned account-daemon reconciliation. Dashboard widgets and Studio workspaces register through host-owned semantic renderers; callbacks receive the canonical caller, secret-redacted current-principal settings, a sealed read of the caller's own settings, visibility-scoped entities, typed jobs, and cancellation. Studio adds schema-validated query state, bounded host-rendered plain text, typed dynamic catalogs and launch intents, caller/input/revision/expiry/single-use prepared confirmations, schema-driven action forms, bounded ephemeral result presentation, bounded `card` and primary/aside `columns` composition, collection-owned query controls, source-declared compact table rows, and one explicit top-level primary action. Studio keeps unannotated tables in a bounded scrolling fallback and positions the single declared action in the desktop head or phone action bar without hoisting in-flow controls. Form fields must cover every non-pre-bound object input field, select controls have explicit options, secret inputs use password controls, and result declarations cover only scalar object outputs. Forms may opt into collapsed disclosure presentation, and a field label may declaratively follow every option of another select field. Sensitive results are held only in renderer-local state and are cleared on workspace refresh or navigation. Missing optional hosts leave declarations inert, and execution-only workers never bind or register operator callbacks.

### Content generation

Generation-only templates declare `schema`, `generation: { prompt }`, and `format`;
they do not require a React layout. Construct each target with `content.target()` using
a local generation-template key, an entity definition, `idPath` segments, and that entity's
schema input metadata. Each target is independently inferred, so `content.generate({ targets })`
can accept heterogeneous entities without widening their metadata types. Format-only or
unknown template keys are rejected.

A target is the frozen, validated JSON that `content.target()` returns. Its entity
definition is not on it, and its metadata has already been transformed by that definition
once; `generate` re-validates targets on submission, so a target may be reused across
calls. Normal entity persistence validation still applies. The active caller is bound when
submitting, not when constructing a target.

Use `contentGenerationResultSchema` as a generating tool's output schema. Results contain
admission decisions, not prose or completion evidence. Counts and references are checked;
`plannedTargets` includes both planned and queued items. Dry runs return planned/skipped
items, zero queued targets, and no batch or job references. All-skipped submissions also
have no batch reference. Submission items report local template declaration keys.

Generation is asynchronous, and its result is an admission record. Each item's destination
carries the stored `entityId` alongside its `idPath`, so observe completion by reading that
entity through a typed entity reader; never rebuild an identifier from path segments. The
returned `batchId` is the shared root job ID of the admitted children, for use with the
runtime's existing job diagnostics.

Targets are independent and may partially succeed. Re-submitting the same request is safe:
targets whose output already exists are skipped, and a job that planned against an older
revision conflicts rather than overwriting. A generation job runs at most once, so a failed job wrote
nothing and re-submitting generates only what is missing. Caller identity, permission levels, queue internals, and
authorization callbacks are not author inputs.

## `@rizom/brain/interfaces`

Definitions and schema vocabulary:

- `defineAccountSettings`
- `defineDaemon`
- `defineInterface`
- `defineMessageInterface`
- `defineMessageInterfacePackage`
- `defineRoute`
- `protocol`
- `z`

Account settings types:

- `AccountSettingsDefinition`
- `AccountSettingsFieldDefinition`
- `AccountSettingsValue`

Inferred types for exported `defineDaemon()`, `defineRoute()` and `protocol()` declarations:

- `AccountInterfaceDaemonDefinition`
- `InterfaceDaemonDefinition`
- `InterfaceRouteDefinition`
- `ProtocolSecurityDefinition`
- `ReturnToRouteDefinition`

Failures:

- `SdkError`

A route handler throws `SdkError` to answer with a code, as a service's does.

Permission contract:

- `UserPermissionLevel`
- `UserPermissionLevelSchema`

`defineInterface(header, behavior)` and `defineMessageInterface(header, behavior)` take two arguments, as `defineServicePlugin` does. The header says what the interface is: its `id`, its `config` schema, its `accountSettings` when it declares any, a message interface's `channel`, and `setup`. The behavior says what it does with that: a generic interface's `routes` and `daemons`, a message interface's `daemons`, `listen`, `send`, `edit` and `deliver`. An interface with no behavior passes the header alone; a slot the behavior does not have is refused, as is a behavior slot written into the header. `setup` runs once when the interface registers, and what it returns is the `state` every behavior slot reads, in whatever order the slots are written. A message interface's `setup` also runs in the queue worker, so `deliver` can send from background jobs there: it builds clients, and leaves connecting and listening to `listen` and `daemons`.

`setup` is given what a service's is: the parsed `config`, `lifecycle.onCleanup`, whose cleanups run last first when the interface shuts down, in the worker as in the web process, and `runtimeState({ namespace, schema })`. The namespace is local to the package and qualified by the owning package, the owner a service's state is kept under, so two packages declaring the same interface id never share a record; the store is a service's, with the same reads and writes. `runtimeState(state)` opens a shared record the interface's package owns, as a service's does.

The slot rule is the service's. A slot is given the interface's capabilities once, `config`, `state` and, for a generic interface's `routes` and `daemons`, `jobs`, and the handlers it returns are given only their call's data: a route's `request`, `body` and `caller`, a daemon's `signal` and `health`, and an account daemon's `account` besides. A message interface's `listen`, `send`, `edit` and `deliver` are called once per call rather than returning handlers, so each is given `config` and `state` beside its call's data: `listen` its `signal`, `health` and `messages`, `send` the `channel` and the `message`, `edit` the `messageId` too, and `deliver` the parsed `recipient` and the `message`. `jobs.enqueue(definition, input)` queues another package's declared job: inside a route the job is admitted as the route's caller, and from a daemon as the interface itself, which reads public entries unless the brain grants it more. A generic interface's routes are a service's declared routes, held to their schemas and answering failures in the same public form.

A daemon's `run` calls `health.ready()` once it is usable, and its promise settles only when its `signal` aborts. The brain waits up to 30 seconds for the first readiness; a daemon that fails or does not report ready in that time fails to start. Once a daemon has been ready, a run that rejects, or returns before its signal aborts, is logged with the daemon id and the error's message, its signal is aborted, and it runs again after a wait of one second that doubles with each consecutive failure up to five minutes, less up to a fifth in jitter. A restarted run has the same 30 seconds to report ready, and its readiness resets the wait. The daemon's health stays `error` from the failure until a restarted run reports ready, and stopping the brain cancels a pending restart. An account daemon's task is supervised the same way, per account: once it has been ready, a failed task is logged with its account id and restarted with the same backoff until the brain stops, the account's settings are removed, or a settings change replaces the task with a new one. A task that fails before it was ever ready is logged and stays failed until its settings change. Only the failure's message is logged, never the error's other fields, the account's settings or anything the daemon received.

A message interface hands the runtime an inbound message with `messages.receiveAuthenticated({ sender, channel, text, attachments })`. `attachments` is a lazy list, called only for a sender who may upload, a trusted sender or an admin, as chat has it; nothing of anyone else's is read. Each attachment is named and has a `mediaType`, and is one of two forms: an `https` `url` the runtime fetches, for a platform whose media is public, or `read()`, answering with the bytes as a `Uint8Array`, for one whose media needs the interface's own credentials; never both. The runtime checks each one by the message upload policy chat uses: plain text and Markdown up to 100,000 bytes of UTF-8, and PNG, JPEG, GIF and WebP images and PDFs up to 5,000,000 bytes whose contents match their type, and a link whose declared length is over the limit is refused before it is read, one that runs past it is cut off, and a link to a loopback or private address, or that redirects to one, is never fetched. An accepted attachment is kept in the runtime's shared upload store, attributed to its sender and channel, and handed to the turn with an `upload` reference, so a later turn restores it and a create request can use it. One that is refused, or cannot be read, is skipped, and the sender is told which in one message; a message with no words left and no file taken starts no turn. The answer, and that message, go to the thread the message came from: `send` is given its `channel` with the `threadId` it arrived with.

`defineMessageInterfacePackage({ id, config, interfaces })` declares one package that runs several message interfaces, chosen from one config: `interfaces({ config })` returns the `defineMessageInterface` definitions the parsed config enables, so an interface without credentials is not declared. Each is its own plugin under the package, with its own channel type, and every one is declared over the package's own `config` schema, which is parsed once; one declared over another schema, one that is not a message interface, an id declared twice and a package nested in another are refused. The package is the owner of every interface in it, so they keep their runtime state under one owner, and one that keeps something apart from the others names its own namespace or key.

The runtime owns HTTP hosting, caller permission and Anchor resolution, daemon supervision, worker exclusion, channel/provider registration, recipient validation, conversations, normalized progress, and shutdown. Account-settings declarations require auth-service plus the deployment-owned `BRAIN_ENCRYPTION_KEY`; secret values are encrypted at rest and never echoed by Account APIs.

## `@rizom/brain/testing`

Testing a package on the runtime:

- `startTestBrain`

Types:

- `TestActionResult`
- `TestBrain`
- `TestBrainOptions`
- `TestOperation`
- `TestToolResult`

`startTestBrain({ plugins })` starts a brain in the test's own process, on the runtime's own services, and runs the packages it is given, each configured with `use()` as `defineBrain` takes them. They belong to the package under test: the nearest `package.json` at or above the working directory names them, as an installed package's manifest does, so the package owns its channels, state and jobs under that name, and its `@rizom/brain` peer range must admit the brain the test runs. The brain keeps its storage in a temporary directory of its own and writes nothing beside the package. It computes no embeddings and reaches no AI provider: a generation is refused. `stop()` shuts the brain down and deletes what it stored.

A `TestBrain` drives the packages through the brain's own surfaces:

- `operations(level)` lists visible reads and actions as `TestOperation` records. Each identifies the plugin, operation, kind, description, permission, agent tool and optional shared member. `confirmation` is `none` for reads, `batch-only` for ordinary actions, or `static`, `prepared` or `destructive` when a single item also needs approval. `destructive` is independent of the confirmation style. No handlers, credentials or confirmation tokens are returned.
- `read(definition, input, options?)` calls a bound `defineRead` and returns `{ success: true, data }` with the parsed output or `{ success: false, code, error }`. Both `read` and `action` take the original definition object and infer input from its schema. Options are `level` (default `admin`), `signal` and `pluginId` to select a service when multiple services bind the same object. Unknown or ambiguous definitions throw.
- `action(definition, itemOrItems, options?)` calls a bound `defineAction`. Its `TestActionResult` is a failure, a completion with `data.done`, `data.skipped`, `data.failed` and `data.results` (each `done` item has typed `output`), or a proposal with `needsConfirmation: true`, `summary` and `preview`. Call `approve()` on the proposal to recheck and run the original batch as the same caller, or `reject()` to consume it without executing. Rejection returns true only on first consumption of a live approval. Replaying a consumed approval returns `conflict`; a changed prepared revision skips that item.
- `tool(definition, input)` calls the exact `defineTool()` object returned from the service's `tools` slot. Input and successful `data` are inferred from the schemas. An unregistered definition is refused, even if its name matches. If multiple services register the same object, use a scoped name instead.
- `tool(name, input)` calls a tool by the name the brain gives it, as `brain tool` does: as the brain's operator, an admin. It answers a `TestToolResult`: `{ success: true, data }`, a failure in its public form `{ success: false, code, error }`, or `{ needsConfirmation: true, summary }` for a tool that waits for approval. A name no tool has is refused.
- `agentTools(level)` lists agent tool names at `public`, `trusted` or `admin`. `agentCapabilities(level)` lists contributions from bound operations at that level, not native system tools. `agentTool(level, name, input)` calls the permission-specific agent variant and returns a `TestToolResult`. A tool absent from that agent view is refused, even if it exists for direct callers.
- `request(contract, request)` asks a request contract's owner, as the brain itself asks, and answers its `BusResult`.
- `fetch(request)` serves a `Request` as the brain's web server serves the routes its packages declare. A path no package serves answers 404.
- `entities` is an `EntityReader` over everything the brain stores, at every visibility. Records are written through tools, a package's own or the brain's.
- `jobs.wait(definition, id)` waits for a job the packages queued, which the brain's worker runs, and answers its `ServiceJobStatus` once the job is neither running nor due: completed, failed, or waiting to be retried after an attempt failed, with that attempt's `code`. It answers `null` when no package queued a job of that definition with that id.

A test brain asks every contract as the brain itself, with the sender `shell`, so a steward's decision by another package's sender is not exercised. It has no AI provider, so generation and agent turns are refused rather than run. Raw `tool` and `agentTool` calls return only the approval summary. Use `action` to test decisions on declared actions.

## `@rizom/site`

`defineSite()` validates route templates in the site's section group namespaces and lists available names on a mismatch. Other namespaces are resolved at build preflight, when the brain knows which plugins are installed. A type-only import does not require JSX settings.

Definitions and schema vocabulary:

- `defineSection`
- `defineSite`
- `languagePath`
- `SOCIAL_LINK_PLATFORM_LABELS`
- `sectionGroup`
- `z`

Site, layout, route, and section types:

- `ComponentType`
- `EntityDisplayEntry`
- `NavigationItem`
- `NavigationMetadata`
- `NavigationMetadataInput`
- `NavigationSlot`
- `RouteDefinition`
- `RouteDefinitionInput`
- `RouteSectionDefinition`
- `RouteTranslation`
- `RuntimeScript`
- `SectionDefinition`
- `SectionDefinitionInput`
- `SectionGroup`
- `SectionMeta`
- `SiteAlternate`
- `SiteContent`
- `SiteDefinition`
- `SiteDefinitionOverrides`
- `SiteLayoutCopy`
- `SiteLayoutInfo`
- `SiteLayoutProps`
- `SiteLayoutSlots`
- `SiteMetadata`
- `SiteMetadataCTA`
- `SiteMetadataSection`
- `SiteMetadataTranslation`
- `SiteSectionDefinition`
- `SiteSectionGroup`
- `SiteSlotEntry`
- `SocialLinkPlatform`
- `UserPermissionLevel`

Use `SiteDefinitionOverrides` for the partial structure a local `src/site.tsx` layers over its base site. `languagePath(language, defaultLanguage, path)` leaves the default language's path unchanged and prefixes other paths with the lowercased language tag (`/` becomes `/zh-tw` for `zh-TW`). `SOCIAL_LINK_PLATFORM_LABELS[platform]` supplies a default label when a social link has none.

JSON content types:

- `IsJsonValue`
- `JsonObject`
- `JsonObjectOutputGuard`
- `JsonPrimitive`
- `JsonValue`

The Ask box, for a page that lets visitors ask the brain:

- `AskBox`
- `AskBoxProps`
- `AskQuestions`
- `AskQuestionsProps`
- `ASK_BOX_ATTRIBUTE`
- `ASK_BOX_SCRIPT_PATH`
- `ASK_FILL_ATTRIBUTE`
- `ASK_NAME_ATTRIBUTE`
- `ASK_PLACEHOLDER_ATTRIBUTE`
- `ASK_READY_ATTRIBUTE`
- `ASK_SEND_ATTRIBUTE`
- `ASK_STATUS_ATTRIBUTE`
- `ASK_STYLED_ATTRIBUTE`

`AskBox` renders the box disabled; the brain's script at `ASK_BOX_SCRIPT_PATH`, served only while the owner has guest asking switched on, enables it and mounts the conversation. `AskQuestions` renders questions a visitor may start from: a click puts one in the box and opens it, and the visitor still sends it. Until the box is live (`ASK_READY_ATTRIBUTE` on its host) they do nothing, so a page may hide them.

A site's sections take their copy from `content`, or from its `dataSources`: fetching sources declared with `defineDataSource` from `@rizom/brain/entities`, listed on `SiteDefinition`. A section names one by its local id in its `SectionMeta`'s `dataSource`, and what the source answers is the section's content, validated by the section's schema; saved copy and `content` are the fallback when the source fails. `defineSite` refuses two sources with one id, a section naming a source the site does not declare, and anything but a fetching source. The brain registers a site's sources under the site package's name, `<site package>:<local id>`, the name other packages' sources read them by, and they read as any package's sources do: through `EntityReader`, `context.sharedState` and `context.dataSources.fetch`. A site package carries no runtime `plugin`: one that does is refused when the brain resolves it.

## `@rizom/brain-ui`

The components a site section or a plugin view renders entities with. They take the selected theme's tokens, and `react` and `react-dom` are peers. The package versions and releases with `@rizom/brain`.

Components:

- `Card`
- `CardMetadata`
- `CardTitle`
- `MarkdownContent`
- `TagsList`

Formatting:

- `formatDate`

Props and options:

- `CardMetadataProps`
- `CardProps`
- `CardTitleProps`
- `DateFormatStyle`
- `FormatDateOptions`
- `MarkdownContentProps`
- `TagsListProps`

`MarkdownContent` renders markdown as sanitized prose. Inside a site build it resolves `entity://image/<id>` references to the build's optimized images through the brain's image renderer, from whichever copy of the library the package installs, on a brain at the same release as the library or later. `formatDate` formats in the `en-US` locale and the UTC time zone, so a build renders the same dates wherever it runs.

## Outside the authoring contract

All exports on the eight authoring entries above are patch-stable in `0.2.x`. The site runtime's validators and instance content field definitions are not SDK exports. See the [alpha migration guide](./AUTHORING_0.2_MIGRATION.md#sites) for replacements.

Internal `@brains/*` packages, runtime classes, contexts, registries, queue types, package metadata, root `z`, `PLUGIN_API_VERSION`, tuple factories, positional tools, and the removed entry points (`@rizom/brain/site`, `@rizom/brain/plugins`, `@rizom/brain/templates` and `@rizom/site-sections`) are not public authoring contracts. The runtime has no plugin class bases: every package, first-party included, is a declarative definition.

## Compatibility rule

A `0.2.x` release compiles and runs every public-authoring fixture without source changes: the entity, service, profile steward and importer, reminders, generic interface, message interface, account-settings interface, operator surface, site and brain-definition packages, with the reminders package's own test on `@rizom/brain/testing` and the site's sections on `@rizom/brain-ui`. A stable export has a fixture that uses it. Adding one updates the ledger and a fixture; breaking a stable name or behavior waits for a later minor release.
