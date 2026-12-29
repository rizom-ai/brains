---
"@brains/site-engine": patch
"@brains/site-builder-plugin": patch
"@brains/paperstage": patch
"@brains/paperstage-format": patch
---

Serve a Paperstage talk's pictures as optimized WebP files instead of PNG originals or inline base64. A section's data can name an image as `entity://image/<id>`; the site build prepares it as it prepares the page and puts its largest WebP in its place. The optimizer now keeps a variant at the source's own width, so the largest loses nothing. A one-ink stage's pictures come inked from the intake plugin's picture route, and a talk's page asks for its opening screen's pictures first.
