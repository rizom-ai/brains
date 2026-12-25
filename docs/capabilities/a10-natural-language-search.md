---
id: A10
# Ask review at alpha.1215: guest search cannot consult peers or access account history.
# Answers should leave out unrelated contact details even within one search hit.
theme: Find answers and ask questions
title: Natural-language search
# Pending saves are not indexed. Search and citations use saved content.
canDo: Ask in plain language about a decision or plan, including across languages, and check the answer against the sources you can read
feature: SQLite index + embeddings + semantic search (`system_search`), with a separate saved-entry search for uncited Studio Chat replies
# MCP review: search still runs through the agent at the caller's level. Only direct tool access changed.
# Cancelled derivations stop before applying late results. Search still reads committed records.
# Ask review at alpha.1193: For a uniquely named section, a different citable page no longer satisfies a visitor's search retry.
packages:
  - "@brains/entity-service"
  - "@brains/ai-service"
  - "@brains/core"
# Search stays directly available when the agent loads Administration actions on demand.
bundles: [built-in]
# Avoid searching saved entries for account details, access logs, connection forms or general advice to members.
# Independent lookups can run together. Visitors still answer from public content.
docs: [docs/feature-overview]
maturity: Production
# Fresh approval IDs affect pending actions only. Search still reads saved content.
# Search omits superseded and frozen entries by default. includeHistory does not widen access.
# A retired document leaves the index through the ordinary deletion path.
checkedAt: 0.2.0-alpha.1224 # Project carrier review: the entity store guards who carries a project on a save; search and answers are unchanged. Guide routing review: request checks also read the assistant's preceding message; search, its levels and its citations are unchanged. A request for just one person's number calls for that number alone; include other details when asked. Groups in the file review: a record names the groups it is kept for in its own file and group access follows that; what this capability offers is otherwise unchanged. Pasted page placement does not change document lookup. Group rights review: making an entry public takes the publish right, and group rights per type apply where members write; what this capability offers is otherwise unchanged. Opening a Board card in chat omits unrelated summaries, not the list or search results. Looking up a named peer does not authorize a broadcast. Member lookups stay local and distinguish missing details from related facts. Ordinary content lookups stay directly available. A local miss is not permission to send a question to peers. Board approval explanations use scoped card reads, not search hits. Distinct write approvals leave search hits and citations unchanged. Cleaning up a visitor's list of sources does not change retrieval or add evidence. When a visitor asks for a source, search considers more candidates but returns the same number of hits at most. Only an exact read pins a review revision; search hits do not. Visitor citations select public results from this turn by ID, not by the similarity of their wording. The migration updates keyword and vector search identities. Guest search retries empty or profile-only results before asking peers, without widening access. Recording the start of a review does not change retrieval or citations. Pages already linked are not recommended again. A semantic match found after a visitor's answer is reading, not evidence. Agent card body review: read-only body fields keep their stored value on save. Update review: a replacement leaves brain-owned fields as stored. Source review: a hit whose recorded address is not a web page is cited without that link, and the answer stands. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Read form review: interface and projection reads offer the read form, and the unused base entity display template is gone; this capability's surface is unchanged. Process hand-over review: the job worker can ask the web process to encrypt one Matrix message and nothing else; what this capability offers and who may use it are unchanged. Place level review: only answers in shared channels and rooms are held to the place's level; private use, as here, is unchanged. Hidden content review: asked whether there is anything the asker may not see, the brain gives one fixed answer; finding and citing what they may see is unchanged. Edit matching review: only edits to entries and replies that ask for confirmation changed; finding and citing entries is unchanged. Comment proposals review: with captureComments on, a room about an entry is read only to suggest comments on it to the people in that room (A60); what this capability offers is unchanged. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged.
---
