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
checkedAt: 0.2.0-alpha.1132 # Agent card body review: read-only body fields keep their stored value on save. Update guard review: an update that would change a field the brain owns is refused before anything is written; files are stored as before.
---
