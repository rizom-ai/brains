# @brains/video

The `video` entity type: short MP4 videos that social posts go out with.

- A video comes in as a chat upload, saved with `system_create` and the `preserve` transform.
- It is kept up to 50 MB and 3 seconds to 10 minutes long, LinkedIn's limits; its length and frame size are read from the file (`src/mp4.ts`), and anything else is refused with the limit named.
- Its bytes live in an asset row; the record holds the title, filename, size, length, and width and height.
- A social post names it with `videoId`; the content pipeline streams it to the provider as `PublishVideoData`.

The capability `video` is in the `publishing` bundle, beside `social-media`.
