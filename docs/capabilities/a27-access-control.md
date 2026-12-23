---
id: A27
theme: Multiple people on one brain
title: Access control per item and per action
canDo: Control who can read, create, update, delete, extract and publish. Give one person read-only access to any content record, such as a note, post, Board card, image, PDF or EPUB, without changing their role or the item’s visibility.
feature: Built-in visibility (`public` / `shared` / `restricted`) and roles (Public / Trusted / Admin), plus Studio read grants for active accounts
# Guide review: confirmation still checks the caller and preserves the record's visibility.
# Ask review at alpha.1181: asking for a source never widens the visitor's public, published-only access.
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
checkedAt: 0.2.0-alpha.1181 # Project counts use admitted pages; Take checks membership and the current card revision. The notification test rechecks ownership before sending to the current browser. Project links check conversation and brief access; they never grant membership. Landscape Search displays the same permission-filtered results. Repeat reviews recheck visibility. A request to comment does not grant write permission or replace approvals. The type move preserves stored visibility and sharing keys. Each project turn rechecks the brief at the current visibility. No automatic retry of denied reads. Peer selection still requires approval and respects skill visibility. A section link grants no read access. Guest retrieval stays public and published only. Accepting text grants no write authority. Recovery rechecks conversation and entry access. The public overview and its reading screens use the same anonymous projections. Studio write permissions are unchanged. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Update review: a replacement leaves brain-owned fields as stored. Brain sign-in review: a sign-in through a linked brain is governed by the person's role and status on this brain, as for a passkey. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Read form review: interface and projection reads offer the read form, and the unused base entity display template is gone; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a person or admin can remove a linked brain, and linking one brings its Matrix account along; what this capability offers is otherwise unchanged. Encrypted delivery review: messages the brain sends by itself to an encrypted Matrix chat now arrive encrypted; what this capability offers is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. Visibility change review: an admin can change who may see an entry by asking, through the same permission checks and approval as other updates; a refusal in a shared place reads the same whether or not the entry exists. Edit matching review: an edit that changes an entry's header, its visibility included, passes the same permission checks and approval as a whole-document update. The team's room in Chat is a page of its own, for Trusted and Admin, and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; the link is given to Admins only and grants nothing.
---
