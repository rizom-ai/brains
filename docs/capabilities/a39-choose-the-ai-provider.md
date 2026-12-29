---
id: A39
# Ask review at alpha.1215: optional offers use the existing screening call. No new provider, second screening call or model approval step.
theme: Ownership and control
title: Choose the AI provider, or run it locally
# Only OpenAI agent calls defer the Administration schema; other providers keep their existing tools.
canDo: Choose approved AI models in Studio or deployment settings. Run chat on OpenAI, Anthropic, Google or local models, and index content with OpenAI or supported local embedding models
feature: Searchable provider catalogs, encrypted AI credentials and optional supervised restart in Studio’s Models page; deployment `model` and `embeddingModel`; `local:` models through an Ollama sidecar
# MCP review: the agent handles unresolved approvals before model invocation, independently of provider choice.
# Setup and shared-place guidance does not change model selection or provider credentials.
# Ask review at alpha.1193: Both guest excerpt budgets use the same named reads and source cards without a new model call.
packages:
  - "@brains/ai-service"
  - "@brains/deploy-support"
bundles: [built-in]
docs: [docs/brain-yaml-reference]
maturity:
  - part: cloud providers
    tag: Shipped
    note: OpenAI is the exercised path
  - part: local models
    tag: Pilot
    note: Deployments pull selected models on the verified host; enrollment does not configure model credentials. Local member Chat can use shorter tool descriptions without changing permissions. Anchor Chat can prepare at startup on a local loopback runtime. Leave this off on shared or metered runtimes.
# Approval IDs are issued by the Brain, independent of provider call IDs across turns.
checkedAt: 0.2.0-alpha.1272 # A chat question sent while the brain is still starting is now reported as unanswered; no model is called, as before. Guide routing review: the existing intent check also receives the assistant's preceding message, on the same configured model and without another call. Descriptions use the attached image with the same provider; no new model call. A proposed review repeat uses the configured model to check intent. Backup region settings apply to storage uploads only, not model providers. The strict-tool reminder uses the existing model without a separate classification call. Grounding guidance changes neither provider selection nor credentials. Schema compaction and specialist loading leave local tools inline. Peer delivery review runs outside the model for every provider. Board follow-ups use the configured model without tools. The runtime separates approvals even when a provider reuses call IDs. Local and hosted replies use the same source footer cleanup without another model call. Requested sources use the existing screening call and respect each model's result and excerpt limits. Review comparisons use host-recorded reads regardless of provider. Hosted and local guest models receive the same citation IDs. Resolving them takes no model call. Guest retries use the configured tool model and existing step budget. Review evidence and confirmation receipts are provider-independent. Site link corrections apply independently of provider choice. Guest page links use the same public routes with local and hosted models. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Place level review: only answers in shared channels and rooms are held to the place's level; private use, as here, is unchanged. Hidden content review: the added instructions are plain text sent to whichever model is chosen; choosing one is unchanged. Edit matching review: when a reply asks for confirmation with nothing to approve, the chosen model is asked once more; choosing one is unchanged. The homeserver's backup now holds the files people sent and can be put back; this capability works as before. Comment proposals review: with captureComments on, a room about an entry is read only to suggest comments on it to the people in that room (A60); what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Failed turn review: a turn or approved action that fails says so without the error, which is logged; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote. Changed: a reply written once more uses the same configured model; the claim holds. Changed: every configured model is told each weekday's coming date both ways and where the new year moves it; the claim holds. Changed: every configured model is also told the date of a weekday the message names; the claim holds. Strict hosted models can answer with a smaller tool list without another classifier. Changed: every configured model is also told which days last week was; the claim holds. Web search setting removed: no provider ever read it, so every provider choice behaves the same.
---
