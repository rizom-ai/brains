# @brains/comments

Comments on a passage of an entry: threads people of a brain write beside what they read.

A thread is one `comment` entity. Its frontmatter names the entry and the passage; its body holds the remarks, oldest first. The passage is kept by its words and the words around it (`@brains/utils/passage-anchor`), so a thread is found again after the entry is edited, and reports when its passage is gone.

## What it answers

Interfaces reach comments over the message bus (`@brains/contracts`), as the person who is acting:

- `comments:list`: the threads of an entry.
- `comments:act`: open a thread on a passage, answer, resolve, reopen, attach a thread to other words, or remove it.
- `comments:wait`: answers when the threads of an entry change, for a page that shows them.
- `comments:follow`: a writer that holds both versions of an edit hands them over, so each passage is followed through the edit exactly.

Studio serves these under `/studio/api/comments`; the drive serves them under `.brain/comments` for the Obsidian and Neovim plugins.

## Rules

- Whoever can read an entry can read, open, answer, resolve and reopen its threads. Who opened a thread, and an admin, can remove it. Someone without an account cannot comment.
- A thread is never public: it is shared, or restricted when its entry is.
- When an entry changes, each open thread's passage is looked for in the new text and its words renewed. For a save from an interface that hands over both versions, the passage is left to that hand-over.
- Threads move with a renamed entry and are deleted with a deleted one.
- Nobody edits a thread as a file. The type is left off the drive and out of vaults, search, embeddings and projections.
