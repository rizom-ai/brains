---
id: A39
theme: Ownership and control
title: Choose the AI provider, or run it locally
canDo: Run the brain's writing, answers and search indexing on OpenAI, Anthropic or Google models, or on local models on their own hardware, chosen in config with no code change
feature: Per-provider keys; configurable `model` and `embeddingModel`; `local:` models through an Ollama sidecar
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
checkedAt: 0.2.0-alpha.843
---
