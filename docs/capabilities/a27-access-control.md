---
id: A27
theme: Multiple people on one brain
title: Access control per item and per action
canDo: Control who can read, create, update, delete, extract and publish. Give one person, or a named group of people, read-only access to any content record, such as a note, post, Board card, image, PDF or EPUB, without changing their role or the item’s visibility.
feature: Built-in visibility (`public` / `shared` / `restricted`) and roles (Public / Trusted / Admin), plus Studio read grants for active accounts and for groups of them
# Guide review: confirmation still checks the caller and preserves the record's visibility.
packages:
  - "@brains/entity-service"
  - "@brains/core"
  - "@brains/auth-service"
  - "@brains/studio"
bundles: [web]
docs: [docs/feature-overview, docs/studio]
maturity:
  - part: role and visibility checks
    tag: Production
  - part: individual read access in Studio
    tag: Pilot
    note: Readers read and search under Library → Shared with me. Private chat also requires existing Chat access and an encryption key.
  - part: read access for a group
    tag: Pilot
    note: Groups are managed under Administration → Groups. Membership is live. A person added to a group later is not sent a notice.
checkedAt: 0.2.0-alpha.1144 # Share offers groups. Roles and visibility checks are unchanged.
---
