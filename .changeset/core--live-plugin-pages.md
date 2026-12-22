---
"@brains/studio": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A new Matrix device now appears on the Matrix page by itself. Before, the page had to be reloaded to show the emoji, while the request expires after minutes. The page asks again every three seconds while it is visible, and at once when you return to the tab. Studio now applies a plugin page's declared refresh wherever the page is drawn, on the Account too, and keeps refreshing when an answer brings nothing new.
