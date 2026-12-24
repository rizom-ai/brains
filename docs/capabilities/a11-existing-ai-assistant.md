---
id: A11
theme: Find answers and ask questions
title: Use it from an existing AI assistant
canDo: Connect the knowledge base to any AI assistant that supports MCP (the open standard for this, e.g. Claude, ChatGPT, Cursor, Copilot), signing in with a passkey, and ask it questions from the tool they already use
feature: MCP chat and individual approvals over stdio and HTTP, OAuth; Studio → Account → Apps & devices → AI tools for the HTTP address and setup
# MCP review: basic is conversational for every caller; direct tools and resources require an Admin in debug mode.
# Guide review: MCP caller routing cannot supply the server's guide step identifier.
packages:
  - "@brains/mcp"
  - "@brains/auth-service"
  - "@brains/studio"
bundles: [core, web]
docs: [docs/interface-setup]
maturity: Production
checkedAt: 0.2.0-alpha.1185 # The Memory read accepts an exact project value.  Icon badging is browser-only, not an MCP operation. Take is a signed-in page action, not an MCP tool. Project links are personal Studio state, not MCP authority. The portfolio type argument is now case-study. Read checks do not call MCP. Rewrite requests use Studio Chat, not an MCP operation. Drafts are not MCP context. Dashboard navigation and the Appearance label do not change MCP access or connection instructions. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Claude's /authorize on this brain can start with a sign-in through the person's own brain; the tokens Claude gets are still this brain's. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: removing a linked brain ends the person's Claude connections here, and they connect again after signing in; setup is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; an assistant connected over MCP can ask for that link and never handles the secret. Connected channels review: in Studio, an admin can connect a team Discord channel to a room under Who is here; what this capability offers is unchanged. Connected Slack channels review: an admin can connect a Slack channel to a room in Studio too; what this capability offers is unchanged.
---
