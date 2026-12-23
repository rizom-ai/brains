---
id: A46
theme: Find answers and ask questions
title: Let visitors ask on the site
canDo: Let visitors ask the brain on its site, answered from public content only, screened against the site's topics and kept under a monthly budget; reusable answers become FAQs the owner can publish
feature: "`web-chat` guest Ask (`/ask` or embedded in Dashboard), editable drafts from public readings and skill examples, published `faq` answers; Brain → Spending sets the shared budget; Brain → Access & visitors → Visitor questions monitors activity separately from personal Chat"
# Guide review: visitors are not offered admin guide submissions.
# Ask review at alpha.1181: Ask looks for requested sources afresh and can retry when the first search returns text but no linkable page.
packages:
  - "@brains/web-chat"
  - "@brains/faq"
  - "@brains/ask-content"
  - "@brains/studio"
bundles: [chat, web]
docs: [docs/studio]
maturity: Shipped
note: Off by default. Related reading is separate from cited sources, peer credits and saved FAQ evidence. The task center, memory review and draft playbooks are only in signed-in Studio Chat.
checkedAt: 0.2.0-alpha.1181 # Work briefs and private links are unavailable to guests. Landscape Search is confined to signed-in Studio. Ask resolves generated citations against the public pages and peer sources retrieved for that answer. Unsupported destinations lose the link, not the label. Published FAQ links stay as authored. The atlas accepts published case studies as sources. Ask checks local evidence first and can retrieve a missing detail before consulting peers. Collection projects are not a guest surface. Deployment checks require anonymous session reads to fail. Guest links can be corrected without crediting a new source or peer. Shortening signed-in session labels does not expose session lists to guests. The proxy correction does not grant guest access to continuity. Passage review is not a guest action. Visitors have no canvas access. Guest answers retain peer credits and omit agent RPC links. Only opening Ask, not browsing or editing examples, starts admission. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an Ask introduction that opens with a `---` block shows whole; this capability's surface is unchanged. Ask copy review: the Ask copy is read in the form its type's reads hold it; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a person or admin can remove a linked brain, and linking one brings its Matrix account along; what this capability offers is otherwise unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own, for Trusted and Admin, and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; visitors are never given the link.
---
