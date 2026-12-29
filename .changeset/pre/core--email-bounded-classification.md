---
"@rizom/brain": patch
---

Email triage now sends the model a bounded version of each email. It reads the plain-text part, or the HTML turned into text when a message has no plain text, and only the first 12,000 characters of it; very long subjects, recipient lists and headers are shortened too. A large marketing email therefore costs about as much to sort as a short letter, and no longer fails because it is too big for the model, which used to file it as "Unclassified email". When an email is cut, the model is told so.
