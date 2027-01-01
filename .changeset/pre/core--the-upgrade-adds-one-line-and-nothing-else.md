---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/entity-service": patch
"@brains/directory-sync": patch
---

The upgrade that writes `visibility: public` into the files of your public events, decisions and insights now changes nothing else. Each file gains that one line and keeps its quotes, blank lines, comments, time zones, line endings and your own fields as you wrote them. The entries keep their dates, and nothing that follows a changed entry, such as a site build, runs because of it. Before, a file written by hand was written again in the brain's own layout, its entry got a new date, and the change was announced as an edit.

A file that already said `visibility: public` is left alone. A header written in braces or as JSON takes no added line: its entry stays public, its file stays as written, and **Settings → Sync** in Studio lists it with what to add.

A header field the brain does not keep, such as `decidedByAliases` on a decision that names nobody under `decidedBy`, now stays in its file. The next export used to remove it, right after the import had said the file is left as written. This holds for every entity type. When the brain has a newer version of the entry, your file is kept as a conflict in the Inbox first, as it already was for text a type has no place for.
