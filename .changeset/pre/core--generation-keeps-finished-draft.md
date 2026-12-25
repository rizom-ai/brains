---
"@rizom/brain": patch
---

A finished generated draft stays finished. When a step after the text was saved failed (writing a link, removing the notes it was written from, queueing its cover image), the draft was relabeled "failed", and retrying generated over it. The job now reports "Saved …, but a step after it failed", the draft keeps its text and status, and the retry runs only the steps that are left. A note the draft was written from that could not be removed is tried again on each retry, and the job keeps failing with its name until it is gone.

A generation that runs again after its worker stopped finishes from the text it already saved, so an edit made in between is kept. A placeholder someone wrote in or finished themselves while it waited to be generated is no longer written over: the job fails and says so.
