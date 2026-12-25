# Plan: Places and Rights for Groups

## Status

In progress. Phases 1 and 3 are built: a member writes a note for a group they are in, another member edits it, and its members find it in Studio, on the drive and when they ask the brain. Nobody else finds it.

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
- **A group's room is a `restricted` record kept for that group.** The record carries a group read grant bound to its sharing key (`shell/auth-service/src/entity-read-grant-store.ts`). Membership is read at each access, so leaving a group ends access at once.
- **Members hold authority over their room.** An active member keeps a record for their own group and edits what is kept for it. An Admin does so for any group.
- **Roles stay as the built-in groups.** `permissions.entityActions` (`shell/app/src/resolver/permissions.ts`) is keyed by role today. Phase 2 lets it name people groups too.
- **Admins read everything.** A room hides a record from other members and from the public, not from the brain's Admins.

## Phases

Each phase is its own change, tests first.

1. **A group's own notes in Studio.** Built. The editor offers a member their groups in place of a level. A note written for a group is `restricted` and kept for it; its members open and save it. A note made from a group's room is written for that group. A save by a member cannot move the note to other readers.
2. **Rights per group per kind.** `permissions.entityActions` accepts a people group beside a role, for create, update, move outward and publish.
3. **A member finds the room's records wherever they work.** Built. Reads take the records kept for a person's groups beside what their role reads (`shell/entity-service/src/kept-targets.ts`). Studio uses it in the Library, Home, search, collections and field suggestions; the drive in its folders, search and saves. The brain reads them for a Trusted person only where nobody else reads the answer, and an answer made from a group's records stays with that group: it is held back when the chat is shared, when a room gains people, and from channel pickup. Still to follow: on a group's record a member cannot use Ask beside the entry, comments, language versions, **Refine** or **Keep mine** after a conflict, nor change the details or the file of a kept image or document; the brain's generate, link and workspace tools do not read a group's records.
4. **Moving outward.** A member with the right moves a record from a room to a wider place. Publishing is a right of its own, and someone without it proposes publication.
5. **The place travels with the record.** The group is stored with the record in the content repository, so a rebuild, an outside edit and a rename keep it. Many records are placed at once.
6. **Rooms beside a public site.** Built. The `rooms-site` test app runs a public site, Studio, the team bundle and Matrix rooms on one brain. One test on a whole in-process brain (`packages/brain-cli/test/rooms-beside-site.test.ts`) shows that a group's record reaches its members and nobody else: not the store at public or shared scope, the brain's tools, Studio for an outsider or a Public account, the built site with its feed and sitemap, or a peer brain. Vector search is not covered there: the test runs without an embedding model.

## Related

- [team-rooms.md](./team-rooms.md) — the rooms people talk in; a group's room there has the same members.
- [Access control](../capabilities/a27-access-control.md)
