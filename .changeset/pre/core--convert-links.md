---
"@brains/core": minor
"@brains/utils": minor
"@rizom/brain": minor
---

`system_convert-links` writes a brain's links to entries in the one form, `[[type/id|words]]`. A short `[[id]]` gains its type, and a link without words gains the entry's title. The first call reports every change and every link it cannot place (no such entry, or an id several types share) and writes nothing. Only the confirmed call rewrites, and each entry only if it is unchanged since it was read. Admin only: an admin asks for it in chat, and its report comes as the confirmation.
