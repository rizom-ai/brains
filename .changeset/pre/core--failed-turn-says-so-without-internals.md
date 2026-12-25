---
"@rizom/brain": patch
"@brains/a2a": patch
"@brains/ai-evaluation": patch
"@brains/ai-service": patch
"@brains/chat": patch
"@brains/contracts": patch
---

When the brain fails to answer, the person who asked now reads one plain sentence that it could not answer and that the message can be sent again. Before, Discord, Slack, Matrix and MCP showed the error itself, which could name the model provider's account, and nothing was logged. The full error is now logged once with its conversation. Trusted peer brains no longer receive the text of an unexpected error either. An approved action that breaks off says that it is unknown whether it was done, instead of showing the error, and logs it. Evaluation reports still name the real error.
