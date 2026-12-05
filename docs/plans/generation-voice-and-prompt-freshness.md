# Plan: Generation voice precedence and prompt freshness

Last updated: 2026-12-05

## Status

**In progress. Slices 1–3 shipped on 2026-10-16 and have been released since; slice 4, the yeehaa.io rollout, is what remains.** The yeehaa.io style-guide principles were added on 2026-10-16. Deleting the legacy prompt copies and regenerating are the rest of slice 4, all in yeehaa.io's content repository.

Trigger: on yeehaa.io, generated LinkedIn posts ignored the owner's style guide (one-sentence lines, engagement questions, takeaway structure) although the style guide asks for the opposite. The cause was not one bad prompt but how generation prompts were assembled and kept.

## Shipped baseline

- **Precedence and single inclusion.** When a style guide is present, `buildSystemPrompt` (`shell/core/src/datasources/ai-content-datasource.ts`) states that it governs voice, tone, wording and form, and that the instructions govern the task; on a conflict about voice or form the style guide wins. The template text is sent once.
- **Prompt freshness.** A prompt copy records the `defaultHash` of the default it was written from. At boot an untouched copy follows a changed default, an edited copy is kept, and a legacy copy without provenance is stamped when it equals the current default and kept untouched otherwise. Copies are materialized under the registry key generation reads, and `resolvePrompt` reads the entity on every call, so an edit applies without a restart.
- **Templates hold the task.** Every template that produces public prose attributed to the brain or anchor receives the voice facet and holds no voice, tone or form rules of its own; extraction and classification templates receive no style guide.

## Slice 4 — yeehaa.io rollout

- The 21 legacy prompt copies have no provenance, so the refresh rule keeps them. The content repository shows none was edited after import, so delete them and let the current defaults materialize with provenance. Remove the dead `prompt/about-highlights.md`, which was written under the wrong id and never read.
- Regenerate one LinkedIn post and one newsletter draft and review them against the style guide before publishing anything.

## Not in this plan

- **Knowledge search uses the whole template as its query.** `searchTerms` concatenates the resolved `basePrompt` (about 2k characters for LinkedIn) with the request, so retrieval is driven largely by template wording. This affects every knowledge-backed template and needs its own evaluation; it gets a separate plan.
- **SWOT and email-workflow prompts** resolve prompts but call the model directly, outside `buildSystemPrompt`. They contain no anchor-voice prose and are unaffected.
