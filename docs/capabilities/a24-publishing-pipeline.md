---
id: A24
theme: Publishing and external presence
title: Publishing pipeline
canDo: Start a post draft from a saved note, then queue, schedule or retry publication from one board
feature: "`@brains/content-pipeline`, Studio: Create draft from note keeps the original and requires an audience; editor publishing actions check the reviewed version; Publishing shows failures first with reasons and available retries, then drafts, queued or scheduled entries and publication history; optional scheduler pause in Capabilities"
# Guide review: submitting a save to a guide does not approve publication.
packages:
  - "@brains/content-pipeline"
  - "@brains/studio"
bundles: [publishing, web]
docs: [docs/studio]
maturity: Shipped
note: scheduled publication verified locally; external delivery and retries tested with simulated providers
checkedAt: 0.2.0-alpha.1184 # Project tasks use the action Board, not publishing queues. Work projects cannot be published. Public portfolio paths follow the site display configuration. Project navigation never publishes. Chat retries never repeat publication. Rewrite reviews never publish. Canvas sync cannot publish. The overview reads published work without changing publication or scheduling. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; publishing is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a linked brain can be removed under Account → Security or by an admin, and brings the person's Matrix account there along; this capability's surface is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; the pipeline is unchanged. Connected channels review: in Studio, an admin can connect a team Discord channel to a room under Who is here; what this capability offers is unchanged. Connected Slack channels review: an admin can connect a Slack channel to a room in Studio too; what this capability offers is unchanged.
---
