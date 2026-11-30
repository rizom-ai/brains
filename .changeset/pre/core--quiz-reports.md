---
"@rizom/brain": patch
---

A quiz can have a report written from each result. Add a `report` block with your `instructions` to the quiz's form: your own method for the report, in your own words. Each time the quiz is taken, the brain writes a report from that result, in the language it was taken in, files it beside the result, and emails it to a taker who left an address, without your reading it first. A taker's reply reaches the address on your profile, and a result taken before the quiz had a report offers Send report in the Inbox. A result now keeps what every outcome scored, so a report can quote the numbers, and says where its report stands. The answers and results go to the brain's AI provider; the taker's name and email never do. How every report is written is the prompt `quiz:report`, editable under Prompts. A quiz without a `report` block behaves as before.
