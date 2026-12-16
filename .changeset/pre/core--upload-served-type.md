---
"@rizom/brain": patch
---

A file uploaded to a chat is now handed back by the brain only as what it was accepted as. A text upload is recorded as text whatever type came with it, and opens in the browser as plain text; images, PDFs and MP4s open as before; any other recorded type is offered as a download instead of being shown. Upload and site image responses also tell the browser not to guess a type, and an SVG image opened by its address no longer runs scripts.
