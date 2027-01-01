---
"@brains/studio": patch
"@brains/agent-discovery": patch
"@brains/decks": patch
"@brains/form": patch
"@brains/guide": patch
"@brains/opportunity": patch
"@brains/playbooks": patch
---

Every type Studio offers under New can now be made there. A project could not be created from the Library: its form asked for a grouping it never explained and was then refused for its address. It now offers the brain's own project grouping and the values that grouping allows, and a second project for a value is refused at that value. Opportunities, playbooks, decks, guides and skills failed on save too, most of them with "Save not confirmed" or "Fix the highlighted fields first" while nothing was highlighted.

- The writing opens with the headings its type needs: a guide, a skill, a playbook, a method, a case study, and two slides for a deck. Templates in an Obsidian vault open the same way.
- What is refused in the writing is said in words, such as a playbook without a Finish section. A form whose file name has spaces or capitals is refused at its file name.
- An opportunity asks for no visibility, as it is always Restricted. It can still be kept for a group.
- Types the form cannot make have no New: links, references, agents, assessments, tasks, contact requests, quiz results, inbox messages and Paperstage claims.
- A new Paperstage piece no longer stores home, tutorial and featured as set while the form shows them empty.
