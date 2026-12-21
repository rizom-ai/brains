---
"@rizom/brain": patch
"@brains/content-pipeline": patch
---

A post scheduled for a later time no longer publishes at once when the brain loses its queue records, as when it is rebuilt from its content repo or loses its runtime state. The brain cannot tell when such a post was meant to go out, so on startup it now marks it failed with a note that its place in the queue and any scheduled time were lost. It shows under failures in Publishing, where Retry queues it again and a time can be set once more.
