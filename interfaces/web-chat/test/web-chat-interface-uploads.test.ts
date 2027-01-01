import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { join } from "path";
import { mkdir, rm, utimes, writeFile } from "fs/promises";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import { z } from "@brains/utils/zod";
import {
  createSpyAgentService,
  adminPlugin,
  trustedAuthPlugin,
  textDataUrl,
  pngBytes,
  seedStoredUpload,
  pngDataUrl,
  getRoute,
  createWebChatHarness,
} from "./web-chat-harness";

/**
 * What the runtime upload endpoint puts on the wire.
 *
 * Parsing rather than asserting means an endpoint that stops returning `ref`
 * or `url` fails here, instead of handing the next request an undefined it
 * interpolates into a URL.
 */
const uploadResponseSchema = z.looseObject({
  id: z.string(),
  ref: z.looseObject({ kind: z.string(), id: z.string() }),
  filename: z.string(),
  mediaType: z.string(),
  sizeBytes: z.number(),
  createdAt: z.string(),
  url: z.string(),
  downloadUrl: z.string(),
});

describe("WebChatPlugin", () => {
  let harness: PluginTestHarness<WebChatPlugin>;

  beforeEach(() => {
    harness = createWebChatHarness();
  });

  afterEach(async () => {
    await harness.reset();
  });

  it("accepts Trusted multipart text uploads and returns a durable upload ref", async () => {
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["# Notes\n\nShip durable uploads"], "../notes.md", {
        type: "text/markdown",
      }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const body = uploadResponseSchema.parse(await response?.json());

    expect(response?.status).toBe(201);
    expect(body.id).toStartWith("upload-");
    expect(body.ref).toEqual({ kind: "upload", id: body.id });
    expect(body.filename).toBe("notes.md");
    expect(body.mediaType).toBe("text/markdown");
    expect(body.sizeBytes).toBe(29);
    expect(Date.parse(body.createdAt)).not.toBeNaN();
    expect(body.url).toBe(`/api/chat/uploads?id=${body.id}`);
    expect(body.downloadUrl).toBe(`/api/chat/uploads?id=${body.id}&download=1`);

    const uploadDir = join(
      "/tmp/mock-shell-test-data",
      "upload",
      "uploads",
      body.id,
    );
    expect(await Bun.file(join(uploadDir, "content")).text()).toBe(
      "# Notes\n\nShip durable uploads",
    );
    expect(await Bun.file(join(uploadDir, "metadata.json")).json()).toEqual({
      id: body.id,
      ref: body.ref,
      filename: body.filename,
      mediaType: body.mediaType,
      sizeBytes: body.sizeBytes,
      createdAt: body.createdAt,
    });
  });

  it("stores multipart uploads in runtime data, not content brain-data", async () => {
    const root = "/tmp/web-chat-file-upload-path-test";
    await rm(root, { recursive: true, force: true });
    const scopedHarness = createPluginHarness<WebChatPlugin>({
      dataDir: join(root, "brain-data"),
    });
    const plugin = createWebChatPlugin(
      {},
      { resolveAuthSession: async (): Promise<boolean> => true },
    );
    await scopedHarness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["# Runtime"], "runtime.md", { type: "text/markdown" }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const body = uploadResponseSchema.parse(await response?.json());

    expect(response?.status).toBe(201);
    expect(
      await Bun.file(
        join(root, "data", "upload", "uploads", body.id, "content"),
      ).text(),
    ).toBe("# Runtime");
    expect(
      await Bun.file(
        join(root, "brain-data", "upload", "uploads", body.id, "content"),
      ).exists(),
    ).toBe(false);

    await scopedHarness.reset();
    await rm(root, { recursive: true, force: true });
  });

  it("serves stored multipart text uploads to Admins", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const downloadRoute = getRoute(plugin, "/api/chat/uploads", "GET");
    const form = new FormData();
    form.set(
      "file",
      new File(["# Downloadable"], "notes.md", { type: "text/markdown" }),
    );
    const uploadResponse = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const upload = uploadResponseSchema.parse(await uploadResponse?.json());

    const response = await downloadRoute?.handler(
      new Request(`http://brain${upload.url}`),
    );

    expect(response?.status).toBe(200);
    expect(response?.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(response?.headers.get("Content-Disposition")).toBe(
      "inline; filename=\"notes.md\"; filename*=UTF-8''notes.md",
    );
    expect(await response?.text()).toBe("# Downloadable");
  });

  it("accepts and serves multipart image uploads to Admins", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const downloadRoute = getRoute(plugin, "/api/chat/uploads", "GET");
    const image = pngBytes();
    const form = new FormData();
    form.set("file", new File([image], "robot.png", { type: "image/png" }));

    const uploadResponse = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const upload = uploadResponseSchema.parse(await uploadResponse?.json());

    expect(uploadResponse?.status).toBe(201);
    expect(upload).toEqual(
      expect.objectContaining({
        filename: "robot.png",
        mediaType: "image/png",
        sizeBytes: image.byteLength,
      }),
    );

    const response = await downloadRoute?.handler(
      new Request(`http://brain${upload.url}`),
    );

    expect(response?.status).toBe(200);
    expect(response?.headers.get("Content-Type")).toBe("image/png");
    expect(response?.headers.get("Content-Disposition")).toBe(
      "inline; filename=\"robot.png\"; filename*=UTF-8''robot.png",
    );
    if (!response) throw new Error("Missing download response");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(image);
  });

  it("stores a text upload under the type it was accepted as", async () => {
    // Holds whether the runtime's form parser passes the part's declared type
    // on or names one from the filename; the policy's own test covers both.
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["<script>alert(1)</script>"], "x.md", { type: "text/html" }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const body = uploadResponseSchema.parse(await response?.json());

    expect(response?.status).toBe(201);
    expect(body.mediaType).toBe("text/markdown");
  });

  it("serves text and image uploads inline as types a browser does not run", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const downloadRoute = getRoute(plugin, "/api/chat/uploads", "GET");
    const noteId = await seedStoredUpload({
      filename: "notes.md",
      mediaType: "text/markdown",
      content: Buffer.from("# Notes"),
    });
    const imageId = await seedStoredUpload({
      filename: "robot.png",
      mediaType: "image/png",
      content: pngBytes(),
    });

    const note = await downloadRoute?.handler(
      new Request(`http://brain/api/chat/uploads?id=${noteId}`),
    );
    const image = await downloadRoute?.handler(
      new Request(`http://brain/api/chat/uploads?id=${imageId}`),
    );

    expect(note?.status).toBe(200);
    expect(note?.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(note?.headers.get("Content-Disposition")).toStartWith("inline;");
    expect(note?.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(image?.status).toBe(200);
    expect(image?.headers.get("Content-Type")).toBe("image/png");
    expect(image?.headers.get("Content-Disposition")).toStartWith("inline;");
    expect(image?.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("serves a stored upload of a type a browser would run as a download", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const downloadRoute = getRoute(plugin, "/api/chat/uploads", "GET");
    const content = Buffer.from("<script>alert(1)</script>");
    const ids = await Promise.all(
      ["text/html", "image/svg+xml", "application/xhtml+xml"].map((mediaType) =>
        seedStoredUpload({ filename: "x.md", mediaType, content }),
      ),
    );

    const responses = await Promise.all(
      ids.map(async (id) =>
        downloadRoute?.handler(
          new Request(`http://brain/api/chat/uploads?id=${id}`),
        ),
      ),
    );

    responses.forEach((response) => {
      expect(response?.status).toBe(200);
      expect(response?.headers.get("Content-Type")).toBe(
        "application/octet-stream",
      );
      expect(response?.headers.get("Content-Disposition")).toBe(
        "attachment; filename=\"x.md\"; filename*=UTF-8''x.md",
      );
      expect(response?.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response?.headers.get("Content-Security-Policy")).toBe(
        "sandbox; default-src 'none'",
      );
    });
  });

  it("rejects stored upload downloads from unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "GET");

    const response = await route?.handler(
      new Request(
        "http://brain/api/chat/uploads?id=upload-00000000-0000-4000-8000-000000000000",
      ),
    );

    expect(response?.status).toBe(403);
  });

  it("rejects multipart uploads from unauthenticated callers", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set("file", new File(["hello"], "notes.txt", { type: "text/plain" }));

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );

    expect(response?.status).toBe(403);
  });

  it("rejects unsupported multipart upload types", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["not text"], "image.png", { type: "image/png" }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("Unsupported file upload type");
  });

  it("rejects oversized multipart text uploads", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["x".repeat(100_001)], "large.txt", { type: "text/plain" }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("File upload too large");
  });

  it("accepts a 50 MB MP4 video upload", async () => {
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const video = new Uint8Array(50 * 1024 * 1024);
    video.set(new TextEncoder().encode("ftypisom"), 4);
    const form = new FormData();
    form.set("file", new File([video], "launch.mp4", { type: "video/mp4" }));
    const request = new Request("http://brain/api/chat/uploads", {
      method: "POST",
      body: form,
    });

    const response = await route?.handler(
      new Request(request, {
        headers: {
          "content-length": String(
            (await request.clone().arrayBuffer()).byteLength,
          ),
        },
      }),
    );
    const body = uploadResponseSchema.parse(await response?.json());

    expect(response?.status).toBe(201);
    expect(body.mediaType).toBe("video/mp4");
    expect(body.sizeBytes).toBe(50 * 1024 * 1024);
  });

  it("rejects oversized uploads via Content-Length before buffering", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set("file", new File(["small"], "notes.txt", { type: "text/plain" }));

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        // Declared length far exceeds the upload limit + envelope slack, so the
        // guard rejects before the multipart body is buffered. No filename is
        // known yet, so the message carries no filename suffix.
        headers: { "content-length": "60000000" },
        body: form,
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toBe("File upload too large");
  });

  it("rejects binary content uploaded under a text filename", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array([0x68, 0x69, 0x00, 0xff])], "notes.txt", {
        type: "text/plain",
      }),
    );

    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("Unsupported file upload type");
  });

  it("prunes stale stored uploads when a new upload arrives", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/uploads", "POST");

    const uploadsRoot = join("/tmp/mock-shell-test-data", "upload", "uploads");
    // Seed a stale upload dir (>24h old) that should be swept.
    const staleDir = join(
      uploadsRoot,
      "upload-00000000-0000-4000-8000-000000000000",
    );
    await mkdir(staleDir, { recursive: true });
    await writeFile(join(staleDir, "content"), "old");
    const staleAge = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await utimes(staleDir, staleAge, staleAge);

    const form = new FormData();
    form.set(
      "file",
      new File(["# Fresh"], "fresh.md", { type: "text/markdown" }),
    );
    const response = await route?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const body = uploadResponseSchema.parse(await response?.json());

    expect(response?.status).toBe(201);
    // Stale dir removed, fresh upload retained.
    expect(await Bun.file(join(staleDir, "content")).exists()).toBe(false);
    expect(await Bun.file(join(uploadsRoot, body.id, "content")).exists()).toBe(
      true,
    );
  });

  it("passes durable upload refs to the agent as native text attachments", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const uploadRoute = getRoute(plugin, "/api/chat/uploads", "POST");
    const chatRoute = getRoute(plugin, "/api/chat", "POST");
    const form = new FormData();
    form.set(
      "file",
      new File(["# Durable Notes"], "durable-notes.md", {
        type: "text/markdown",
      }),
    );
    const uploadResponse = await uploadRoute?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const upload = uploadResponseSchema.parse(await uploadResponse?.json());

    const response = await chatRoute?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              content: "Summarize this",
              parts: [{ type: "data-upload", data: { ref: upload.ref } }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls[0]?.message).toBe("Summarize this");
    expect(agent.chatCalls[0]?.context?.attachments).toEqual([
      {
        kind: "text",
        filename: "durable-notes.md",
        mediaType: "text/markdown",
        content: "# Durable Notes",
        sizeBytes: 15,
        source: { kind: "upload", id: upload.ref.id },
      },
    ]);
  });

  it("passes durable image upload refs to the agent as native file attachments", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const uploadRoute = getRoute(plugin, "/api/chat/uploads", "POST");
    const chatRoute = getRoute(plugin, "/api/chat", "POST");
    const image = pngBytes();
    const form = new FormData();
    form.set("file", new File([image], "robot.png", { type: "image/png" }));
    const uploadResponse = await uploadRoute?.handler(
      new Request("http://brain/api/chat/uploads", {
        method: "POST",
        body: form,
      }),
    );
    const upload = uploadResponseSchema.parse(await uploadResponse?.json());

    const response = await chatRoute?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              content: "Describe this image",
              parts: [{ type: "data-upload", data: { ref: upload.ref } }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls[0]?.message).toBe("Describe this image");
    expect(agent.chatCalls[0]?.context?.attachments).toEqual([
      {
        kind: "file",
        filename: "robot.png",
        mediaType: "image/png",
        data: image,
        sizeBytes: image.byteLength,
        source: { kind: "upload", id: upload.ref.id },
      },
    ]);
  });

  it("rejects invalid durable upload refs", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                {
                  type: "data-upload",
                  data: { ref: { kind: "upload", id: "../bad" } },
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("Invalid upload ref");
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("passes inline uploaded text file content to the agent as native attachments", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                { type: "text", text: "Summarize this" },
                {
                  type: "file",
                  mediaType: "text/markdown",
                  filename: "meeting-notes.md",
                  url: textDataUrl("# Notes\n\n- Ship uploads"),
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(1);
    expect(agent.chatCalls[0]?.message).toBe("Summarize this");
    expect(agent.chatCalls[0]?.context?.attachments).toEqual([
      {
        kind: "text",
        filename: "meeting-notes.md",
        mediaType: "text/markdown",
        content: "# Notes\n\n- Ship uploads",
        sizeBytes: 23,
      },
    ]);
  });

  it("passes inline uploaded image file parts to the agent as native file attachments", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");
    const image = pngBytes();

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                { type: "text", text: "Describe this" },
                {
                  type: "file",
                  mediaType: "image/png",
                  filename: "diagram.png",
                  url: pngDataUrl(image),
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls[0]?.context?.attachments).toEqual([
      {
        kind: "file",
        filename: "diagram.png",
        mediaType: "image/png",
        data: image,
        sizeBytes: image.byteLength,
      },
    ]);
  });

  it("rejects unsupported uploaded file types", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                { type: "text", text: "Read this" },
                {
                  type: "file",
                  mediaType: "application/octet-stream",
                  filename: "archive.bin",
                  url: "data:application/octet-stream;base64,AAECAw==",
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("Unsupported file upload type");
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("rejects binary content in an inline text file part", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const binaryDataUrl = `data:text/plain;base64,${Buffer.from(
      new Uint8Array([0x68, 0x69, 0x00, 0xff]),
    ).toString("base64")}`;

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                { type: "text", text: "Read this" },
                {
                  type: "file",
                  mediaType: "text/plain",
                  filename: "notes.txt",
                  url: binaryDataUrl,
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("Unsupported file upload type");
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("rejects oversized uploaded text files", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [
                {
                  type: "file",
                  mediaType: "text/plain",
                  filename: "large.txt",
                  url: textDataUrl("x".repeat(100_001)),
                },
              ],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toContain("File upload too large");
    expect(agent.chatCalls).toHaveLength(0);
  });
});
