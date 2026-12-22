import { describe, expect, it } from "bun:test";
import { downloadMatrixMedia, encryptMatrixMedia } from "./matrix-media";

const HOMESERVER = "https://brain.test";
const MEDIA_URL = "mxc://friend.test/abc123";

function homeserver(
  body: BodyInit,
  init?: ResponseInit,
): {
  asked: { url: string; init: RequestInit | undefined }[];
  options: Parameters<typeof downloadMatrixMedia>[1];
} {
  const asked: { url: string; init: RequestInit | undefined }[] = [];
  return {
    asked,
    options: {
      baseUrl: `${HOMESERVER}/`,
      accessToken: "bot-token",
      maxBytes: 1_000,
      fetch: async (input, requestInit): Promise<Response> => {
        asked.push({ url: String(input), init: requestInit });
        return new Response(body, init);
      },
    },
  };
}

const text = (data: Uint8Array): string => new TextDecoder().decode(data);

async function refusal(download: Promise<unknown>): Promise<string> {
  return download.then(
    () => "downloaded",
    (error: unknown) => (error instanceof Error ? error.message : "unknown"),
  );
}

describe("Matrix media", () => {
  it("is downloaded from the bot's own homeserver, signed in", async () => {
    const { asked, options } = homeserver("the file");

    expect(text(await downloadMatrixMedia({ url: MEDIA_URL }, options))).toBe(
      "the file",
    );
    expect(asked.map(({ url }) => url)).toEqual([
      `${HOMESERVER}/_matrix/client/v1/media/download/friend.test/abc123`,
    ]);
    expect(asked[0]?.init).toMatchObject({
      headers: { authorization: "Bearer bot-token" },
      redirect: "error",
    });
  });

  it("is never fetched from an address the sender supplied", async () => {
    const { asked, options } = homeserver("the file");

    for (const url of [
      "https://evil.test/steal",
      "mxc://friend.test/../../v3/account/whoami",
      "mxc://../config",
      "mxc://friend.test/abc?x=1",
      "mxc://friend.test",
    ]) {
      expect(await refusal(downloadMatrixMedia({ url }, options))).toBe(
        "Not a Matrix media address",
      );
    }
    expect(asked).toEqual([]);
  });

  it("stops at the size limit, whatever size was declared", async () => {
    const { options } = homeserver("0123456789");

    expect(
      await refusal(
        downloadMatrixMedia({ url: MEDIA_URL }, { ...options, maxBytes: 9 }),
      ),
    ).toBe("Matrix media is larger than an upload may be");
  });

  it("fails when the homeserver refuses it", async () => {
    const { options } = homeserver("{}", { status: 404 });

    expect(
      await refusal(downloadMatrixMedia({ url: MEDIA_URL }, options)),
    ).toBe("Matrix media download failed with status 404");
  });

  it("reads what it encrypted, and uploads nothing readable", async () => {
    const sealed = await encryptMatrixMedia(new TextEncoder().encode("secret"));
    expect(text(sealed.data)).not.toContain("secret");

    const { options } = homeserver(Uint8Array.from(sealed.data));
    const file = { ...sealed.file, url: MEDIA_URL };

    expect(
      text(await downloadMatrixMedia({ url: MEDIA_URL, file }, options)),
    ).toBe("secret");
  });

  it("uses a fresh key for every file", async () => {
    const data = new TextEncoder().encode("same");
    const [one, two] = [
      await encryptMatrixMedia(data),
      await encryptMatrixMedia(data),
    ];

    expect(one.file.key.k).not.toBe(two.file.key.k);
    expect(one.file.iv).not.toBe(two.file.iv);
  });

  it("refuses an encrypted file that was changed on the way", async () => {
    const sealed = await encryptMatrixMedia(new TextEncoder().encode("secret"));
    const changed = Uint8Array.from(sealed.data);
    changed[0] = (changed[0] ?? 0) ^ 1;
    const { options } = homeserver(changed);

    expect(
      await refusal(
        downloadMatrixMedia(
          { url: MEDIA_URL, file: { ...sealed.file, url: MEDIA_URL } },
          options,
        ),
      ),
    ).toBe("Encrypted Matrix media does not match its hash");
  });

  it("refuses an encrypted file without a usable key before fetching it", async () => {
    const { asked, options } = homeserver("sealed");

    expect(
      await refusal(
        downloadMatrixMedia(
          { url: MEDIA_URL, file: { url: MEDIA_URL } },
          options,
        ),
      ),
    ).not.toBe("downloaded");
    expect(asked).toEqual([]);
  });
});
