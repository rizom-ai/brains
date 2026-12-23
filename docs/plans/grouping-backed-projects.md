# Projects built on Groupings

Status: proposed. This describes the target, not the currently deployed collection panel.

## One project, one membership rule

A project is a saved brief with a stable ID, a display name, a goal, working instructions and a lifecycle (planned, active, completed or archived). Its documents and Board cards use the existing content grouping. It is not a second list of members, a publishing destination, a group of people or a new permission boundary.

For example, a note and a card with `projects: [Lighthouse]` already belong together. Creating a brief for Lighthouse should show those records without editing them. Changing its display name to “Lighthouse launch” must not detach either record. A card may also belong to Fair if the grouping permits several values.

- **Grouping** decides which records belong together. Use the configured key and exact value, not the translated label or display title. The Board defaults to `projects` but can use another key, such as `initiatives`.
- **Project** gives that membership a durable home. Bind one brief to one `(grouping key, value)` pair. Keep the binding stable on title edits. A brief can exist before its first member. A value can exist without a brief; never create one just because someone opened a filter.
- **Collection** describes a way to browse members. Series use a declared member group; Topics compute membership. Neither is a project by default. A project can present a collection view without requiring a series or topic.
- **Access groups** control sharing with people. Project membership never grants access to the brief, a member, a conversation or a Board card.

## From Chat and the Board

1. Chat → Projects lists readable briefs, including empty projects. Start a project or choose a grouping value that already holds work. Show the configured grouping explicitly. No Board installation is required.
2. The overview shows the brief, active conversations, open and blocked work, and readable resources. Link to the same filtered Board rather than maintaining project copies of tasks. Board counts include cards only, not notes. An excluded card type means the Board view is unavailable, not that all cards belong.
3. Add or remove a resource through its authorized grouping edit, preserving other memberships. Respect closed value lists, excluded types and single-value rules. Removing a membership never deletes the record. Archiving a project does not rewrite its members.
4. Start or link a conversation by stable project ID. Only an explicit choice links an existing conversation. A conversation about a member does not automatically become project history. Keep private conversations, pins, bookmarks and job tracking scoped to the current account.
5. Show what the assistant will use. Reload the authorized brief for each turn, treat stored text as reference material, and stage selected resource links for review. Never attach the entire grouping, send a message, move a task or accept an approval on navigation.

## Implementation order and release gates

### 1. Separate portfolio content

The portfolio package already owns `project`. Rename its record type to `case-study` before registering a work project. Do not rewrite generic `projects` grouping fields, Board query parameters or other unrelated identifiers. Inventory the publishing bundle, professional site, atlas, citations, templates, vault and AT Protocol separately. The existing `ai.rizom.brain.project` record denotes portfolio content; it must never identify private work projects.

Produce a dry-run manifest of source IDs, target IDs, typed references and published URLs per deployment. Block on collisions or ambiguous references. Yeehaa keeps the public Projects label, `/projects/` listing and `/projects/:slug` pages. Configure that display on `case-study` independently of Studio’s Case Studies label. Preserve slugs and public links; migrate typed citations only. Verify a backup, rehearse migration and rollback on a copy, and compare counts, slugs, visibility, links and rendered pages before cutover. Never start a work-project reader on unmigrated portfolio files.

### 2. Bind a brief to a grouping

Use the existing grouping definition and projection, not a new built-in `memberGroup` declaration: the latter derives its key from the entity type, requires fields declared by members, and can collide with authored definitions. Share the configured grouping key with the Board. Resolve it through a typed contract rather than importing Board code into Studio. If absent, explain setup to an admin; do not silently install a field on every type.

Check project creation against the actual definition and existing bindings, including concurrent attempts. Enforce uniqueness on the server without disclosing hidden briefs. A missing or changed grouping must not fall back to an unfiltered list. Query membership at the caller's admitted types and visibility before counting or paging. Test empty groups, literal values, multiple memberships, closed groups, renamed titles, grouping removal, interrupted indexing and revoked access.

### 3. Move the workspace into Chat

Keep the original entry and conversation IDs intact. Inventory existing `studio-project` handoffs: they encode a thread UUID and a typed entry address, not a work-project ID. Do not reinterpret them by title, expose them to other members, or silently create projects for all collections. Existing conversations must still open with their original authorized context. Verify this before removing the generic collection panel.

Exercise keyboard and mobile flows in both climates, partial lists, a lost creation response, concurrent edits, project archival, membership removal and permission changes. Verify the authenticated flows on the deployed version separately from asset availability and readiness.
