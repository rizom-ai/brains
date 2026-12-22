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

## Built-in reviews

When playbooks are enabled, each of these capabilities adds an admin guide. Ask for the review by name, for example, “Start an inbox review. I have ten minutes. What needs my attention?” Asking how a review works or how many items are open doesn't request a run. You can also use the exact ID:

| Capability    | Start a review                       | Result                                                                    |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Unified Inbox | `Start playbook inbox-review.`       | What needs attention today, a first move and what can wait.               |
| Opportunities | `Start playbook opportunity-review.` | A candidate worth discussing, the trade-off and a recommended next move.  |
| Action Board  | `Start playbook board-review.`       | A priority for the week, the blocker, who can act and when to check back. |

The reviews use live records. Give a constraint or correct the first suggestion to shape the plan. Finishing a review means the plan was delivered in chat, not that items were cleared, opportunities pursued or cards moved. Ask for those actions separately; normal permissions and approvals apply.

These are ordinary Markdown playbooks, not scheduled jobs. After startup content is imported, only missing guides are seeded. To customize one, edit its stored `playbook/<id>.md` file. A stored guide is never overwritten or removed when capabilities change.

## Following a run

In an admin conversation, Studio shows the current step above the composer. Expand it to see the steps, skip an optional step, or exit without undoing saved work. Discord, Slack and Matrix show a short line when the step changes instead. Say “skip” on an optional step, “exit the playbook” to end the guide, or ask for its status.

Progress belongs to the conversation, not the person across platforms. Linear guides count tasks, not the closing message. Branching guides show the path taken and the current task rather than guessing a total.

## How a step ends

- **A write:** use one bullet, such as `Created: note or link`, `Updated: anchor-profile`, or `Saved: post/intro`. `Saved` accepts creation or update. Use `type/id` to require a specific record; a type alone accepts any ID. Only a matching write recorded in this step counts. A proposed change isn't a write. The model doesn't decide whether it happened.
- **An outcome in words:** list what the reply must show under `Done when:`. The check uses the reply, what that turn retrieved and excerpts of items saved earlier in the run and read back. Advice above the list guides the conversation but is not a completion requirement. The step advances automatically when the reply meets the list. A sentence like “The note was saved” is prose, not a write rule.
- **A write with a specific outcome:** put a single write rule first, then describe what that one record must show. The write is mandatory. Only its saved content and visibility are checked against the remaining bullets, not earlier notes or the assistant's claims. A failed check leaves the guide open without undoing the save. Use `Saved:` if a later correction should count.
- **An optional step:** put `This step is optional.` on its own line before `Done when:`. Still provide a completion condition. The user can explicitly skip instead.

`Say:` gives exact wording, useful for the opening question. Other paragraphs before `Done when:` guide the assistant. Use the final section for closing words, not more tasks. To branch, use the more detailed `## Steps` format with `###` headings and `Choices:`.

The reply check doesn't see the whole conversation. If the outcome calls for a case against someone's preferred option, ask the assistant to name that preference as it makes the counterargument. Otherwise a reader of the reply alone may not know which side is the alternative.

The compiler (`parsePlaybookBody`) produces the same states and transitions as the structured format. It validates syntax and transitions, not whether a given brain has each named entity type installed. Inspect the returned `states` to review proofs and skip targets before enabling a guide.

For example, a gardening note saved during a meeting discussion should not finish the handoff:

```markdown
Done when:

- Saved: note
- The note records a meeting decision and an action with an owner and a due date.
```

In admin chat, matching create and update proposals offer one decision:

- **Save only** is the default. It saves without submitting the record to the judge. Use it for a detour, even minutes from a different meeting. A plain “yes” or batch approval also saves only.
- **Save for “Meeting handoff”** saves the record and checks it for this step. The button names the active guide. If the check fails, the record stays saved and the guide stays open.
- **Cancel** makes no change.

The guide choice belongs to that approval and that visit to the step. It cannot finish a later step or a restarted guide. In messaging chat, “yes for guide” selects the guide choice. When several approvals are pending, include the ID shown on the card: “yes for guide <approval-id>”. A client without this choice can save but cannot satisfy a verified write. A simple one-bullet write condition still works without a guide choice or a model call.

Only the submitted record's content and visibility go to the configured judge. A missing snapshot or one over 8,000 characters leaves the step open. Describe observable facts: the person chooses which meeting, and the check evaluates what the note contains.

The bundled onboarding guide is seeded only when no `onboarding` playbook exists. To adopt a newer version in an existing brain, review the diff against `plugins/onboarding/content/playbook/onboarding.md`, finish active runs, and update the stored document deliberately.
