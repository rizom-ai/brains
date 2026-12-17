---
"@brains/utils": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/core": patch
"@brains/sdk": patch
"@brains/blog": patch
"@brains/link": patch
"@brains/portfolio": patch
"@brains/social-media": patch
"@brains/decks": patch
"@brains/note": patch
"@brains/conflict": patch
"@brains/assessment": patch
"@brains/directory-sync": patch
"@brains/webdav": patch
"@brains/studio": patch
"@brains/email-workflows": patch
"@brains/playbooks": patch
"@brains/site-info": patch
"@brains/onboarding": patch
"@brains/doc": patch
"@rizom/brain": patch
---

A note, post, link, project, deck or any other entry whose text opens with a horizontal rule (`---`) is now saved exactly as written, including text that opens with a block of `key: value` lines between two rules. Before, that opening block was read as the entry's frontmatter: it disappeared from the body, turned into stray header fields, could change the entry's status or visibility, and a lone opening rule could make the save fail.

**Breaking for anyone driving a brain through MCP or the tool API:** a whole file (frontmatter and body) sent as `content` to `system_update`, or as a `text` source to `system_create`, is now stored as body text, its frontmatter included. Send it with the document form instead: the `document` operation on `system_update`, or `source.kind: "document"` on `system_create`.

This changes what a write means. Every write now says whether it hands in a body or a whole document, and the brain no longer guesses from the text:

- `system_create` with `source.kind: "text"` and `system_update` with the `content` operation take a body. It is stored under the entry's own header and is never read for frontmatter.
- To write a complete markdown document, frontmatter included, use `source.kind: "document"` on `system_create` or the new `document` operation on `system_update`. An assistant or script that sent a full document as `content` or as `text` must switch to these, or its frontmatter is stored as body text. A pasted message is read as a document only when it is selected with `boundaryMode: "frontmatter"`.
- Plugin code that writes a complete file passes `contentForm: "document"`: in the options of `createEntity`, `updateEntity` and `upsertEntity`, beside `content` in `entities.create` and `entities.update`, and in a create route's `create` answer. Content written without it is a body. A read with `source: true` returns a whole document, so writing it back needs `contentForm: "document"` too.
- Files are always whole documents: directory sync, `brain vault`, the Obsidian and Neovim plugins and every other WebDAV client keep working unchanged, because the brain treats what they save as a document on its side. Studio's editor does the same.

An entry that states no fields and opens with a rule is stored under an empty header (`---`, `{}`, `---`), so a file synced to disk gains those three lines; an entry with no fields and an ordinary body is still stored with no header at all. In a stored file, a leading block that holds prose, a list or a single value rather than fields, or that no second rule closes, is read as body text instead of as a malformed header.
