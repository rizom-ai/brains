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

When playbooks are enabled, each of these capabilities adds an admin guide. Ask for a review by name or describe the decision you need help with. Requests for a list, count, fact or explanation don't request a review. You can also use the exact ID:

| Capability    | Ask in chat                                       | Explicit start                       |
| ------------- | ------------------------------------------------- | ------------------------------------ |
| Unified Inbox | I have ten minutes. What deserves my attention?   | `Start playbook inbox-review.`       |
| Opportunities | Which opportunities are worth pursuing this week? | `Start playbook opportunity-review.` |
| Tasks         | Are we going to deliver what we promised?         | `Start playbook board-review.`       |

The reviews use live records. Give a constraint or correct the first suggestion to shape the plan. Before a reply is sent, the brain checks that it delivers the review you asked for and rewrites it once if a recommendation is missing. Only the saved reply can complete the review. Ask “Is the review finished?” to check the recorded result. Finishing a review means the plan was delivered in chat, not that items were cleared, opportunities pursued or cards moved. Ask for those actions separately; normal permissions and approvals apply.

Task and Inbox reviews check each blocker against related completed cards and their notes. When you open a blocker, the Board can point to completed cards with notes from the same source. That's a lead, not proof that the work is unblocked.

Moving a card to Done leaves its description intact. For example, if the team finished confirming step-free access, the old description saying “waiting for the venue” isn't a reason to chase access again. It still takes a separate confirmation to know which room number to print on the posters.

You can interrupt a review. Ask “Who owns that card?” or “Where were we?” without asking for a recommendation. To pick up where you left off, try “Finish the review. What's still blocking us?” That asks for a recommendation about the remaining work, not a change to the cards. The completion check considers the request that prompted the answer and what the assistant said just before it. A short answer to its question, such as “Two hours”, can finish the review; advice about a separate task doesn't count toward it.

If several reviews are open, name the one to continue: “Finish the task review first.” A successful start identifies the review for that turn. Otherwise a named lookup can identify it, but checking progress alone never completes it. If the target is ambiguous, neither review gets the answer.

A paused review can wait beside another guide in the same chat. A saved record counts for the guide whose current step asks for it. If two guides wait for the same kind of record, it counts for neither: close one of them first.

Start a review in a private chat. In a shared chat or a channel below admin level it refuses and says so, because its answer uses records that not everyone there may see.

A follow-up question doesn't reopen a completed review. Ask “Run the task review again” for a fresh look at live records. Chat checks the current request before repeating a review; asking to finish the existing one isn't a request to start over. A plain “Yes” to the assistant's offer to run it again is. In the same conversation, `playbook_manage` returns a `completedReview` summary on a plain `start`; to deliberately repeat it, pass `completedReview.id` as `repeatAfter` with `action: start` and the same `playbookId`.

On a fresh review in the same conversation, ask “What's changed since last time?” The comparison uses the last completed run of that review, not its recommendations. A repeat you closed before it finished doesn't replace it. It covers up to 12 tasks (including the Inbox’s Blocked tasks) or opportunities opened in the answer that finished the review. It checks status, dates and changes to card owners or notes. The assistant still reads the live records for the details. A missing item isn't proof of completion.

Only an exact read matching the saved revision can establish a baseline. The run keeps status and dates, with fingerprints rather than names or note text for change detection. `sinceLastReview` on a fresh start includes only records still available to the caller. Earlier runs without this evidence can't establish a comparison. Other conversations, unrelated guides and ordinary status requests don't receive it.

For example, after a review:

- “Add a note to the room card: Call the venue after lunch.” The Inbox item and the task are the same work. Explaining a move doesn't ask for a note.
- “Pass on this grant. Poor strategic fit.” Give the reason you want kept with the decision.
- “Assign that card to me and make it due Thursday.” Check the proposed owner and date together before approving. If the card has changed, review the latest version first.

Before chat appends a note to a task, the configured model separately checks the current message for an explicit request. Of the chat, this check receives only what the assistant said just before, so “Yes” to its offer counts. It receives no attachments. If it can't verify a request, it leaves the note unsaved. It doesn't replace permissions or batch approval.

These are ordinary Markdown playbooks, not scheduled jobs. After startup content is imported, missing guides are added. To customize one, edit its stored `playbook/<id>.md` file. A guide you edited is never overwritten, and no stored guide is removed when capabilities change. See [Updates to bundled guides](#updates-to-bundled-guides).

A run follows the guide as it was when the run began. If you edit the guide while a run is open, that run can no longer finish. Its status says the guide changed; start the guide again to replace the run.

## Following a run

In an admin conversation, Studio shows the current step above the composer. Expand it to see the steps, skip an optional step, or exit without undoing saved work. Discord, Slack and Matrix show a short line when the step changes instead. Say “skip” on an optional step, “exit the playbook” to end the guide, or ask for its status.

Progress belongs to the conversation, not the person across platforms. Only people in a guide's `audience` can follow it there: when others can read a chat, an admin guide neither shows up in its answers nor moves on, until the chat is private again. Linear guides count tasks, not the closing message. Branching guides show the path taken and the current task rather than guessing a total.

## How a step ends

- **A write:** use one bullet, such as `Created: note or link`, `Updated: anchor-profile`, or `Saved: post/intro`. `Saved` accepts creation or update. Use `type/id` to require a specific record; a type alone accepts any ID. Only a matching write recorded in this step counts. A proposed change isn't a write. The model doesn't decide whether it happened.
- **An outcome in words:** list what the reply must show under `Done when:`. The check uses the reply, what that turn retrieved and excerpts of items saved earlier in the run and read back. Advice above the list guides the conversation but is not a completion requirement. The step advances automatically when the reply meets the list. A sentence like “The note was saved” is prose, not a write rule.
- **A write with a specific outcome:** put a single write rule first, then describe what that one record must show. The write is mandatory. Only its saved content and visibility are checked against the remaining bullets, not earlier notes or the assistant's claims. A failed check leaves the guide open without undoing the save. Use `Saved:` if a later correction should count.
- **An optional step:** put `This step is optional.` on its own line before `Done when:`. Still provide a completion condition. The user can explicitly skip instead.

`Say:` gives exact wording, useful for the opening question. Other paragraphs before `Done when:` guide the assistant. Use the final section for closing words, not more tasks. To branch, use the more detailed `## Steps` format with `###` headings and `Choices:`.

A reply can satisfy the first step in the same turn that starts the run. The host must link that start to the exact run. A reply that moves the run to another step cannot also prove that next step.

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

The guide choice belongs to that approval and that visit to the step. It cannot finish a later step or a restarted guide. In messaging chat, “yes for guide” selects the guide choice. When several approvals are pending, include the ID shown on the card: “yes for guide <approval-id>”. If two open guides could take the same record, no guide choice is offered. A client without this choice can save but cannot satisfy a verified write. A simple one-bullet write condition still works without a guide choice or a model call.

Only the submitted record's content and visibility go to the configured judge. A missing snapshot or one over 8,000 characters leaves the step open. Describe observable facts: the person chooses which meeting, and the check evaluates what the note contains.

## Updates to bundled guides

A brain gets each bundled guide when it has no playbook with that id. When it starts with a newer version of the package, it checks each guide it already has:

- **Nobody edited it:** the guide becomes the new version. Who may see it stays the same.
- **Someone edited it:** it stays as it is. To adopt the new version, compare it with the file in `content/playbook/` and update the stored guide yourself.
- **Someone is partway through it:** the update waits for a later start. A run left for a week no longer holds it back.

"Nobody edited it" means that the stored guide still says what a shipped version said, whatever its layout. The fingerprints of those versions are in `content/shipped-guides.json` of the playbooks and onboarding packages. When you change a bundled guide, a test fails and shows the fingerprint to add at the end of its list. Keep the earlier ones.
