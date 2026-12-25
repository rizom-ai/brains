---
"@brains/studio": patch
"@brains/core": patch
"@brains/note": patch
"@brains/opportunity": patch
"@brains/refined-note": patch
"@brains/contracts": patch
"@brains/sdk": patch
"@brains/document-plugin": patch
"@brains/image-plugin": patch
"@brains/document": patch
"@brains/plugins": patch
"@brains/entity-service": patch
"@brains/conversation-service": patch
---

Admins can review earlier renders, failed placeholders and superseded records in Studio → Brain → Operations → Cleanup. The list is read-only.

The brain removes unused generation placeholders 30 days after failure, only when it can verify they were never edited. Older unverified failures, uploads and finished work whose publication failed stay in place.

Refine keeps the original notes as history. Existing links still work, and Studio links to the refined note when it can. Search and agent listings omit superseded entries and frozen applications unless you ask for history.

Local notes and refined notes linked as applications are read-only while their opportunity is submitted, won or lost. Make a copy for revisions. References to other brains are unaffected.

After a successful render, the brain removes unused older versions of the same attachment. Files referenced in saved entries or chat, shared directly, or kept under a fixed name stay in place. Rendering does not change a published post's attachments.
