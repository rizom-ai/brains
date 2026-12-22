---
id: A43
theme: Capture and retain what people know
title: Refine notes
canDo: Pick several rough notes and have the brain write one worked-out note that replaces them, with links to the old notes pointing at the new one
feature: "`refined-note` entity, Studio Library → Your content → Notes → select notes → Refine, or chat"
# Guide review: the new choice targets create/update proposals, not the Refine action.
packages:
  - "@brains/refined-note"
  - "@brains/studio"
bundles: [core, web]
docs: [docs/studio]
maturity: Shipped
checkedAt: 0.2.0-alpha.1159 # Recovery never invokes Refine. Passage review is separate from Refine. No automatic refinement on recovery. Public reading screens do not expose Studio’s Refine action. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a linked brain can be removed under Account → Security or by an admin, and brings the person's Matrix account there along; this capability's surface is unchanged. Place level review: a messaging connection can list the channels only the team can read, and a connection field may be left empty; what this capability offers is unchanged.
---
