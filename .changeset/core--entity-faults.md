---
"@brains/topics": patch
"@brains/assessment": patch
"@brains/wishlist": patch
"@brains/series": patch
"@brains/document-plugin": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

Close faults in topics, series, wishes, the SWOT widget, and kept EPUBs. A topic renamed to a name that was once merged away counts its entries again, and a source that failed under an older topic prompt is tried again under the new one. The SWOT widget says **Generating** only while one is being written, and otherwise says that there is none, that writing it failed, or that it is switched off. Everyone who asks for the same wish at the same moment is counted. A series renamed one post at a time keeps its description, cover, and visibility. A book's EPUB that was withdrawn with its book is no longer marked failed. An EPUB that was finished after its book was hidden or deleted is withdrawn or removed as well, also when the brain was not running at that moment. A drawn piece's drawings in other styles go with it when it is deleted.

A `create` route that answers `update` can name the `expectedContentHash` it worked from: when the record has changed since, the route is asked again and nothing is overwritten.
