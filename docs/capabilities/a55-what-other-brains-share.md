---
id: A55
theme: Connecting brains to each other
title: Show and keep what other brains share
canDo: Feature a post, deck or project from another brain on their own site, kept current, or keep signed read-only copies of what a trusted peer shares
feature: "`references` (federation bundle), shared copies"
packages:
  - "@brains/reference"
  - "@brains/agent-discovery"
bundles: [federation, core]
docs: [docs/agent-discovery]
maturity: Pilot
note: not yet run between live brains
checkedAt: 0.2.0-alpha.1203 # A copy is read by this brain's own people only: a peer's question is answered without it. Entries whose ids differ only in punctuation get a copy each. Addressing a question does not grant access to shared copies. Skill retries preserve public and shared visibility boundaries. Message approval changes no shared entity or signed copy permissions. Clarifying which brain to connect leaves existing peer copies and sharing rules intact. New portfolio references resolve to case-study addresses. Matching on expertise does not change which peer material is shared. Topic readings link only active public published references, credited to their authors. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save.
---
