---
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/action-board": patch
---

"Assigned to me" on the Board now reads only the member's cards, one query per column, instead of paging through every card of each status. Entity list and count filters gain `metadataIncludes`: array metadata fields holding an element whose fields all equal the given values, such as `{ assignedTo: { id } }`.
