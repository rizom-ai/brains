---
id: A12
theme: Find answers and ask questions
title: Ask it in the browser
canDo: Ask the brain questions from a web page and get answers that cite their sources
feature: Studio Chat (`/chat`) with editable questions from Home, synced drafts and bookmarks, text-only branches, linked footnotes, a document canvas, uploads, browser dictation, memory review, draft playbooks, tracked tasks and grouped approval review. Messages to other Brains require individual review. For guides that check saved content, batch approval saves only. Submit a record to the guide from its individual approval.
note: Studio matches unambiguous inline record IDs to cited entries. It does not verify every URL in a reply.
# Public Ask accepts one unsent question without using Studio drafts.
packages:
  - "@brains/studio"
  - "@brains/web-chat"
bundles: [web, chat]
docs: [docs/studio]
maturity: Production
checkedAt: 0.2.0-alpha.1180 # Projects are available with Chat before any grouping is authored. Chat opens independent project threads and links existing ones. Portfolio Chat references use case-study addresses. Chat recovers from temporary outages and flags partial lists. Each peer source row names the contributor once. Long titles now fit the session list without changing stored metadata. The new related reading disclosure is for guest answers, not signed-in Chat. Signed-in draft and canvas sync checks the public HTTPS origin. Rewrites stage only the selected passage in the composer. Canvas recovery is signed-in only. Ask distinguishes profile links from peer bylines. Dashboard Ask still delegates admission and sessions to Web Chat. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Ask copy review: the Ask copy is read in the form its type's reads hold it; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a person or admin can remove a linked brain, and linking one brings its Matrix account along; what this capability offers is otherwise unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; Chat can give that link; answers and their sources are unchanged.
---
