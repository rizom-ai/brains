---
"@rizom/brain": patch
---

A quiz can have a report written from each result. Add a `report` block with your `instructions` to the quiz's form: your own method for the report, in your own words. Each time the quiz is taken, the brain writes a private report from that result, in the language it was taken in, and files it beside the result for you to edit. The answers and results go to the brain's AI provider; the taker's name and email never do. How every report is written is the prompt `quiz:report`, editable under Prompts. A quiz without a `report` block behaves as before.
