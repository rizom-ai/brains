---
"@brains/ai-service": patch
---

Give local models clearer examples of when to look up a saved detail in the user's language and when to draft a message in chat without taking action. After a search returns records, remind the model to distinguish saved facts from plausible alternatives. Reduce unrelated fallback citations when the search, answer and leading result share a distinctive word partway through a title. Explicitly linked, named and quoted sources still take precedence.
