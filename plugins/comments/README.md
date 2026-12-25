# @brains/comments

Comments on a passage of an entry: threads people of a brain write beside what they read.

A thread is one `comment` entity. Its frontmatter names the entry and the passage; its body holds the remarks, oldest first. The passage is kept by its words and the words around it (`@brains/utils/passage-anchor`), so a thread is found again after the entry is edited, and reports when its passage is gone.

## What it answers

Interfaces reach comments over the message bus (`@brains/contracts`), as the person who is acting:

- `comments:list`: the threads of an entry.
- `comments:act`: open a thread on a passage, answer, resolve, reopen, attach a thread to other words, or remove it.
- `comments:wait`: answers when the threads of an entry change, for a page that shows them.
- `comments:follow`: a writer that holds both versions of an edit hands them over, so each passage is followed through the edit exactly.

- `comments:propose`: the brain proposes a thread from what people said about a passage elsewhere. It names no person and is answered in every process.

- `comments:open-threads`: the open threads of an entry, for a reader the asker has already let in. Studio adds them to what the brain is given about an open entry.

The brain reaches comments through the package's operations, as the person who asked: `comments_list` reads an entry's threads; `comments_act` comments on a passage, replies, resolves and reopens.

Studio serves these under `/studio/api/comments`; the drive serves them under `.brain/comments` for the Obsidian and Neovim plugins.

## The Comments page

In Studio, under Home: the open threads on entries the reader can read and what the brain suggests to them, last said first. Its badge counts what others said since the reader last opened the page, and every suggestion still waiting. Home's "Needs you" lists a suggestion, and an answer in a thread the reader takes part in.

## Rules

- Whoever can read an entry can read, open, answer, resolve and reopen its threads. Who opened a thread, and an admin, can remove it. Someone without an account cannot comment.
- A thread is never public: it is shared, or restricted when its entry is. A proposal for some people only is restricted until it is accepted, so other reads of `comment` records (the brain's tools, Studio's lists) give it to admins only. Proposals stored before that was so are restricted when the brain starts.
- When an entry changes, each open thread's passage is looked for in the new text and its words renewed. For a save from an interface that hands over both versions, the passage is left to that hand-over.
- Threads move with a renamed entry and are deleted with a deleted one.
- A proposed thread is a `comment` marked as proposed. It is in no list of threads: `comments:list` gives it under `proposals`, to the people it was said among, or to every reader of the entry when it names none. `accept` makes it a thread; `dismiss` deletes it. The same remarks are proposed once, by their key.
- Nobody edits a thread as a file. The type is left off the drive and out of vaults, search, embeddings and projections.
