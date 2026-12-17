---
id: A39
theme: Ownership and control
title: Choose the AI provider, or run it locally
canDo: Choose approved AI models in Studio or deployment settings. Run chat on OpenAI, Anthropic, Google or local models, and index content with OpenAI or supported local embedding models
feature: Searchable provider catalogs, encrypted AI credentials and optional supervised restart in Studio’s Models page; deployment `model` and `embeddingModel`; `local:` models through an Ollama sidecar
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
    note: Pulling selected models requires an active, verified host; revoking enrollment blocks new connections without changing model credentials
checkedAt: 0.2.0-alpha.1067
---
