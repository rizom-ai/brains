---
id: A4
theme: Capture and retain what people know
title: Capture links and documents
canDo: Save an article, PDF, EPUB or file and have it described, indexed and searchable by its text
feature: "`link` capture + `document` / `image` entities with generation jobs"
packages:
  - "@brains/link"
  - "@brains/document-plugin"
  - "@brains/image-plugin"
bundles: [core, media]
docs: [docs/entity-types-reference]
maturity: Production
# Uploaded documents are not older generated copies or empty attempts.
checkedAt: 0.2.0-alpha.1323 # Files of an entry review: an image or document uploaded while writing an entry is read by that entry's readers; what can be captured is unchanged. Writing review: new image uploads use distinct records; document capture is unchanged. Entity faults review: a kept EPUB withdrawn with its book is no longer marked failed; what can be captured is unchanged. Declared states review: a link that could not be captured says failed, and one published during its capture stays published; what can be captured is unchanged. Uploads are not render versions and keep their extracted text. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
