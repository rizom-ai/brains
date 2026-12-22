import { describe, expect, it, mock } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  takeInboundAttachments,
  type InboundAttachmentNetwork,
} from "../../src/message-interface/inbound-attachment-intake";
import type { ScopedRuntimeUploadStore } from "../../src/service/upload-registry";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

const store: Pick<ScopedRuntimeUploadStore, "save"> = {
  save: async (input) => ({
    id: "upload-1",
    ref: { kind: "upload", id: "upload-1" },
    filename: input.filename,
    mediaType: input.mediaType,
    sizeBytes: input.content.byteLength,
    createdAt: new Date(0).toISOString(),
  }),
};

/** Names the sender's platform may put in a link, and where they point. */
const addresses: Record<string, string[]> = {
  "files.example.com": ["93.184.216.34"],
  "intranet.example.com": ["10.0.0.5"],
};
const resolveHostname = async (hostname: string): Promise<string[]> =>
  addresses[hostname] ?? [];

/**
 * A server answering every host, the way a real fetch reaches one: it
 * follows a redirect itself unless told to hand it back.
 */
function serving(
  routes: Record<string, () => Response>,
): ReturnType<typeof mock<FetchLike>> {
  const fetchFn: ReturnType<typeof mock<FetchLike>> = mock<FetchLike>(
    async (input, init): Promise<Response> => {
      const url = requestedUrl(input, init).toString();
      const answer =
        routes[url]?.() ?? new Response("missing", { status: 404 });
      const location = answer.headers.get("location");
      if (location && init?.redirect !== "manual") {
        return fetchFn(location, init);
      }
      return answer;
    },
  );
  return fetchFn;
}

async function take(
  url: string,
  network: InboundAttachmentNetwork,
): Promise<Awaited<ReturnType<typeof takeInboundAttachments>>> {
  return takeInboundAttachments({
    list: async () => [{ name: "notes.txt", mediaType: "text/plain", url }],
    store,
    metadata: {},
    signal: new AbortController().signal,
    logger: createSilentLogger(),
    network,
  });
}

describe("a linked inbound attachment", () => {
  it("is fetched from a public address", async () => {
    const fetchFn = serving({
      "https://files.example.com/notes.txt": () => new Response("the notes"),
    });

    const taken = await take("https://files.example.com/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(taken.notices).toEqual([]);
    expect(taken.attachments).toMatchObject([
      { kind: "text", filename: "notes.txt", content: "the notes" },
    ]);
  });

  it("is never fetched from a private address", async () => {
    const fetchFn = serving({
      "https://intranet.example.com/notes.txt": () =>
        new Response("internal notes"),
    });

    const taken = await take("https://intranet.example.com/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(taken.attachments).toEqual([]);
    expect(taken.notices).toEqual(["Could not read file upload: notes.txt"]);
  });

  it("is never fetched from a loopback address written into the link", async () => {
    const fetchFn = serving({
      "http://127.0.0.1:8080/notes.txt": () => new Response("internal notes"),
    });

    const taken = await take("http://127.0.0.1:8080/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(taken.notices).toEqual(["Could not read file upload: notes.txt"]);
  });

  it("does not follow a redirect to a private address", async () => {
    const fetchFn = serving({
      "https://files.example.com/notes.txt": () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://intranet.example.com/notes.txt" },
        }),
      "https://intranet.example.com/notes.txt": () =>
        new Response("internal notes"),
    });

    const taken = await take("https://files.example.com/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(taken.attachments).toEqual([]);
    expect(taken.notices).toEqual(["Could not read file upload: notes.txt"]);
  });

  it("is refused as too large when its declared length is over the limit", async () => {
    const fetchFn = serving({
      "https://files.example.com/notes.txt": () =>
        new Response("x", { headers: { "content-length": "100001" } }),
    });

    const taken = await take("https://files.example.com/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(taken.notices).toEqual(["File upload too large: notes.txt"]);
  });

  it("is cut off at the limit when it declares no length", async () => {
    // 32 chunks of 64 KiB, far past the 100,000-byte text limit.
    const chunk = new Uint8Array(64 * 1024).fill(0x61);
    let pulled = 0;
    const oversized = new ReadableStream<Uint8Array>({
      pull(controller): void {
        pulled += 1;
        if (pulled > 32) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const fetchFn = serving({
      "https://files.example.com/notes.txt": () => new Response(oversized),
    });

    const taken = await take("https://files.example.com/notes.txt", {
      fetch: fetchFn,
      resolveHostname,
    });

    expect(taken.notices).toEqual(["File upload too large: notes.txt"]);
    // Reading stopped once the limit was passed, not at the end of the body.
    expect(pulled).toBeLessThan(6);
  });
});
