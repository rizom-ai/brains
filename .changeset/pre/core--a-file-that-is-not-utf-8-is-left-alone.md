---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A Markdown or YAML file that is not saved as UTF-8 is now left alone. Older Windows programs write such files. Before, the brain imported one with damaged letters ("Caf? na?ve"), or cut it off at the first unreadable character, and the next edit wrote that over the original in the folder and in the repository.

The file now keeps every byte. It is not imported and not written over, and **Settings → Sync** names it and says what to do. Save it as UTF-8 and it is imported. Other files sync as usual.
