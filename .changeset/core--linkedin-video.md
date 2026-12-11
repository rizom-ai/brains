---
"@rizom/brain": patch
---

A LinkedIn post can go out with a short video. Attach an MP4 in chat and save it: it is kept as a new `video` entry, up to 50 MB and 3 seconds to 10 minutes long, with its length and frame size read from the file. A social post names it with `videoId`, and the video then goes out instead of the post's documents or cover image. Publishing uploads the video to LinkedIn in 4 MB parts, waits up to five minutes for LinkedIn to process it, then posts it; if any step fails, the publish fails and the post stays unpublished. Chat uploads now take MP4 files up to 50 MB (other files stay at 5 MB), and a saved video opens from its chat link. A video mirrored to the brain's files comes back from them up to its 50 MB. Publish providers receive the video as a new optional fifth argument, `PublishVideoData`, and an asset-backed entity type can declare `assetMaxBytes` to have its files imported up to a larger size than the default.
