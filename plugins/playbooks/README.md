# Writing a playbook

Start with a result someone wants. Put the purpose above the first step and use a `##` heading for each step. The last heading is `## Finish`.

```markdown
---
title: From thought to outline
audience: admin
---

Help someone turn one rough thought into an outline.

## Capture a thought

Say: What's one idea you'd like to explore?

Keep the original wording. Ask before saving it as a note.

Done when:

- Created: note

## Shape an outline

Retrieve the note and turn it into three talking points in chat.

Done when:

- The reply gives three distinct talking points based on the saved idea.

## Finish

Your note is saved. Ask me to find it again whenever you want to keep writing.
```

Save this as `playbook/from-thought-to-outline.md` in the brain's content directory. Once imported, ask `Start playbook from-thought-to-outline.` in an admin chat.

## Following a run

In an admin conversation, Studio shows the current step above the composer. Expand it to see the steps, skip an optional step, or exit without undoing saved work. Discord, Slack and Matrix show a short line when the step changes instead. Say “skip” on an optional step, “exit the playbook” to end the guide, or ask for its status.

Progress belongs to the conversation, not the person across platforms. Linear guides count tasks, not the closing message. Branching guides show the path taken and the current task rather than guessing a total.

## How a step ends

- **A write:** use one bullet, such as `Created: note or link`, `Updated: anchor-profile`, or `Saved: post/intro`. `Saved` accepts creation or update. Use `type/id` to require a specific record; a type alone accepts any ID. Only a matching write recorded in this step counts. A proposed change isn't a write. The model doesn't decide whether it happened.
- **An outcome in words:** describe what a good result looks like. A model checks the saved reply and runtime evidence against the list. A sentence like “The note was saved” is prose, not a write rule. Keep write and semantic requirements in separate steps.
- **An optional step:** put `This step is optional.` on its own line before `Done when:`. Still provide a completion condition. The user can explicitly skip instead.

`Say:` gives exact wording, useful for the opening question. Other paragraphs before `Done when:` guide the assistant. Use the final section for closing words, not more tasks. To branch, use the more detailed `## Steps` format with `###` headings and `Choices:`.

The compiler (`parsePlaybookBody`) produces the same states and transitions as the structured format. It validates syntax and transitions, not whether a given brain has each named entity type installed. Inspect the returned `states` to review proofs and skip targets before enabling a guide.

The bundled onboarding guide is seeded only when no `onboarding` playbook exists. To adopt a newer version in an existing brain, review the diff against `plugins/onboarding/content/playbook/onboarding.md`, finish active runs, and update the stored document deliberately.
