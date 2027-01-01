---
"@rizom/brain": patch
"@brains/core": patch
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/image-plugin": patch
"@brains/plugins": patch
"@brains/stock-photo": patch
"@brains/studio": patch
---

A picture, PDF, social image or translation that came from an entry is no longer readable by someone who cannot read the entry. Until now an image fetched for a private note was public, with the note's title and the image's address. The PDF of a post stayed downloadable for the team after the post was made private, and so did a picture uploaded into a private note. An entry with an emoji in its id left its translations public.

These files now follow their entry wherever they are listed, searched, opened or downloaded. A file that came from several entries is readable by anyone who can read one of them. When the entry is made public again, its files are readable again. A group that an entry is kept for can read them too.

A file of its own, such as a library picture, a logo or a profile picture, keeps its own audience whichever entries show it. A file made from an entry that no longer exists is readable by Admins only.

PDFs, social images, generated pictures and most fetched images from before this release follow their entry too. Pictures uploaded into an entry and stock photos from before this release keep the audience they have, because the brain did not record where they came from. An Admin can find them in Studio under Library → Images, with the Visibility filter on Public.
