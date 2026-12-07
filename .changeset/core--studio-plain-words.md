---
"@brains/studio": patch
"@rizom/brain": patch
---

Studio speaks in plain words, one vocabulary throughout:

- Labels Studio makes from field and type names read in sentence case, as written labels do ("Published at", "Site info"), keeping acronyms ("OG image"). Prompt titles the brain generated in the old case are corrected at start; Obsidian base files keep their names.
- Publishing and Site name a type as Library does, from the site's labels ("Field note", not "post").
- A read-only field shows a date as a date, a choice in words and a field's label rather than its key.
- A field's schema description shows under it.
- Skill examples are written one sentence to a box, not as tags.
- Chat's conversation details name the entry a conversation is about, with a link to open it, and list the files sent in it.
- The Properties summary names the fields people see, never hidden ones, and counts the rest.
- Directory sync says "Modified" or "New file" and "Needs attention", not Git codes.
- The Inbox calls it priority throughout; Memory says Holds and Overturned throughout; every date is written day first.
- A save says "Saved.", and the conflict card says "This entry changed elsewhere".
