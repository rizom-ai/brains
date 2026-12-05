# Prompt Plugin

`@brains/prompt` keeps a brain's generation prompts as editable `prompt` entities, materialized from each template's default under the registry key generation reads (its `target`, such as `social-media:linkedin`).

## Freshness

A prompt copy records the `defaultHash` of the default it was written from. At boot an untouched copy follows a changed default, an edited copy is kept, and a legacy copy without a `defaultHash` is stamped when it equals the current default and kept untouched otherwise. `resolvePrompt` reads the entity on every call, so an edit applies without a restart.

## Voice

When the brain has a style guide, `buildSystemPrompt` states that it governs voice, tone, wording and form while the prompt governs the task; on a conflict about voice or form the style guide wins. Templates that write public prose for the brain or its anchor hold no voice rules of their own, and extraction and classification templates receive no style guide.
