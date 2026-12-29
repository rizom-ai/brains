import { beforeAll, describe, expect, it } from "bun:test";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

const read = z.object({
  text: z.string(),
  attachments: z.array(
    z.object({
      type: z.string(),
      name: z.string(),
      mimeType: z.string().optional(),
      size: z.number().optional(),
      url: z.string().optional(),
    }),
  ),
});
const outcome = z.object({
  captioned: read,
  alone: read,
  foreign: read,
  plainText: read,
  downloads: z.array(z.unknown()),
  uploads: z.array(z.object({ bytes: z.string(), options: z.unknown() })),
  sent: z.array(z.object({ roomId: z.string(), content: z.unknown() })),
});

describe("the patched Matrix adapter's files", () => {
  let result: z.output<typeof outcome>;
  beforeAll(async () => {
    const run = Bun.spawn(
      ["bun", join(import.meta.dir, "fixtures", "matrix-adapter-media.ts")],
      { stdout: "pipe", stderr: "inherit" },
    );
    const output = await new Response(run.stdout).text();
    expect(await run.exited).toBe(0);
    result = outcome.parse(JSON.parse(output));
  });

  it("reads a caption as the message and the file's own name", () => {
    expect(result.captioned).toEqual({
      text: "What does this say?",
      attachments: [
        {
          type: "file",
          name: "report.pdf",
          url: "mxc://friend.test/sealed",
          mimeType: "application/pdf",
          size: 7,
        },
      ],
    });
  });

  it("reads no words from a message that is only a file", () => {
    expect(result.alone).toEqual({
      text: "",
      attachments: [
        {
          type: "image",
          name: "photo.png",
          url: "mxc://friend.test/plain",
          mimeType: "image/png",
        },
      ],
    });
    expect(result.plainText).toEqual({ text: "hello", attachments: [] });
  });

  it("keeps a file from anywhere else as one to refuse, without its address", () => {
    expect(result.foreign.attachments).toEqual([
      { type: "file", name: "report.pdf" },
    ]);
  });

  it("downloads with the bot's own session, and an encrypted file with its key", () => {
    const session = {
      baseUrl: "http://homeserver.test",
      accessToken: "bot-token",
    };
    expect(result.downloads).toEqual([
      {
        source: {
          url: "mxc://friend.test/sealed",
          file: { url: "mxc://friend.test/sealed", iv: "iv" },
        },
        session,
      },
      { source: { url: "mxc://friend.test/plain" }, session },
      { source: { url: "https://evil.test/steal" }, session },
    ]);
  });

  it("encrypts a file for an encrypted room, name and type included", () => {
    expect(result.uploads[0]).toEqual({
      bytes: "sealed",
      options: { type: "application/octet-stream", includeFilename: false },
    });
    expect(result.sent[0]).toMatchObject({
      roomId: "!private:brain.test",
      content: [
        { msgtype: "m.text" },
        {
          msgtype: "m.image",
          body: "cat.png",
          file: { v: "v2", iv: "iv", url: "mxc://brain.test/up" },
        },
      ],
    });
  });

  it("sends a plain file to a room without encryption", () => {
    expect(result.uploads[1]).toEqual({
      bytes: "image",
      options: { name: "cat.png", type: "image/png" },
    });
    expect(result.sent[1]).toMatchObject({
      content: [
        { msgtype: "m.text" },
        { msgtype: "m.image", body: "cat.png", url: "mxc://brain.test/up" },
      ],
    });
  });
});
