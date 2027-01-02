---
id: A21
theme: Publishing and external presence
title: Images, covers, PDFs, carousels
canDo: Produce cover images, share images, printable PDFs, pamphlet PDFs whose text fills exactly their A4 pages, and PDF carousels on demand, with alt text written for them
feature: "`media` bundle + shared media renderer"
packages:
  - "@brains/image-plugin"
  - "@brains/document-plugin"
  - "@brains/media-renderer"
bundles: [media]
docs: [docs/entity-types-reference]
maturity: Production
# An admin can compare and remove unused older generated documents after a fresh check.
checkedAt: 0.2.0-alpha.1360 # Stored picture review: a generated image takes the next free name when a picture already has its own; what can be produced is unchanged. Rendered pictures review: a PDF shows pictures from elsewhere only from public https addresses; what can be produced is unchanged. Files of an entry review: a cover, social image or PDF is read only by someone who may read the entry it was made from; what can be produced is unchanged. Writing review: promotion replaces only the matching pending image at its original audience; generation is unchanged. Entity faults review: a file withdrawn from the public with its source is no longer marked failed; what can be produced is unchanged. Declared states review: a generation that never started or was refused is marked failed, and a finished image or PDF stays a draft when a later step fails; what can be produced is unchanged. Successful renders can retire unused earlier versions. Untouched, unused generation placeholders expire 30 days after failure. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
