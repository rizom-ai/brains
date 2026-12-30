---
id: A1
theme: Capture and retain what people know
title: Knowledge kept as plain files they own
canDo: Keep what the organisation knows in portable text files, not locked inside a tool they might lose access to
feature: Schema-validated markdown entities stored in `brain-data/`
# Guide review: the confirmation's step identifier travels with the write event, not in the saved Markdown.
packages:
  - "@brains/entity-service"
  - "@brains/directory-sync"
bundles: [core]
docs: [docs/content-management, docs/entity-types-reference]
maturity: Production
# Shutdown exports pending files before releasing their entity types.
# Automatic removals use the export journal; Refine preserves source Markdown with supersession in the header.
# Manual cleanup uses the same journaled removal as automatic retirement.
# Replacing a draft attachment updates its Markdown documentIds in place and keeps both files.
# A late chat or job reference prevents both removal and its journaled file deletion.
checkedAt: 0.2.0-alpha.1305 # Held-back note review: how entries are kept in files is unchanged; a public note the brain could not write keeps `status: failed` in its file until it is saved for fewer people, as before. Packed history review: the brain joins the small files Git keeps for each commit into packs, at most once an hour; no commit or content file changes. Connect in one step review: only the status text of Studio's GitHub connection changed; files work as before. Move to another repository review: how entries are kept in files is unchanged. An unimported file stays listed until it is imported or gone; how entries are kept in files is unchanged. Declared states review: a placeholder whose generation never started is marked failed; files are kept as before. Background work review: a sync that could not queue all its files stops holding derived entries back sooner; how files are read and written is unchanged. Studio resilience: substring matching changes reads only, not Markdown storage or export.
# Next steps review: how entries are stored and synced is unchanged; a type can now name the field that holds an entry's next step. Calendar page review: a type may declare which of its fields are days for the Calendar; files and their fields are written as before. Project filters read existing grouping fields without modifying files. Guests review: a Public-level account in a people group reads that group's records where it can already ask; what this capability offers is otherwise unchanged. Project carrier review: a brief’s file still holds who carries the project, and importing the file restores it; what this capability offers is unchanged. Guide routing review: a save now tells its subscribers the level of the conversation it came from; the file holds nothing new. Copies of other brains' entries stay out of the files; only reads made for a peer change. A record kept for a group names it in `groups:` in its file (or a PDF's or EPUB's `.meta.json`), and an imported file's `groups` decide which groups read it; `groups` on a public file makes the file invalid. Without the publish right a captured entry starts as Shared instead of public. The portfolio path changes to case-study/; Markdown bytes stay intact. Agent card body review: read-only body fields keep their stored value on save. Update review: a replacement leaves brain-owned fields as stored. Read form review: interface and projection reads offer the read form, and the unused base entity display template is gone; this capability's surface is unchanged. Place level review: only answers in shared channels and rooms are held to the place's level; private use, as here, is unchanged. Loose note review: a note placed directly in `note/` moves to the top level and stays; it was dropped by the next cleanup. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
