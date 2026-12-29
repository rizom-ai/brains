---
"@brains/studio": patch
"@rizom/brain": patch
---

Studio keeps what you type in more cases:

- When a save succeeded but the saved entry could not be read back, the editor stayed on "Saving…" until you reloaded the page. Now you can keep typing, and Retry or the next save reads it back.
- Words typed while an entry was read again, for example after a publishing step or a change to who can read it, are no longer replaced.
- When a translation was refused, the next save of the entry no longer conflicts with your own save.
- When a delete was refused because an autosave landed first, the words typed in between stay.

Saving one image and picking another no longer writes the second image's title and alt text onto the first. "Keep mine" and "Use latest version" no longer ask their question later when the latest version could not be loaded. Connect in Drive works again after an app password could not be created. A page's action run from the command palette no longer closes a palette you opened since.

When a chat canvas changed on two devices and the other version cannot be opened, the canvas says so and still asks which to keep.

A chat canvas over 250,000 characters keeps saying it is too large to sync when a sync that was under way fails.
