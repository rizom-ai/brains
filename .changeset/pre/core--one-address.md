---
"@brains/utils": patch
"@brains/contracts": patch
"@brains/reference": patch
"@brains/agent-discovery": patch
"@brains/a2a": patch
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/obsidian-plugin": patch
"@brains/neovim-plugin": patch
"@rizom/brain": patch
---

Another brain's entry now has one address everywhere: `@brain/type/id`, as in a link like `[[@yeehaa.io/post/x]]`.

- **References and shared copies hold that address.** Their `sourceBrain`, `sourceEntityType` and `sourceEntityId` fields are replaced by one `address` field. A reference keeps `sourceUri` as where it came from. Your stored references and shared copies are moved to the new form once, when the brain starts after this update; nothing else about them changes. A reference's brain is the domain its author's `did:web` names, or else the host of its page.
- **Shared copies on the drive.** A copy of another brain's entry sits on the drive and in a synced vault at its address, `@brain/type/id.md`, as its owner wrote it. A link to the entry then opens the copy in Obsidian and Neovim, read-only. The drive refuses to save, delete or add anything there, and the vault puts back any edit made there. Connected brains' own records (`agent/`) are no longer on the drive.
- **Shared entries resolve between trusted brains.** A link to an entry another brain shares with yours, not only a public one, now resolves when that brain trusts yours. Brains from before this update answer as they did.
- **A link that stops resolving is flagged in the Inbox.** When an entry a link points at is gone, or its brain stops answering, the Inbox says so. The link itself is left as you wrote it.
