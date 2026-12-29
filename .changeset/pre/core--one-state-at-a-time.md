---
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/obsidian-plugin": patch
"@brains/neovim-plugin": patch
"@brains/comments": patch
"@brains/discussions": patch
"@brains/forms": patch
"@brains/quiz": patch
"@brains/newsletter": patch
"@brains/email-workflows": patch
"@brains/paperstage-intake": patch
"@brains/deploy-support": patch
"@rizom/ops": patch
"@rizom/brain": patch
---

What two people, or a person and the brain, do at the same moment no longer undoes one of the two.

- **Drive:** a folder the brain cannot store fails only for the person who made it; before, everybody's next request failed too. A new empty PDF or image is accepted and takes its content when that arrives.
- **Obsidian, Neovim and `brain vault`:** a note that was renamed and then edited stays one entry when the brain could not make the rename yet; before, the edit went up as a second entry. `brain vault` says it is retrying until everything was compared, also when a single file went up meanwhile.
- **Comments:** a suggestion you accept stays when somebody dismisses it at that moment.
- **Discussions:** one you dismiss stays dismissed when a refresh was running.
- **Forms:** a form stays open when the brain is restarted during its daily check.
- **Email replies:** a revision saved while the one before it is being sent stays a draft.
- **Paperstage:** declining the newsletter wins over a sign-up on its way, two redraws of one piece at once count one drawing, and a failed drawing is given back without the page being open.
- **Offboarding:** `brains-ops user:offboard` keeps an earlier final backup only when the server stayed off since. When it was started again, or Hetzner cannot tell, a new one is made before the server is deleted.
- **Moving to a backup volume:** a move that was killed just before its cleanup no longer leaves deploys locked; the next run releases the lock.
