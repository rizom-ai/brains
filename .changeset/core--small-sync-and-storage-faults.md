---
"@rizom/brain": patch
"@brains/core": patch
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/webdav": patch
---

Small faults in sync and storage:

- A file with `{` in its name becomes a note like any other, where it was passed over without a word.
- A brain with content of its own that is given a new, empty repository on the same computer fills it with that content. The starter content was put there first, and the brain then refused to connect.
- When a Git host at an `http://` address asks for a token, the message says that none is sent there and to use the `https://` address. It blamed the token.
- A program that saves a part of a file over the drive is refused. The part replaced the whole note.
- When the file with the app passwords of `brain vault` is damaged, signing in stops and names the file. It was written anew, without the passwords of the other brains.
- Entries made with one title at the same moment all get a name of their own, where all but one failed with a database error.
- A title without a letter or digit gets a readable answer, and alt text with a dollar sign shows as it is written.
- A brain whose folder has an apostrophe in its path starts with semantic search on.
