/**
 * Runs the patched Matrix adapter's reading and posting of files outside the
 * chat test harness, which mocks the adapter for the whole test process.
 * Prints what it read from three messages and what it sent to two rooms.
 */
import { createMatrixAdapter } from "@beeper/chat-adapter-matrix";

const downloads: unknown[] = [];
const uploads: { bytes: string; options: unknown }[] = [];
const sent: { roomId: unknown; content: unknown }[] = [];

const adapter = createMatrixAdapter({
  baseURL: "http://homeserver.test",
  auth: {
    type: "password",
    username: "_brain",
    password: "secret",
    userID: "@_brain:brain.test",
  },
  media: {
    download: async (source, session) => {
      downloads.push({ source, session });
      return Buffer.from("downloaded");
    },
    encrypt: async () => ({
      data: new TextEncoder().encode("sealed"),
      file: { v: "v2", iv: "iv" },
    }),
  },
});

const client = {
  baseUrl: "http://homeserver.test",
  getAccessToken: (): string => "bot-token",
  getCrypto: (): {
    isEncryptionEnabledInRoom: (roomId: string) => Promise<boolean>;
  } => ({
    isEncryptionEnabledInRoom: async (roomId: string): Promise<boolean> =>
      roomId === "!private:brain.test",
  }),
  getRoom: (): { hasEncryptionStateEvent: () => boolean } => ({
    hasEncryptionStateEvent: (): boolean => false,
  }),
  uploadContent: async (
    data: Blob,
    options: unknown,
  ): Promise<{ content_uri: string }> => {
    uploads.push({ bytes: await data.text(), options });
    return { content_uri: "mxc://brain.test/up" };
  },
  sendEvent: async (
    roomId: string,
    ...rest: unknown[]
  ): Promise<{ event_id: string }> => {
    sent.push({ roomId, content: rest.at(-1) });
    return { event_id: "$sent" };
  },
};
Reflect.set(adapter, "client", client);

const read = (content: Record<string, unknown>): unknown => {
  const parsed = Reflect.apply(
    Reflect.get(adapter, "parseMatrixContent"),
    adapter,
    [content],
  );
  const attachments = Reflect.apply(
    Reflect.get(adapter, "extractAttachments"),
    adapter,
    [content],
  );
  return { text: Reflect.get(Object(parsed), "text"), attachments };
};

const file = { url: "mxc://friend.test/sealed", iv: "iv" };
const captioned = read({
  msgtype: "m.file",
  body: "What does this say?",
  filename: "report.pdf",
  file,
  info: { mimetype: "application/pdf", size: 7 },
});
const alone = read({
  msgtype: "m.image",
  body: "photo.png",
  url: "mxc://friend.test/plain",
  info: { mimetype: "image/png" },
});
const foreign = read({
  msgtype: "m.file",
  body: "report.pdf",
  url: "https://evil.test/steal",
});
const plainText = read({ msgtype: "m.text", body: "hello" });

for (const message of [captioned, alone, foreign]) {
  const [attachment] = Reflect.get(Object(message), "attachments");
  await attachment.fetchData();
}

for (const roomID of ["!private:brain.test", "!open:brain.test"]) {
  const contents = await Reflect.apply(
    Reflect.get(adapter, "toRoomMessageContents"),
    adapter,
    [
      {
        markdown: "Here it is",
        files: [
          {
            data: Buffer.from("image"),
            filename: "cat.png",
            mimeType: "image/png",
          },
        ],
      },
      roomID,
    ],
  );
  sent.push({ roomId: roomID, content: contents });
}

console.log(
  JSON.stringify({
    captioned,
    alone,
    foreign,
    plainText,
    downloads,
    uploads,
    sent,
  }),
);
