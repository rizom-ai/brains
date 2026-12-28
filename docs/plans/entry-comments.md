# Plan: Comments on an entry

## Status

Phases 1 to 8 are built: the thread and its store, Studio, the drive, the Obsidian plugin, Neovim, and the brain reading and writing comments for whoever asks. Phase 9, comments proposed from conversations, is built for rooms about an entry and for channels that link to one; Studio, the Obsidian plugin and Neovim show the proposals, with accept and dismiss. Studio was tried on a running brain; the Obsidian panel was not tried in Obsidian, and Neovim only headless. The proposals in the two editors were tried in neither real application: the Obsidian panel only through its model's tests, Neovim's list only headless. Proposing was tried against a real model through the plugin's evals, and accepting and dismissing in Studio on a running brain; no live message, from a channel or a room, has gone through it. Mockup: [entry-comments-mockup.html](./entry-comments-mockup.html).

People who read the same entry have no way to remark on a passage of it. A room about an entry ([matrix-server](../../plugins/matrix-server/README.md#a-room-about-an-entry)) is a conversation beside the entry: it quotes a passage as text, but nothing marks the passage, nothing is resolved, and someone who joins later reads only from their invitation on. A comment is an annotation on the content, as in a shared document: on these words, for everyone who can read them, until it is resolved.

## Context

- **A room cannot hold comments.** Rooms are end-to-end encrypted and matrix-server keeps no copy, so the comments on an entry could only be found by paging back through a room 50 messages at a time. There are no threads, no state a member can set for "resolved", and one entry can have several rooms.
- **The conflict type is the precedent** (`entities/conflict`): a record attached to another entry by `targetType` and `targetId`, written only by its service, moved along when its target is renamed, never public.
- **An entry changes in many ways:** Studio, the drive, Obsidian, Neovim, git, an agent. `entity:updated` carries the new entry and no old text, and no revision is kept, so only the writer that made the change has both versions.
- **The editor's text is not the stored file.** Studio edits the body (the whole file only for raw notes) and reloads the entry after every save. A vault's copy can differ too: image references are rewritten, and a save can be stored in another form. A place counted in characters means something else in each.
- **Read-only readers get a rendered page** in Studio, not the editor, and the selection bar is not shown on a phone.
- **Both editor plugins reach the brain through the drive's `.brain` calls** (`plugins/webdav/src/dav-brain-calls.ts`, `packages/vault-sync`). Obsidian calls the sync engine in process; Neovim runs `brain vault --json` and exchanges JSON lines with it.
- **A new entity type is on the drive and in every vault by default.** Leaving one out is an entry in `OFF_DRIVE` (`plugins/webdav/src/dav-tree.ts`).

## Goal

Someone who can read an entry selects a passage and comments on it. Everyone else who can read the entry sees the passage marked and the thread beside it, in Studio within a few seconds, and in Obsidian and Neovim on their next look. They answer in the thread and resolve it. The comment stays with its passage while the entry is edited, and says so when the passage is gone.

## Non-goals

- **Comments from visitors on a published site.** Only people of the brain comment.
- **Seeing someone type.** A thread appears when it is written.
- **Suggested edits.** A comment says something about a passage; it does not change it.
- **A comment narrower than its entry.** Whoever can read the entry can read its comments.
- **Editing a remark after it is written.** A thread can be removed by whoever opened it, or an admin.

## Decisions

- **A thread is an entity.** `comment`, one per thread, owned by `@brains/comments` (`plugins/comments`, with the type under `src/entity/`). Its frontmatter names the entry (`targetType`, `targetId`), the passage (`quote`, `before`, `after`), who opened it (`author`) and whether it is resolved (`resolved`, with `resolvedBy` and `resolvedAt`). Its body is the remarks, in order: who, when, and what they wrote. A remark keeps the name its writer had then, so it still reads after that person has left.
- **Only the service writes one.** Every action on the type is `never`; the service writes for the person and checks them itself. The type is out of search, embeddings and projections, off the drive and out of vaults, and in the content repo, so it is backed up with the rest.
- **The passage is kept by its words.** `@brains/utils/passage-anchor` finds a passage in any version of the text: word for word, told apart from the same words elsewhere by what stood around it, else the nearest stretch that differs by no more than a third. So the same thread is found in Studio's body, in the stored file and in a vault's copy, and a passage selected in the rendered page is found in the Markdown it was drawn from.
- **A comment follows its passage.**
  - On every change of an entry, in the process that made it, each open thread's passage is looked for in the new text. When it is found in other words than were kept, the kept words are renewed, so small edits do not add up to a lost comment.
  - A writer that has both versions hands them over (`comments:follow`). The passage is then followed through the edit itself, so a sentence rewritten where it stood keeps its comment. Studio does this on save.
  - A passage that is not found is not moved. Clients show such a thread as detached, with the words it was about, and offer to attach it to other words.
- **Whoever can read the entry can comment.** The service reads the entry at the person's own scope before every list and every action; an entry they cannot read is the same as none. Public level never comments. Resolving and reopening is for every reader; removing a thread for its opener or an admin.
- **A thread is never more open than its entry.** It takes the stricter of its entry's visibility and `shared`, and follows the entry when that changes. It moves with a renamed entry and goes with a removed one.
- **The brain acts as the person who asks.** What it reads is what that person may read in the place they asked; what it writes is kept under their name, in their words. Someone the brain has no account for, such as a guest in a channel, reads and writes no comments through it. A comment the brain opens must be on words the entry has: it is refused otherwise, since a thread on words nobody can find says nothing. It removes no thread, and neither accepts nor dismisses a suggestion.
- **People hear of comments on one page.** Studio's Comments page, under Home, lists every open thread on an entry the reader can read, last said first, and what the brain suggests to them. The navigation counts what is new to them since they last opened the page, and every suggestion still waiting. Home's "Needs you" names only what waits for the reader: a suggestion, and an answer in a thread they take part in. An entry has no recorded writer, so the page tells everyone who can read the entry instead of its writer alone. A resolved thread is not listed.
- **One list, one act.** `comments:list` gives the threads of an entry; `comments:act` opens a thread, answers, resolves, reopens, attaches again or removes. Each names the person: their id, name and level. `comments:wait` answers when the threads of an entry change. Studio's routes and the drive's `.brain/comments` call are doors to the same three.
- **Two replies at once both land.** A thread is written only over the version that was read, and tried again over the newer one when it lost.
- **Every brain with Studio has comments.** The package is in the `web` bundle.
- **The brain proposes, a person accepts.** What people say in a conversation about a passage of an entry is proposed as a thread on it. A proposal is a `comment` like any other with a mark that it is proposed (`proposedFrom`, `proposedPlace`, `proposedFor`), so it follows its entry's edits, renames and removal as threads do. It is in no list of threads until someone accepts it; dismissed, it is deleted.
- **Nothing is reworded.** A proposal's remarks are the messages as they were written, each under the name of who wrote it. The model only chooses which messages and which words of the entry; the passage must be in the entry, and a message by someone who is no person of the brain ends the thread there.
- **A proposal stays among the people it was said to.** From a group's room it lists that group's user ids, from a room about an entry the people who were in it for all of what was said, and only they see, accept or dismiss it. Accepting publishes it to everyone who can read the entry.
- **A room about an entry is read for comments and nothing else.** Such a room fed no pickup, since what was decided there would reach people who were not in it. Its messages are now stored when the brain proposes comments, the room is closed, and everyone in it is a person of the brain. They are marked with the entry and the people present (`aboutEntry`, `commentsFor`). No action item, decision or insight is taken from them, no notice is posted, and the brain is not given them as the conversation so far, so it cannot tell them to someone who came into the room later. The chat interface asks over `comments:rooms` whether the brain proposes; without an answer nothing is stored. Once a message is no longer read along with what follows (the ten before the newest batch), what it said and who said it are taken out of the store.
- **A room's own entry is read whatever its visibility.** A link in a channel is no permission to show the model a restricted entry, so a linked entry is read only when it is shared. The room about an entry is about it already: its entry is read as it is, and a proposal is shown only to people of the room who can read the entry themselves.
- **Detection lives with the channel pickup** (`entities/conversation-memory`), behind `captureComments`, off unless a brain turns it on. It hands proposals to the comments service over `comments:propose`, answered in every process, since the pickup also runs in the worker. A brain without comments proposes nothing.

## Flows

**Commenting**

1. Select a passage → **Comment** → write → send.
2. The client sends the passage as words with what stands around them.
3. The service reads the entry as the person.
   - Cannot read it → refused, as if there were none.
   - The passage is not in the stored text (an unsaved edit) → the thread is still opened; it attaches once the text is saved.
4. The thread is written. Everyone with the entry open sees it.

**The entry changes**

1. The entry is written, by any writer.
2. Each open thread: is the passage in the new text?
   - Word for word → nothing to do.
   - In other words → the kept words are renewed.
   - Not found → left as it is.
3. The writer has both versions (a save in Studio) → threads are followed through the edit and renewed.
4. Still not found → detached, until someone attaches it again or resolves it.

**The entry is renamed, hidden or removed**

- Renamed → its threads move to the new id.
- Its visibility changes → its threads follow.
- Removed → its threads are removed.

**A conversation says something about a passage**

1. A message is stored in a channel the brain picks up → the pickup job runs, as for action items and decisions.
2. Is the batch about an entry? A room about an entry names it. Elsewhere the last link to an entry in Studio does, in the new messages or the ten before them.
   - Neither → nothing is asked of the model.
   - A room about an entry with someone in it who is no person of the brain, or one anyone can join → not read at all.
   - The entry is gone, or it was only linked and is restricted → nothing is asked of the model: a link is no permission to show it.
3. The model is shown the entry and the messages, and returns candidates: the words of the entry, the message that raises it, the messages that answer it.
   - The words are not in the entry → dropped.
   - Raised by a request to the brain, by an earlier message, or by someone who is no person of the brain → dropped.
   - The model call fails → the job fails and is tried again; what was already proposed is not proposed twice.
4. Each is proposed under a key made of the conversation and the message's position.
   - Proposed before, accepted or not → nothing happens.
   - Nothing keeps comments in this brain → nothing happens.
5. The proposal shows beside the entry in Studio, in the Obsidian plugin's Comments panel and in Neovim's `:Brain comments` list, under **Suggested from conversations**, to the people it was said among.
   - **Add to comments** → it is a thread, for everyone who can read the entry.
   - **Dismiss** → it is deleted.

## Phases

1. **Walking skeleton.** The passage anchor; the `comment` type; `comments:list` and opening a thread; Studio: **Comment** on a selection, the passage marked, the thread in a panel beside the entry.
2. **The thread.** Answering, resolving, reopening and removing; resolved threads kept out of the way.
3. **Live.** `comments:wait`; an open entry shows a new thread or answer without reloading.
4. **Following.** Renewal on change; `comments:follow` from Studio's save; threads follow a rename, a change of visibility and a removal; detached threads and **Attach again**.
5. **Every reader.** Commenting from the rendered page of a read-only entry, and on a phone.
6. **The drive and Obsidian.** `.brain/comments`; the type off the drive and out of vaults; a Comments panel in the Rizom Brain plugin, with the passages marked in the note.
7. **Neovim.** `brain vault --json` passes comments on; `:Brain comments` lists the threads of the buffer, with comment, answer and resolve.
8. **The brain knows.** Open threads are part of what the brain is given about an entry someone has open in Studio or talks about in the entry's room (`comments:open-threads`, on the entry context Studio answers). The brain lists an entry's threads, and comments, replies, resolves and reopens for the person who asks, through the plugin's operations (`comments_list`, `comments_act`).
9. **Proposed from conversations.** `comments:propose`, accept and dismiss; the suggestions beside the entry in Studio; the comment extractor in the channel pickup, for a channel that links to an entry; the suggestions in the Obsidian plugin's panel and in Neovim's list, through the drive and `brain vault --json`.

## Open questions

- **One entry per batch.** Outside a room about an entry, a batch of messages is read against the entry linked last. A channel that talks about two entries at once has the other one's remarks judged against the wrong text, and dropped there, since their words are not in it.
- **Proposals nobody looks at.** They wait beside the entry and are announced nowhere: no notice in the channel, no Inbox item. A proposal on an entry nobody opens stays.

- **Hearing of a comment outside Studio.** The Comments page tells people inside Studio. No push notification, email or chat message is sent for a comment; a push needs its own kind and a setting per device.
- **Seen is a visit to the Comments page.** A thread read in its entry's panel stays marked new on the Comments page until the page is opened.
- **The brain in a thread.** Mentioning the brain in a remark could have it answer there, as it does in a room. Not built. The brain writes a remark only for a person who asks, under that person's name; it has no voice of its own in a thread.
- **Comments in an editor's Ask.** Ask in Obsidian and Neovim reads the file itself, not Studio's entry context, so the brain is not given the open threads there. It can still list them.
- **Both versions from every writer.** Only Studio hands over the old text. The drive could too (it knows the version a save was based on); an import from git cannot. Until it does, words added inside a commented passage from Obsidian, Neovim or git can leave the thread on the part before them: the nearest stretch to the old words is the shorter one.
- **A brain that keeps no comments, asked over the drive.** It answers as one that cannot be reached for now. The editors would do better to offer no comments there, as Studio does.
- **One model for three panels.** Studio and the Obsidian plugin each order and word threads with their own copy of the same few functions. A shared module needs types neutral between the contracts and the sync engine.
- **The type in Studio's Library.** A `system` type is listed under System once someone can see an entry of it, as conflicts are. Comments would be better left out there; there is no flag for that yet.

## Validation

- Unit, anchor: found again where it was, after additions above, among repeated words, after a corrected word, selected from the rendered page; followed through an added, removed, changed and rewritten stretch, and through edits far apart; lost when removed.
- Unit, store: a thread opened, listed, answered, resolved, reopened, removed; a reader of the entry is let in and anyone else refused; public level refused; two answers at once both kept; renewal on change; following through an edit; rename, visibility and removal.
- Contract: Studio's routes and the drive's call reach the service as the signed-in person; a brain without the service answers with no comments.
- Studio: the selection offers Comment; the passage is marked; mark and thread lead to each other; a detached thread says so.
- Unit, the brain's operations: a thread opened on the entry's own words under the asker's name; refused on words the entry lacks, for someone without an account, and for an entry the place may not read; answered, resolved and reopened.
- Real model (`packages/brain-cli/test-cases/personal/tool-invocation/comments-*.yaml`): reads what was commented on a note; comments on a passage and replies in a thread for the person asking.
- On a test app: two people, one entry, a thread opened by one seen by the other, followed through an edit, resolved.
- Unit, proposals: kept apart from threads until accepted; accepted in the words that were said; dismissed; proposed once per key; nothing on words the entry lacks; shown only to its audience; followed through an edit.
- Unit, extractor and pickup: remarks kept word for word under each speaker; candidates dropped when raised by a guest, a request to the brain or an earlier message; the entry found by its link; a group's talk kept with the group; a room about an entry read for comments alone, proposed to those who were there, its entry read as the room's own, its messages forgotten once read, and passed over by a brain that proposes none.
- Unit, chat interface: a room about an entry stored only when the brain proposes comments and everyone in it is a person of the brain; left out of what the brain is given as the conversation so far.
- Real model (`entities/conversation-memory/evals`, `channel-comment-*`): a question with its answer, two passages in one batch, and chatter that proposes nothing.
