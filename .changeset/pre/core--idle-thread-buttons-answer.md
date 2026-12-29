---
"@rizom/brain": patch
"@brains/chat": patch
---

In Discord, Slack and Matrix, a suggested action or approval button now always answers in the thread it is in. Before, a click in a thread that was idle for over an hour ran the action and posted nothing, and so did an approval clicked after a restart. The end of a background job is now also reported in such a thread. After a restart the job's file is still not sent there. When more people can read the thread than when the job was asked for, it now says that the job ended and keeps the result and the file back; before, the file could still be sent.
