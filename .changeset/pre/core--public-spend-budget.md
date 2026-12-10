---
"@rizom/brain": patch
---

A brain has one budget for the model calls it makes for other people, set in Studio under Brain → Spending: a monthly budget and an optional daily ceiling, with what each feature spent this month and today. With no budget set, paid calls for others are refused and the dashboard says so. Features reserve their worst-case cost before a call and settle the measured cost after, through the new `spend:reserve`, `spend:settle` and `spend:status` contracts. Public Ask and the Paperstage editor move onto it in the next releases.
