---
id: A39
theme: Ownership and control
title: Choose the AI provider, or run it locally
canDo: Choose approved AI models in Studio or deployment settings. Run chat on OpenAI, Anthropic, Google or local models, and index content with OpenAI or supported local embedding models
feature: Task-based model selection, inline encrypted provider setup and optional supervised restart in Studio; deployment `model` and `embeddingModel`; `local:` models through an Ollama sidecar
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
checkedAt: 0.2.0-alpha.1021
---
