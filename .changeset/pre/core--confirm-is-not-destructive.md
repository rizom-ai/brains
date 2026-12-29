---
"@brains/plugins": minor
"@brains/operator-view-react": minor
"@brains/admin": minor
"@brains/action-board": minor
"@rizom/brain": minor
---

An action that asks for confirmation is no longer drawn as a danger button for that reason alone. A workspace action, or one control of it, declares `destructive: true` when it deletes, cancels or revokes something, and only that draws the red button. "Publish site" and "Publish now" are primary again. Deleting a person, cancelling an invitation, revoking passkeys or sessions, detaching a channel, unlinking a peer, dropping an action item and suspending a person are red. Reactivating a person is not.
