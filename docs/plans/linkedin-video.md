# Plan: Video in LinkedIn posts

## Status

Proposed 2026-12-11; the owner settled its three questions the same day (see Decisions). Phase 1 is in review; no video has been published to LinkedIn yet.

## Goal

A social post can carry a short video, and the brain publishes it to LinkedIn with the post, as it already does with an image or a PDF carousel. The owner keeps one flow: the post, its media and its publishing all live in the brain.

## Today

- A social post (`entities/social-media`) carries a cover image (`coverImageId`) or PDF documents (`documents[]`). The publisher (`plugins/content-pipeline`, `preparePublishContent`) reads their bytes and hands them to the provider as `PublishImageData` or `PublishMediaData` (`shared/contracts/src/publish-types.ts`: `document` or `image`).
- The LinkedIn client (`entities/social-media/src/lib/linkedin-client.ts`) uploads images through the v2 assets API and posts through UGC Posts; PDFs go through the versioned `/rest/documents` and `/rest/posts` APIs.
- Files live in the brain as entities with their bytes in asset rows: `image` (raster only) and `document` (PDF, EPUB). Both cap a file at 25 MB.
- An upload is recognized by its bytes (`shell/plugins/src/message-interface/upload-policy.ts`): PNG, JPEG, GIF, WebP and PDF. An MP4 is refused.

So there is no place for a video, no way to upload one, and no way to publish one.

## Design

### A video entity

A new entity type `video` (`entities/video`), shaped like `image`: the MP4's bytes in an asset row, with its title, filename, size, duration, and width and height beside them. A video is media to show, not a document to read, so it gets its own type rather than widening `document`. Search finds it by title and description, not by its bytes.

- Format: MP4 only (LinkedIn's one format), recognized by its `ftyp` box.
- Size: up to 50 MB; a 30 to 60 second feed video is typically 5 to 20 MB. Above that, the upload is refused with the limit named. The limit keeps three costs small: the database and its backups grow by each video, and the brain mirrors its files into its content repo, where GitHub warns on files over 50 MB and refuses them over 100 MB.
- Length: 3 seconds to 10 minutes, read from the file. Outside that range, the upload is refused, since LinkedIn refuses it anyway.

### Getting a video in

The same path as an image or a PDF: a file attached to a chat conversation (a chat interface or Studio's chat), saved with `system_create` and the `preserve` transform, which picks the entity type from the media type. The upload policy learns `video/mp4`, and the save handler maps it to `video`. MCP has no upload path, so a video cannot come in over MCP. Chat uploads take an MP4 up to 50 MB; other files stay at 5 MB. A video mirrored to the brain's files comes back from them up to the same 50 MB: the type declares it as its `assetMaxBytes`, above the 25 MB other asset types import at.

### The post carries it

The social post gets `videoId`, beside `coverImageId` and `documents[]`. Only one kind of media goes out per post. When more than one is set, a video wins over documents, and documents over an image, and the post's editor says which one will go out. A new stable public type, `PublishVideoData` (`{ type: "video", mimeType: "video/mp4", sizeBytes, filename, title?, open }`), reaches the provider as a fifth, optional `publish` argument, `videoData`; `PublishMediaData` and `documentData` stay as they were, so providers written against them keep compiling. `open` streams the bytes from the asset store (`openAsset`, 1 MB chunks) instead of holding the whole file in memory.

### Publishing to LinkedIn

The client uses LinkedIn's Videos API and Posts API (`/rest`, the same `Linkedin-Version` as documents, scope `w_member_social`, which the brain already has):

1. `POST /rest/videos?action=initializeUpload` with the owner and `fileSizeBytes`. LinkedIn returns the video URN, an upload token and one upload URL per 4 MB part.
2. `PUT` each part to its URL, in order, keeping each response's `etag`. Parts are gathered from the stream, so at most one 4 MB part is in memory at a time.
   - A part that fails is tried again up to twice; then publishing fails.
3. `POST /rest/videos?action=finalizeUpload` with the video URN, the token and the ETags in order.
4. Poll `GET /rest/videos/{urn}` every 5 seconds until `status` is `AVAILABLE`.
   - `PROCESSING_FAILED`: publishing fails with LinkedIn's `processingFailureReason`.
   - Not available after 5 minutes: publishing fails as timed out. The post stays unpublished, so the owner can publish again.
5. `POST /rest/posts` with the commentary and `content.media.id` set to the video URN, and the video's title as `content.media.title`.

The video is the post, so any failure fails the publish, with no text-only fallback, as for PDFs. A failed publish leaves at most an orphaned video in LinkedIn's media library, which no one sees.

### Studio

The Library shows a video with a player (the Library takes no uploads today; a video comes in through chat). The post's editor gets a video picker beside the cover image and documents, and its preview plays the video.

## Phases

1. **Walking skeleton.** The `video` entity, MP4 uploads in chat, `videoId` on a post, and LinkedIn video publishing. Unit tests cover the upload steps and each failure branch against a fake LinkedIn. The first real publish is the owner's own post, after a yes from the owner.
2. **Studio.** A video in the Library with a player, the video picker and preview in the post editor.

### Later

- **Video on the site.** A page or post on the brain's site can embed a video, played from the brain with a poster frame, at the public visibility of its entry. It needs its own design for serving large files (ranged requests, caching) before it is built.

## Decisions

1. **Its own type:** a new `video` entity, rather than letting `document` hold MP4s. Settled 2026-12-11: its own type.
2. **Size limit:** 50 MB a video, stored in the brain's database and mirrored to its content repo like images and PDFs. Settled 2026-12-11: 50 MB, with the upload to LinkedIn streamed in parts.
3. **Scope:** LinkedIn only for now. Settled 2026-12-11: LinkedIn only; video on the site comes later (see Phases).
