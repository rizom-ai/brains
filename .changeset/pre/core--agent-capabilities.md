---
"@rizom/brain": patch
---

Agents now check and disconnect LinkedIn connections by name, move Board, Agenda and Publishing entries through `system_transition`, and read spending details in `system_capacity`. The old agent routes for these operations are removed. Direct MCP, CLI and Studio keep their contracts. Agent guidance distinguishes a requested background site build from a finished build, respects explicit note requests even when the text describes a decision, and explains when Board actions need only the card list.

Service authors can contribute bound operations with `connections`, `transition` and `capacityDetail`, or publish a shared read or action contract with `defineAgentCapability`. New service starters use `defineRead`. Look up contribution requirements with `brain package api capabilities`.

Use `TestBrain.read()` and `TestBrain.action()` for typed calls, including approval and rejection of action proposals. `TestBrain.operations()` lists visible operations, permissions, confirmation policies and agent routes. Inspect shared contributions with `agentCapabilities()` and exercise agent tools with `agentTools()` and `agentTool()`.
