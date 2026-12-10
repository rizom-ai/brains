---
"@rizom/brain": patch
---

A page that shows the Ask box can offer questions to start from: clicking one puts it in the box and opens it, and the visitor still sends it. A brain's Ask copy (title, introduction, suggested questions and the heading over its FAQs) is now readable by a site through the `@brains/ask-content:content` data source, and `@rizom/site` exports `AskBox` and `AskQuestions` so any site package can present the box.
