import { describe, expect, it } from "bun:test";
import type { PublishVideoData } from "@brains/contracts";
import { caughtError, createMockLogger } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import { LinkedInClient } from "../../src/lib/linkedin-client";

const PART = 4 * 1024 * 1024;
const VIDEO_URN = "urn:li:video:C5F10AQ";
const REST = "https://api.linkedin.com/rest";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

const jsonBody = z.record(z.string(), z.unknown());

/** A video of `size` bytes, streamed in 1 MB chunks as the asset store does. */
function video(size: number): { data: PublishVideoData; bytes: Uint8Array } {
  const bytes = new Uint8Array(size).map((_, index) => index % 251);
  const data: PublishVideoData = {
    type: "video",
    mimeType: "video/mp4",
    filename: "launch.mp4",
    sizeBytes: size,
    title: "Building a paperstage",
    open: async () => {
      return (async function* (): AsyncIterable<Uint8Array> {
        yield* Array.from({ length: Math.ceil(size / (1024 * 1024)) }, (_, i) =>
          bytes.subarray(
            i * 1024 * 1024,
            Math.min(size, (i + 1) * 1024 * 1024),
          ),
        );
      })();
    },
  };
  return { data, bytes };
}

/**
 * LinkedIn as the client sees it: the person, the video upload's three
 * steps, the video's status as it is polled, and the post.
 */
interface FakeLinkedIn {
  fetch: FetchLike;
  calls: Call[];
}

function fakeLinkedIn(options: {
  size: number;
  /** Status answered at each poll, the last repeated. */
  statuses?: string[];
  /** Times each part's PUT fails before it succeeds. */
  partFailures?: number[];
  initializeStatus?: number;
}): FakeLinkedIn {
  const calls: Call[] = [];
  const statuses = options.statuses ?? ["AVAILABLE"];
  const failures = [...(options.partFailures ?? [])];
  const ranges = Array.from(
    { length: Math.ceil(options.size / PART) },
    (_, i) => ({
      firstByte: i * PART,
      lastByte: Math.min(options.size, (i + 1) * PART) - 1,
      uploadUrl: `https://www.linkedin.com/dms-uploads/part-${i}`,
    }),
  );
  let polls = 0;
  const fetch: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = z.record(z.string(), z.string()).parse(init?.headers ?? {});
    const body =
      typeof init?.body === "string"
        ? JSON.parse(init.body)
        : init?.body instanceof Uint8Array
          ? init.body.byteLength
          : undefined;
    calls.push({ url, method, headers, body });
    if (url === "https://api.linkedin.com/v2/userinfo")
      return Response.json({ sub: "user123" });
    if (url === `${REST}/videos?action=initializeUpload`)
      return options.initializeStatus
        ? new Response("nope", { status: options.initializeStatus })
        : Response.json({
            value: {
              video: VIDEO_URN,
              uploadToken: "token-1",
              uploadUrlsExpireAt: 0,
              uploadInstructions: ranges,
            },
          });
    const part = ranges.findIndex((range) => range.uploadUrl === url);
    if (part >= 0) {
      if ((failures[part] ?? 0) > 0) {
        failures[part] = (failures[part] ?? 0) - 1;
        return new Response("busy", { status: 503 });
      }
      return new Response("", { headers: { etag: `etag-${part}` } });
    }
    if (url === `${REST}/videos?action=finalizeUpload`) return new Response("");
    if (url === `${REST}/videos/${encodeURIComponent(VIDEO_URN)}`) {
      const status = statuses[Math.min(polls, statuses.length - 1)];
      polls += 1;
      return Response.json({
        id: VIDEO_URN,
        status,
        ...(status === "PROCESSING_FAILED" && {
          processingFailureReason: "Video too short",
        }),
      });
    }
    if (url === `${REST}/posts`)
      return new Response("", {
        status: 201,
        headers: { "x-restli-id": "urn:li:share:999" },
      });
    return new Response("unexpected", { status: 500 });
  };
  return { fetch, calls };
}

function clientWith(fetch: FetchLike): {
  client: LinkedInClient;
  clock: { now: number; sleeps: number[] };
} {
  const clock: { now: number; sleeps: number[] } = { now: 0, sleeps: [] };
  const client = new LinkedInClient(
    { accessToken: "test-token" },
    createMockLogger(),
    {
      fetch,
      now: (): number => clock.now,
      sleep: async (ms): Promise<void> => {
        clock.sleeps.push(ms);
        clock.now += ms;
      },
    },
  );
  return { client, clock };
}

const publish = (
  client: LinkedInClient,
  data: PublishVideoData,
): ReturnType<LinkedInClient["publish"]> =>
  client.publish("Watch it come together.", {}, undefined, undefined, data);

async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return caughtError(error).message;
  }
  throw new Error("expected a rejection");
}

describe("publishing a video to LinkedIn", () => {
  it("uploads the video in its parts, waits until LinkedIn has it, then posts it", async () => {
    const size = PART + 10;
    const linkedIn = fakeLinkedIn({
      size,
      statuses: ["PROCESSING", "PROCESSING", "AVAILABLE"],
    });
    const { client, clock } = clientWith(linkedIn.fetch);

    const result = await publish(client, video(size).data);

    expect(result.id).toBe("urn:li:share:999");
    const [, initialize, ...rest] = linkedIn.calls;
    expect(initialize).toMatchObject({
      method: "POST",
      headers: {
        "Linkedin-Version": "202604",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: {
        initializeUploadRequest: {
          owner: "urn:li:person:user123",
          fileSizeBytes: size,
          uploadCaptions: false,
          uploadThumbnail: false,
        },
      },
    });
    // Each part is sent whole and in order, sized as LinkedIn asked.
    expect(rest.slice(0, 2).map((call) => [call.method, call.body])).toEqual([
      ["PUT", PART],
      ["PUT", 10],
    ]);
    expect(rest[2]).toMatchObject({
      url: `${REST}/videos?action=finalizeUpload`,
      body: {
        finalizeUploadRequest: {
          video: VIDEO_URN,
          uploadToken: "token-1",
          uploadedPartIds: ["etag-0", "etag-1"],
        },
      },
    });
    expect(clock.sleeps).toEqual([5000, 5000]);
    const post = linkedIn.calls.at(-1);
    expect(post?.url).toBe(`${REST}/posts`);
    expect(jsonBody.parse(post?.body)).toMatchObject({
      author: "urn:li:person:user123",
      commentary: "Watch it come together.",
      content: { media: { id: VIDEO_URN, title: "Building a paperstage" } },
    });
  });

  it("tries a failed part again, twice at most", async () => {
    const size = 10;
    const linkedIn = fakeLinkedIn({ size, partFailures: [2] });
    const { client } = clientWith(linkedIn.fetch);
    expect((await publish(client, video(size).data)).id).toBe(
      "urn:li:share:999",
    );
    expect(linkedIn.calls.filter((call) => call.method === "PUT")).toHaveLength(
      3,
    );
  });

  it("fails the publish when a part fails three times, and posts nothing", async () => {
    const size = 10;
    const linkedIn = fakeLinkedIn({ size, partFailures: [3] });
    const { client } = clientWith(linkedIn.fetch);
    expect(await rejection(publish(client, video(size).data))).toContain(
      "LinkedIn video part 1 of 1 upload failed: 503",
    );
    expect(linkedIn.calls.some((call) => call.url.includes("finalize"))).toBe(
      false,
    );
    expect(linkedIn.calls.some((call) => call.url === `${REST}/posts`)).toBe(
      false,
    );
  });

  it("fails the publish with LinkedIn's reason when it cannot process the video", async () => {
    const size = 10;
    const linkedIn = fakeLinkedIn({ size, statuses: ["PROCESSING_FAILED"] });
    const { client } = clientWith(linkedIn.fetch);
    expect(await rejection(publish(client, video(size).data))).toBe(
      "LinkedIn could not process the video: Video too short",
    );
    expect(linkedIn.calls.some((call) => call.url === `${REST}/posts`)).toBe(
      false,
    );
  });

  it("gives up after five minutes of processing, and posts nothing", async () => {
    const size = 10;
    const linkedIn = fakeLinkedIn({ size, statuses: ["PROCESSING"] });
    const { client, clock } = clientWith(linkedIn.fetch);
    expect(await rejection(publish(client, video(size).data))).toBe(
      "LinkedIn did not finish processing the video within 5 minutes",
    );
    expect(clock.now).toBe(5 * 60 * 1000);
    expect(linkedIn.calls.some((call) => call.url === `${REST}/posts`)).toBe(
      false,
    );
  });

  it("fails the publish when LinkedIn refuses to start the upload", async () => {
    const linkedIn = fakeLinkedIn({ size: 10, initializeStatus: 403 });
    const { client } = clientWith(linkedIn.fetch);
    expect(await rejection(publish(client, video(10).data))).toContain(
      "LinkedIn video upload initialization failed: 403",
    );
  });

  it("fails the publish when the stored video is shorter than its recorded size", async () => {
    const linkedIn = fakeLinkedIn({ size: PART + 10 });
    const { client } = clientWith(linkedIn.fetch);
    const short = video(PART).data;
    expect(
      await rejection(publish(client, { ...short, sizeBytes: PART + 10 })),
    ).toBe("The video's stored bytes do not match its recorded size");
  });

  it("names the file as the video's title when it has none", async () => {
    const linkedIn = fakeLinkedIn({ size: 10 });
    const { client } = clientWith(linkedIn.fetch);
    const { title: _title, ...untitled } = video(10).data;
    await publish(client, untitled);
    expect(jsonBody.parse(linkedIn.calls.at(-1)?.body)).toMatchObject({
      content: { media: { title: "launch.mp4" } },
    });
  });
});

describe("a video LinkedIn can't take", () => {
  it("is refused before anything is sent, naming the format LinkedIn takes", async () => {
    const linkedIn = fakeLinkedIn({ size: 10, statuses: ["AVAILABLE"] });
    const { client } = clientWith(linkedIn.fetch);
    const webm: PublishVideoData = {
      ...video(10).data,
      mimeType: "video/webm",
      filename: "clip.webm",
    };

    expect(await rejection(publish(client, webm))).toBe(
      "LinkedIn takes MP4 videos only; this one is video/webm",
    );
    expect(linkedIn.calls).toEqual([]);
  });
});
