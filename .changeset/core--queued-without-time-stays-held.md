---
"@rizom/brain": patch
"@brains/content-pipeline": patch
---

A post scheduled for a later time no longer publishes at once when the brain loses its queue records, as when it is rebuilt from its content repo or loses its runtime state. The brain cannot tell when such a post was meant to go out, so on startup it marks it failed with a note that its place in the queue and any scheduled time were lost. It shows under failures in Publishing, where Retry queues it again and a time can be set once more.

An entry set to queued while the brain runs, by an edit, a form, its file or a generation, now joins the queue at once and publishes in turn, instead of waiting for the next restart. A new entry that arrives already queued, such as a new file with `status: queued`, is shown as failed with the same note, because it cannot be told from a rebuilt brain's entry.
