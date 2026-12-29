---
"@rizom/brain": patch
---

Guest chat no longer has its own on/off switch: on a brain's site it is open exactly while the brain's budget, set in Studio under Brain → Spending, has money left and the guest profile is ready. The `/api/chat/guest/access` endpoint and the Guest chat tab's Turn on and Turn off actions are removed. The Guest chat tab now shows questions, screening, refusals and the usage record, says why guest chat is on or off, and points to Brain → Spending for what it spent. The Ask box and the public Ask door follow the budget, checked every minute, and a site build is requested when they change. A switch stored by an earlier release is ignored: a brain whose owner had switched guest chat off opens it again while a budget is set. Configured guest policies (`plugins.web-chat.guest`) are unchanged.
