---
"@rizom/brain": patch
"@brains/core": patch
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/stock-photo": patch
---

A picture, PDF, social image or translation is no longer readable by someone who cannot read the entry it belongs to. Until now an image fetched for a private note was public, with the note's title and the image's address. The PDF of a post stayed downloadable for the team after the post was made private, and so did a picture in a private note. An entry with an emoji in its id left its translations public.

Files now follow their entry wherever they are listed, searched, opened or downloaded, also those stored before this release. A file that belongs to several entries is readable by anyone who can read one of them. When the entry is made public again, its files are readable again. A group that an entry is kept for can read the pictures in it.

A picture that only a private entry shows is now hidden from everyone else, also when it was public in the image library. A file made from an entry that no longer exists is readable by Admins only.
