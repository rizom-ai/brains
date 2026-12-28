# Plan: Places and Rights for Groups

## Status

In progress. Phases 1 to 6 are built, except for proposing publication in phase 4. A member writes a note for a group they are in, another member edits it, and its members find it in Studio, on the drive and when they ask the brain. Nobody else finds it. A group's rights per type apply wherever its members write, a member shares a group's record with everyone invited in, and making a record public takes the right to publish its type. The record's file names its group, so an outside edit, a rename and a rebuild keep it there. Beside a public site, a group's record reaches neither a visitor nor the built site.

## Where this ends up

One brain serves an organization whose circles see different things.

- **A record sits in one place.** The place decides who reads it: the public, everyone invited in, or one group's own room.
- **A group works in its room.** Its members write there, read each other's records and edit them. Nobody outside the group finds them.
- **Each group has rights per kind of record.** What a group may read, write, move outward and publish is set per entity type, in the brain's configuration.
- **Moving outward is a deliberate step.** A record leaves a room for a wider place only when someone with that right moves it.
- **Rooms live beside a public site.** What sits in a room never reaches a visitor, a peer brain or the site.

## The shape

**A place is a level or a group. Rights are per group, per entity type.**

- **The levels stay.** `public`, `shared` and `restricted` are the places every brain has. `shared` is the floor everyone invited in reads.
- **A group's room is a `restricted` record kept for that group.** The record names the group in its `groups` field, and a group read grant bound to its sharing key (`shell/auth-service/src/entity-read-grant-store.ts`) follows from that name. Membership is read at each access, so leaving a group ends access at once.
- **Members hold authority over their room.** An active member keeps a record for their own group and edits what is kept for it. An Admin does so for any group.
- **Roles stay as the built-in groups.** `permissions.entityActions` (`shell/app/src/resolver/permissions.ts`) is keyed by role. `permissions.groupActions` beside it names people groups, and only adds to what a role may do.
- **Admins read everything.** A room hides a record from other members and from the public, not from the brain's Admins.

## Phases

Each phase is its own change, tests first.

1. **A group's own notes in Studio.** Built. The editor offers a member their groups in place of a level. A note written for a group is `restricted` and kept for it; its members open and save it. A note made from a group's room is written for that group. A save by a member cannot move the note to other readers.
2. **Rights per group per kind.** Built. `permissions.groupActions` grants a people group create, update, delete, extract or publish per entity type, on top of the role; an action set to `never` stays closed. Studio, the brain's own tools and the drive read a signed-in person's memberships at each request (`membershipsOf` in `shell/plugins/src/service/kept-targets.ts`), and read none while the brain grants no group anything. The jobs that generate an entry, the Publishing page, the Inbox, forms, conflicts, email workflows and agent connections still go by role alone.
3. **A member finds the room's records wherever they work.** Built. Reads take the records kept for a person's groups beside what their role reads (`shell/entity-service/src/kept-targets.ts`). Studio uses it in the Library, Home, search, collections and field suggestions; the drive in its folders, search and saves. The brain reads them for a member only where nobody else reads the answer, and an answer made from a group's records stays with that group: it is held back when the chat is shared, when a room gains people, and from channel pickup. Still to follow: on a group's record a member cannot use Ask beside the entry, comments, language versions, **Refine** or **Keep mine** after a conflict, nor change the details or the file of a kept image or document; the brain's generate, link and workspace tools do not read a group's records.
4. **Moving outward.** Built, except proposing. A member who may update a type moves a group's record of it to `shared` in Studio; the group keeps its grant, and only an Admin moves it back, to another group or off the group. Making a record `public` takes the `publish` action for its type, by role or by group, wherever a person sets it: in Studio, through the brain's own tools and on the drive. A new record that names no level is public only from someone with that right, and `shared` from anyone else. Someone without the right is told to ask an Admin. Still to follow: proposing publication, which needs a stored request naming the record, the person and the level, a place where those who may publish see it, and one action that applies it after checking the right, the version and the audience again.
5. **The place travels with the record.** Built. A record's `groups` are system-owned like its `visibility`: a column in the entity database, and `groups:` in the file's frontmatter or a PDF's or EPUB's `.meta.json`. The group read grants are derived from them after every write, after the first sync and when a group is created (`shell/plugins/src/service/record-groups.ts`), so an outside edit, a rename and a rebuild keep a record with its group. A name no group has yet gives nobody access until an Admin creates that group. Only an Admin changes `groups` through Studio, the drive or the brain's tools, whatever a group may do with the type; a member names their own group when they create a record. A record a member shares with everyone invited in goes on naming its group, and one made public names none. An Admin places many records at once by writing `groups` in their files. A person's own read grant is not in the file and still ends with an outside edit or a rename. An image file has no place for the field: an image keeps its group through edits in the brain, and a rebuild from the content repository leaves it with its Admins.
6. **Rooms beside a public site.** Built. The `rooms-site` test app runs a public site, Studio, the team bundle and Matrix rooms on one brain. One test on a whole in-process brain (`packages/brain-cli/test/rooms-beside-site.test.ts`) shows that a group's record reaches its members and nobody else: not the store at public or shared scope, the brain's tools, Studio for an outsider or a Public account, the built site with its feed and sitemap, or a peer brain. Vector search is not covered there: the test runs without an embedding model.

## Guests

A guest is an advisor or partner with a Public account who is in a people group. They read what is public and the restricted records kept for their groups, drafts included, and nothing that is `shared`. A Public account in no group reads what is public, like an anonymous visitor.

- **Where it works.** In a conversation only they read: with the brain over MCP, or in a direct message on a chat platform their account is linked to. In Studio, **Shared with me** lists, searches and opens what their groups were given.
- **Where it waits.** Studio's Library, Home, search and editor, Studio Chat, and the drive are open to Trusted accounts and up. The reads and saves behind them already answer a guest as above; the check at each door is a decision of its own, because opening it also shows a Public account the rest of that surface.
- **What they may change.** Nothing, unless `permissions.groupActions` grants their group an action on a type; a grant covers the public records of that type too. A guest cannot move a record to `shared`, which they do not read, and makes one public only with the right to publish its type. The brain's tools that write are not offered to a Public account, so a grant has no effect in chat.
- **A record moved to `shared`** goes on naming its group. A guest in it still finds it under **Shared with me**, through the group's read grant, and no longer when they ask the brain.

## Related

- [Rooms](../../plugins/matrix-server/README.md#a-groups-room) — the rooms people talk in; a group's room there has the same members.
- [Access control](../capabilities/a27-access-control.md)
