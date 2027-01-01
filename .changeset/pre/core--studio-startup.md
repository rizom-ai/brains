---
"@brains/studio": patch
"@brains/contracts": patch
"@brains/entity-service": patch
---

Studio opens Home with less JavaScript. Library, workspace views and the editor load when opened. The browser and the entity service share grouping validation without pulling server dependencies into Studio. A failed panel download offers a reload with a warning about unsaved edits.
