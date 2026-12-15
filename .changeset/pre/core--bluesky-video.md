---
"@rizom/brain": patch
---

Bluesky posts go out with a video. A social post for Bluesky that names a `videoId` is uploaded through Bluesky's video service as the account, processed, and posted with the video embedded: the post's title as alt text, the video's frame size as its aspect ratio, and its links still clickable, without a link card. Bluesky takes videos of up to 300 MB and 10 minutes; a longer or larger one fails the publish before anything is sent. Videos can now be kept as MOV or WebM as well as MP4; LinkedIn still takes MP4 only and refuses the others with that reason.
