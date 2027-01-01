import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { PluginTestHarness } from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import {
  type JobStatus,
  makeJobStatus,
  adminPlugin,
  trustedPlugin,
  trustedAuthPlugin,
  pngBytes,
  getRoute,
  createWebChatHarness,
} from "./web-chat-harness";

describe("WebChatPlugin", () => {
  let harness: PluginTestHarness<WebChatPlugin>;

  beforeEach(() => {
    harness = createWebChatHarness();
  });

  afterEach(async () => {
    await harness.reset();
  });

  it("serves generated PDF document attachments to Admins", async () => {
    const plugin = adminPlugin();
    harness.addEntities([
      {
        id: "deck-carousel",
        entityType: "document",
        content: "data:application/pdf;base64,JVBERi0xLjc=",
        metadata: {
          filename: "deck-carousel.pdf",
          mimeType: "application/pdf",
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/document", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/document?id=deck-carousel&download=1",
      ),
    );
    const body = await response?.arrayBuffer();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toBe("application/pdf");
    expect(response?.headers.get("content-disposition")).toBe(
      "attachment; filename=\"deck-carousel.pdf\"; filename*=UTF-8''deck-carousel.pdf",
    );
    expect(Buffer.from(body ?? new ArrayBuffer(0)).toString("utf8")).toBe(
      "%PDF-1.7",
    );
  });

  it("streams an asset-backed document from its stored bytes, read as a reference", async () => {
    const plugin = adminPlugin();
    const bytes = new Uint8Array(Buffer.from("%PDF-1.7\n%stored\n"));
    const asset = await harness.getEntityService().stageAsset(bytes);
    harness.addEntities([
      {
        id: "stored-carousel",
        entityType: "document",
        content: asset.ref,
        metadata: {
          filename: "stored-carousel.pdf",
          mimeType: "application/pdf",
          sizeBytes: bytes.byteLength,
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/document", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/document?id=stored-carousel&download=1",
      ),
    );
    const body = await response?.arrayBuffer();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toBe("application/pdf");
    expect(response?.headers.get("content-length")).toBe(
      String(bytes.byteLength),
    );
    expect(response?.headers.get("content-disposition")).toBe(
      "attachment; filename=\"stored-carousel.pdf\"; filename*=UTF-8''stored-carousel.pdf",
    );
    expect(new Uint8Array(body ?? new ArrayBuffer(0))).toEqual(bytes);
  });

  it("streams a stored video from its bytes, as an MP4", async () => {
    const plugin = adminPlugin();
    const bytes = new Uint8Array(
      Buffer.from("\0\0\0\x18ftypisom-stored-video"),
    );
    const asset = await harness.getEntityService().stageAsset(bytes);
    harness.addEntities([
      {
        id: "launch",
        entityType: "video",
        content: asset.ref,
        metadata: {
          filename: "launch.mp4",
          mimeType: "video/mp4",
          sizeBytes: bytes.byteLength,
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/video", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/attachments/video?id=launch"),
    );
    const body = await response?.arrayBuffer();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toBe("video/mp4");
    expect(response?.headers.get("content-disposition")).toBe(
      "inline; filename=\"launch.mp4\"; filename*=UTF-8''launch.mp4",
    );
    expect(new Uint8Array(body ?? new ArrayBuffer(0))).toEqual(bytes);
  });

  it("does not serve restricted document attachments to trusted callers", async () => {
    const plugin = trustedPlugin();
    harness.addEntities([
      {
        id: "restricted-deck",
        entityType: "document",
        content: "data:application/pdf;base64,JVBERi0xLjc=",
        metadata: { filename: "restricted-deck.pdf" },
        visibility: "restricted",
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/document", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/document?id=restricted-deck&download=1",
      ),
    );

    expect(response?.status).toBe(404);
    expect(await response?.text()).toBe("Document not found");
  });

  it("serves generated image attachments to Admins", async () => {
    const plugin = adminPlugin();
    harness.addEntities([
      {
        id: "mossy-robot",
        entityType: "image",
        content: "data:image/png;base64,iVBORw0KGgo=",
        metadata: {
          title: "Mossy robot",
          alt: "Mossy robot",
          format: "png",
          width: 1,
          height: 1,
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/image", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/image?id=mossy-robot&download=1",
      ),
    );
    const body = await response?.arrayBuffer();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toBe("image/png");
    expect(response?.headers.get("content-disposition")).toBe(
      "attachment; filename=\"mossy-robot.png\"; filename*=UTF-8''mossy-robot.png",
    );
    expect(Buffer.from(body ?? new ArrayBuffer(0)).toString("base64")).toBe(
      "iVBORw0KGgo=",
    );
  });

  it("streams an asset-backed image from its stored bytes, read as a reference", async () => {
    const plugin = trustedPlugin();
    const bytes = pngBytes();
    const asset = await harness.getEntityService().stageAsset(bytes);
    harness.addEntities([
      {
        id: "stored-robot",
        entityType: "image",
        content: asset.ref,
        metadata: {
          title: "Stored robot",
          format: "png",
          mediaType: "image/png",
          sizeBytes: bytes.byteLength,
          width: 1,
          height: 1,
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/image", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/attachments/image?id=stored-robot"),
    );
    const body = await response?.arrayBuffer();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toBe("image/png");
    expect(response?.headers.get("content-length")).toBe(
      String(bytes.byteLength),
    );
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(body ?? new ArrayBuffer(0))).toEqual(bytes);
  });

  it("serves a hidden image's bytes by no path, even when a visible image shares them", async () => {
    const plugin = trustedPlugin();
    const bytes = pngBytes();
    const asset = await harness.getEntityService().stageAsset(bytes);
    const metadata = {
      format: "png",
      mediaType: "image/png",
      sizeBytes: bytes.byteLength,
      width: 1,
      height: 1,
    };
    harness.addEntities([
      {
        id: "private-robot",
        entityType: "image",
        content: asset.ref,
        metadata: { ...metadata, title: "Private" },
        visibility: "restricted",
      },
      {
        id: "public-robot",
        entityType: "image",
        content: asset.ref,
        metadata: { ...metadata, title: "Public" },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/image", "GET");
    const get = (id: string): Promise<Response | undefined> =>
      Promise.resolve(
        route?.handler(
          new Request(
            `http://brain/api/chat/attachments/image?id=${encodeURIComponent(id)}`,
          ),
        ),
      );

    // By the hidden image's id, and by its reference: nothing.
    expect((await get("private-robot"))?.status).toBe(404);
    expect((await get(asset.ref))?.status).toBe(404);
    // The visible image serves its own bytes, under its own name.
    const visible = await get("public-robot");
    expect(visible?.status).toBe(200);
    expect(visible?.headers.get("content-disposition")).toContain(
      "public-robot",
    );
  });

  it("refuses an asset-backed image to unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    const asset = await harness.getEntityService().stageAsset(pngBytes());
    harness.addEntities([
      {
        id: "public-asset-robot",
        entityType: "image",
        content: asset.ref,
        metadata: {
          format: "png",
          mediaType: "image/png",
          width: 1,
          height: 1,
        },
      },
    ]);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/image", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/image?id=public-asset-robot",
      ),
    );

    expect(response?.status).toBe(401);
  });

  it("rejects image attachment requests from unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/image", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/attachments/image?id=mossy-robot"),
    );

    expect(response?.status).toBe(401);
  });

  it("rejects document attachment requests from unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/attachments/document", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/attachments/document?id=deck-carousel",
      ),
    );

    expect(response?.status).toBe(401);
  });

  it("reports queued artifact job status to Trusted users", async () => {
    const plugin = trustedAuthPlugin();
    const shell = harness.getMockShell();
    shell.jobs.getStatus = async (jobId: string): Promise<JobStatus> =>
      makeJobStatus(jobId, "processing");
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/jobs/status", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/jobs/status?id=job-1"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({ id: "job-1", status: "processing" });
  });

  it("rejects artifact job status requests from unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/jobs/status", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/jobs/status?id=job-1"),
    );

    expect(response?.status).toBe(401);
  });
});
