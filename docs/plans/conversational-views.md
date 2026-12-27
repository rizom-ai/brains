# Conversational views and capabilities

## Status

**Draft for review.** This is a proposal, not an approved implementation or delivery commitment. The next step is an interactive mockup covering all six phases, followed by an audit of the existing SDK and a detailed implementation plan before production changes.

## Goal

People should be able to talk to Rizom about their world without knowing how Rizom is organized internally. Conversation is the interface, knowledge is the foundation, and plugins provide capabilities. The brain is a participant, not a management interface.

Make conversation a natural way to explore, understand and work with knowledge. Keep Studio available for direct exploration and specialist work. A view is a way to see the same knowledge, not a separate application.

## Intended experience

An illustrative private conversation, starting without a Library handoff:

> **You:** What opportunities do we have coming up?
>
> **Rizom:** I found 12 open opportunities. Three have deadlines next month.
>
> **Upcoming opportunities** · List · Board · **Timeline** · Calendar · Map · Open in Library
>
> **You:** Only show me the ones relevant to River Voices.
>
> **Rizom:** Four are linked to River Voices. One doesn't have a deadline yet. Should I also look for related opportunities that aren't linked?
>
> **You:** Just the four. Put those on a map.
>
> **Rizom:** Two have recorded coordinates. The other two are listed below the map.
>
> **You:** Let's prepare an application for the first one.
>
> **Rizom:** Do you mean the first marker or the first opportunity in the list?
>
> **You:** The first marker.
>
> **Rizom:** I've drafted an application using the opportunity requirements and our project brief.
>
> **Application draft** · Editable canvas · Review · Save as document

No copied records, repeated setup or silent submission. A person can inspect the sources, correct an interpretation, change the view or stop at any point.

## Starting point and architecture

Studio already has plugin discovery, authorized selections, project membership, private selection references, shared representations, editable canvases and reviewed actions. Explicit Library handoffs support limited conversational view switching. The missing pieces are discovery from ordinary conversation, natural-language selections, reliable multi-turn references and cross-plugin composition.

Reuse the existing SDK, workspace registry, typed contracts, Studio controls and Chat turn boundaries. The language model interprets intent; the runtime validates what exists, what the caller may see and what can be executed. Plugin descriptions, model output and stored references never grant access.

| Contribution | Plugin responsibility                                                    | Examples                               |
| ------------ | ------------------------------------------------------------------------ | -------------------------------------- |
| Standard     | Describe knowledge, filters, relationships and supported representations | Opportunities, exhibitions, events     |
| Composed     | Combine authorized knowledge for a specific purpose                      | Project overview, opportunity agenda   |
| Specialized  | Supply purpose-built interactions and workflows                          | Publishing, Inbox, Rooms, integrations |

A plugin need not implement every level. Studio owns presentation, navigation, selection and focus. Plugins retain domain semantics, permissions, lifecycle rules, actions and confirmations. Do not invent a second framework or a new persistent entity for every view.

## Proposed phases

### 1. Capability discovery — medium complexity

Let the brain discover installed capabilities available to the current caller. Reuse existing workspace declarations and `lifecycle.libraryViews` before adding metadata. Describe what a provider knows, supported filters and relationships, available representations, proposed actions and approval requirements.

For example, an opportunity provider might describe funding and collaboration opportunities, filtering by status, deadline, place and project, and actions such as reviewing or preparing an application. Only offer operations the provider actually implements. Discoverability does not grant tool access.

**Exit:** installing or withdrawing a provider changes what the brain can offer without edits to Chat, central prompts or domain-specific routing.

### 2. Conversational knowledge selections — high complexity

Translate natural language into a structured selection that the runtime validates and the provider executes.

| Request                                      | Proposed interpretation                                                            |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| “Show me upcoming grants.”                   | Filter opportunities by kind and deadline, clarifying the time window when needed. |
| “What are we working on?”                    | Show accessible active projects, not an administrative report.                     |
| “Show me everything linked to River Voices.” | Resolve the exact project binding and authorized membership.                       |
| “Which decisions did we make last month?”    | Filter Memory by kind and date, retaining standing and sources.                    |
| “What am I responsible for?”                 | Resolve responsibilities for the signed-in person within authorized sources.       |

Distinguish exact filters from semantic relevance, explicit membership from related material, partial results from complete results, and missing information from zero matches. Ask when the intended project, audience or meaning is ambiguous. Authorize before filtering, counting or paging. Never infer totals from displayed rows or broaden an invalid scope.

**Exit:** equivalent Chat and Library selections return the same authorized records and totals.

### 3. Interactive conversational responses — medium complexity

Reuse Studio's List, Board, Calendar, Timeline, Map, project overview and document surfaces in Chat. Explore comparison and source collections where supported. Keep occurrence dates distinct from deadlines, and never invent coordinates or dates.

Responses should explain the selection, show scope and filters, identify missing or incomplete information, link to original records and offer alternative representations. Preserve context in **Open in Library** or the appropriate specialist workspace. Make interactive responses collapsible, responsive and keyboard accessible. Sometimes a short answer is better than a view.

**Exit:** a person can request a supported view in an ordinary conversation without opening Library first.

### 4. Conversational continuity — high complexity

Support “those”, “the first one”, “only the ones in Amsterdam”, “include last year”, “compare these two” and “go back to the previous selection”. Retain bounded, encrypted references to the active and previous selections, selected records, explicit ordering, project and representation. Bind them to the account and thread.

Distinguish a live selection from an earlier result. If records or ordering have changed, explain the difference or ask for clarification before resolving a reference. Recheck access on each turn and return to the tab. Expired, removed or forbidden contexts must never trigger a global search. Do not carry private context into a room.

**Exit:** follow-ups retain their meaning across filters, representations and navigation without leaking information between accounts, tabs, conversations or rooms.

### 5. Cross-plugin understanding — high complexity

For “Tell me what is happening with River Voices”, combine the accessible brief, decisions, explicitly available conversations, commitments, documents, opportunities and events. Respond with a concise explanation and inspectable evidence, not a dashboard. Label recorded facts, interpretations, conflicting evidence and uncertainty separately.

Other examples: “How has our thinking changed?”, “Which opportunities fit our projects?”, “What connects these documents?”, “What have we already tried?” and “Where do these decisions contradict each other?”

**Exit:** the brain can produce evidence-backed answers across multiple plugins without a bespoke integration for every combination. A missing source is reported as unavailable, not empty.

### 6. Reviewed conversational agency — high complexity

Move from understanding to doing when asked. Draft an application, turn decisions into a brief, prepare a meeting agenda, suggest a division of work, write an article or propose a calendar event.

1. Understand the request and gather authorized context.
2. Prepare an editable proposal with sources, intended audience and consequences.
3. Obtain explicit approval for consequential actions.
4. Revalidate permissions, source revisions and scope through the owning plugin.
5. Execute once and show the authoritative receipt. Preserve drafts and uncertain outcomes without automatic replay.

**Exit:** supported workflows can be completed conversationally with the same safeguards as their specialist workspaces.

## Boundaries

No new dashboard, parallel plugin framework, conversational database, autonomous task manager or automatic analysis of private room history. Do not hardcode domain integrations for each supported representation. No silent posting, publishing, reassignment, shared record creation or external execution. A source, correction or request to listen is not an instruction to create work.

## Validation and delivery

For each approved phase: failing behavior tests → implementation → hardening → integration → release → deployment → verification. Keep contributions independently reversible without removing existing routes, records or specialist capabilities.

- Compare admin, trusted and restricted access, private and shared contexts, revoked permissions, expired selections, hidden sources and missing plugins.
- Exercise ambiguous references, changed ordering, large datasets, partial results, interruptions, uncertain writes, drafts, history and approvals.
- Test two accounts, two tabs, room switching and no private-to-room transfer.
- Verify keyboard access, accessibility and responsive behavior at 320, 390, 768 and 1440 pixels in both Studio climates.
- Use the independent Exhibitions fixture to check discovery, opening dates, maps, project membership, conversational follow-ups and draft preparation. Withdraw and restore the provider while open; verify access is rechecked and source data retained.
- Verify published assets in signed-in fixtures. Record production observations separately from fixture results.

## Questions for review

1. When should the brain offer a view rather than answer in prose?
2. How should Chat distinguish explicitly linked records from a broader relevance search?
3. How should a person recognize that a live selection has changed since an earlier turn?
4. Which workflows should remain in a specialist workspace after the brain prepares a proposal?
