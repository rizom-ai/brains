import { describe, expect, it } from "bun:test";
import { assetRefSchema } from "@brains/entity-service";
import { createPluginHarness } from "@brains/plugins/test";
import type { DeclaredEntityTypePlugin } from "@brains/plugins/test";
import { createTempDir } from "@brains/test-utils";
import { VIDEO_MAX_BYTES } from "../src";
import { mp4 } from "./mp4-fixture";
import { webm } from "./webm-fixture";
import { videoPlugin } from "./video-plugin";

async function uploadAndKeep(
  bytes: Uint8Array,
  filename = "Launch Day.mp4",
  mediaType = "video/mp4",
): Promise<{
  result: unknown;
  harness: ReturnType<typeof createPluginHarness<DeclaredEntityTypePlugin>>;
}> {
  const harness = createPluginHarness<DeclaredEntityTypePlugin>({
    dataDir: await createTempDir("test-video-upload-"),
  });
  await harness.installPlugin(videoPlugin());
  const record = await harness
    .getMockShell()
    .getRuntimeUploadRegistry()
    .scoped({
      namespace: "upload",
      refKind: "upload",
      routePath: "/api/chat/uploads",
      createId: () => "upload-00000000-0000-4000-8000-000000000201",
    })
    .save({ filename, mediaType, content: Buffer.from(bytes) });
  const registration = harness
    .getEntityRegistry()
    .getUploadSaveHandler(mediaType);
  if (!registration) throw new Error(`no handler keeps ${mediaType} uploads`);
  const result = await registration.handler(
    { visibility: "shared", upload: { kind: "upload", id: record.ref.id } },
    { interfaceType: "web-chat", actor: { kind: "user", userId: "operator" } },
  );
  return { result, harness };
}

describe("the video entity", () => {
  it("keeps MP4, QuickTime and WebM uploads of up to 50 MB as videos", async () => {
    const harness = createPluginHarness<DeclaredEntityTypePlugin>();
    await harness.installPlugin(videoPlugin());
    for (const mediaType of ["video/mp4", "video/quicktime", "video/webm"]) {
      const registration = harness
        .getEntityRegistry()
        .getUploadSaveHandler(mediaType);
      expect(registration?.entityType).toBe("video");
      expect(registration?.maxBytes).toBe(50 * 1024 * 1024);
    }
  });

  it("keeps an uploaded WebM as what its bytes say it is", async () => {
    const bytes = webm({ durationSeconds: 14, width: 720, height: 720 });
    const { result, harness } = await uploadAndKeep(
      bytes,
      "Clip.webm",
      "video/webm",
    );
    expect(result).toMatchObject({
      success: true,
      data: { entityId: "clip", attachment: { mediaType: "video/webm" } },
    });
    const entity = await harness.getEntityService().getEntity({
      entityType: "video",
      id: "clip",
      visibilityScope: "shared",
    });
    expect(entity?.metadata).toMatchObject({
      mimeType: "video/webm",
      sizeBytes: bytes.byteLength,
      durationSeconds: 14,
      width: 720,
      height: 720,
    });
  });

  it("keeps an uploaded MP4 with its length and frame size, read from the file", async () => {
    const bytes = mp4({ durationSeconds: 31, width: 1080, height: 1920 });
    const { result, harness } = await uploadAndKeep(bytes);

    expect(result).toEqual({
      success: true,
      data: {
        entityId: "launch-day",
        status: "created",
        attachment: {
          mediaType: "video/mp4",
          url: "/api/chat/attachments/video?id=launch-day",
          downloadUrl: "/api/chat/attachments/video?id=launch-day&download=1",
          filename: "Launch Day.mp4",
          source: {
            entityType: "video",
            entityId: "launch-day",
            attachmentType: "uploaded",
          },
        },
      },
    });
    const entity = await harness.getEntityService().getEntity({
      entityType: "video",
      id: "launch-day",
      visibilityScope: "shared",
    });
    const ref = assetRefSchema.parse(entity?.content);
    expect(
      Buffer.from(await harness.getEntityService().readAsset(ref)).equals(
        bytes,
      ),
    ).toBe(true);
    expect(entity?.metadata).toEqual({
      title: "Launch Day",
      filename: "Launch Day.mp4",
      mimeType: "video/mp4",
      sizeBytes: bytes.byteLength,
      durationSeconds: 31,
      width: 1080,
      height: 1920,
      sourceUploadId: "upload-00000000-0000-4000-8000-000000000201",
    });
  });

  it("refuses a file that only calls itself an MP4", async () => {
    const { result } = await uploadAndKeep(
      new TextEncoder().encode("%PDF-1.7 renamed"),
    );
    expect(result).toMatchObject({
      success: false,
      error: "Only MP4, MOV and WebM videos can be kept",
    });
  });

  it("refuses a video shorter than 3 seconds or longer than 10 minutes, naming the limit", async () => {
    const short = await uploadAndKeep(mp4({ durationSeconds: 2 }));
    expect(short.result).toMatchObject({
      success: false,
      error:
        "A video must be 3 seconds to 10 minutes long; this one is 2 seconds",
    });
    const long = await uploadAndKeep(mp4({ durationSeconds: 601 }));
    expect(long.result).toMatchObject({
      success: false,
      error:
        "A video must be 3 seconds to 10 minutes long; this one is 601 seconds",
    });
  });
});

describe("a video's mirrored file", () => {
  it("comes back up to the size a video is kept at", async () => {
    const harness = createPluginHarness<DeclaredEntityTypePlugin>();
    await harness.installPlugin(videoPlugin());
    expect(
      harness.getEntityRegistry().getEntityTypeConfig("video").assetMaxBytes,
    ).toBe(VIDEO_MAX_BYTES);
  });

  it("says what the video is from its bytes", async () => {
    const harness = createPluginHarness<DeclaredEntityTypePlugin>();
    await harness.installPlugin(videoPlugin());
    const bytes = mp4({ durationSeconds: 12, width: 720, height: 1280 });
    const decoded = harness
      .getEntityRegistry()
      .getAdapter("video")
      .fromMarkdown(
        `data:application/octet-stream;base64,${Buffer.from(bytes).toString("base64")}`,
      );
    expect(decoded.metadata).toEqual({
      mimeType: "video/mp4",
      sizeBytes: bytes.byteLength,
      durationSeconds: 12,
      width: 720,
      height: 1280,
    });
  });
});
