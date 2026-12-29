import { describe, expect, it } from "bun:test";
import type { PublishVideoData } from "@brains/contracts";
import { caughtError, createSilentLogger } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import { BlueskyClient } from "../../src/lib/bluesky-client";

const VIDEO_SERVICE = "https://video.example";
const HOST_PDS = "https://morel.us-east.host.example.net";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

const VIDEO_BLOB = {
  $type: "blob",
  ref: { $link: "bafyvideo" },
  mimeType: "video/mp4",
  size: 2048,
};

interface FakeOptions {
  /** The states getJobStatus answers with, in turn; the blob comes with COMPLETED. */
  states?: string[];
  /** What uploadVideo answers. */
  upload?: { status: number; body: unknown };
}

/**
 * Bluesky as the client sees it: the entryway PDS, which names the
 * account's own PDS in its DID document, and the video service. Nothing
 * leaves the test.
 */
function fakeBluesky(options: FakeOptions = {}): {
  fetch: FetchLike;
  calls: Call[];
  uploaded: () => Uint8Array;
} {
  const calls: Call[] = [];
  const states = [
    ...(options.states ?? ["JOB_STATE_ENCODING", "JOB_STATE_COMPLETED"]),
  ];
  let uploaded = new Uint8Array();
  const fetch: FetchLike = async (input, init) => {
    const url = String(input);
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    let body: unknown = init?.body;
    if (typeof init?.body === "string") body = JSON.parse(init.body);
    if (init?.body instanceof ReadableStream) {
      uploaded = new Uint8Array(await new Response(init.body).arrayBuffer());
      body = uploaded.byteLength;
    }
    calls.push({ url, method: init?.method ?? "GET", headers, body });
    if (url.endsWith("com.atproto.server.createSession")) {
      return Response.json({
        did: "did:plc:abc",
        handle: "ada.bsky.social",
        accessJwt: "access",
        refreshJwt: "refresh",
        didDoc: {
          id: "did:plc:abc",
          service: [
            {
              id: "#atproto_pds",
              type: "AtprotoPersonalDataServer",
              serviceEndpoint: HOST_PDS,
            },
          ],
        },
      });
    }
    if (url.includes("com.atproto.server.getServiceAuth")) {
      return Response.json({ token: "service-token" });
    }
    if (url.includes("app.bsky.video.uploadVideo")) {
      const answer = options.upload ?? {
        status: 200,
        body: {
          jobId: "job-1",
          did: "did:plc:abc",
          state: "JOB_STATE_CREATED",
        },
      };
      return Response.json(answer.body, { status: answer.status });
    }
    if (url.includes("app.bsky.video.getJobStatus")) {
      const state = states.shift() ?? "JOB_STATE_ENCODING";
      return Response.json({
        jobStatus: {
          jobId: "job-1",
          did: "did:plc:abc",
          state,
          ...(state === "JOB_STATE_COMPLETED" && { blob: VIDEO_BLOB }),
          ...(state === "JOB_STATE_FAILED" && {
            error: "Video is too long",
          }),
        },
      });
    }
    if (url.endsWith("com.atproto.repo.createRecord")) {
      return Response.json({
        uri: "at://did:plc:abc/app.bsky.feed.post/3kvid",
        cid: "bafypost",
      });
    }
    return new Response("unexpected", { status: 500 });
  };
  return { fetch, calls, uploaded: () => uploaded };
}

/** A video of `size` bytes, streamed in 1 KB chunks as the asset store does. */
function video(
  size: number,
  extra: Partial<PublishVideoData> = {},
): { data: PublishVideoData; bytes: Uint8Array } {
  const bytes = new Uint8Array(size).map((_, index) => index % 251);
  return {
    bytes,
    data: {
      type: "video",
      mimeType: "video/mp4",
      filename: "launch.mp4",
      sizeBytes: size,
      title: "Video title",
      durationSeconds: 30,
      width: 1080,
      height: 1920,
      open: async (): Promise<AsyncIterable<Uint8Array>> =>
        (async function* (): AsyncGenerator<Uint8Array> {
          yield* Array.from({ length: Math.ceil(size / 1024) }, (_, i) =>
            bytes.subarray(i * 1024, Math.min(size, (i + 1) * 1024)),
          );
        })(),
      ...extra,
    },
  };
}

function clientWith(fetch: FetchLike): {
  client: BlueskyClient;
  clock: { now: number; sleeps: number[] };
} {
  const clock: { now: number; sleeps: number[] } = {
    now: 1_700_000_000_000,
    sleeps: [],
  };
  const client = new BlueskyClient(
    {
      identifier: "ada.bsky.social",
      appPassword: "app-password",
      pdsEndpoint: "https://entryway.example",
    },
    createSilentLogger("bluesky-video-test"),
    {
      pdsFetch: fetch,
      videoFetch: fetch,
      videoServiceUrl: VIDEO_SERVICE,
      webFetch: async (): Promise<Response> => {
        throw new Error("a post with a video reads no link card");
      },
      now: (): number => clock.now,
      sleep: async (ms): Promise<void> => {
        clock.sleeps.push(ms);
        clock.now += ms;
      },
    },
  );
  return { client, clock };
}

function createdRecord(calls: Call[]): Record<string, unknown> {
  const call = calls.find((c) => c.url.endsWith("createRecord"));
  if (!call) throw new Error("no post was created");
  return z
    .object({ record: z.record(z.string(), z.unknown()) })
    .parse(call.body).record;
}

async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return caughtError(error).message;
  }
  throw new Error("expected a rejection");
}

const TEXT = "Watch it come together: https://paperstage.tech/write";

describe("publishing a video to Bluesky", () => {
  it("uploads it through the video service as the account, waits for its blob, then posts it", async () => {
    const bluesky = fakeBluesky();
    const { client } = clientWith(bluesky.fetch);
    const { data, bytes } = video(2048);

    const result = await client.publish(
      TEXT,
      { platform: "bluesky", title: "Building a paperstage" },
      undefined,
      undefined,
      data,
    );

    // A token for the account's own PDS, allowing one blob upload, for 30 minutes.
    const auth = bluesky.calls.find((c) => c.url.includes("getServiceAuth"));
    const params = new URL(auth?.url ?? "").searchParams;
    expect(params.get("aud")).toBe("did:web:morel.us-east.host.example.net");
    expect(params.get("lxm")).toBe("com.atproto.repo.uploadBlob");
    expect(params.get("exp")).toBe(String(1_700_000_000 + 30 * 60));

    const upload = bluesky.calls.find((c) => c.url.includes("uploadVideo"));
    expect(upload?.method).toBe("POST");
    expect(upload?.url).toBe(
      `${VIDEO_SERVICE}/xrpc/app.bsky.video.uploadVideo?did=did%3Aplc%3Aabc&name=launch.mp4`,
    );
    expect(upload?.headers).toMatchObject({
      authorization: "Bearer service-token",
      "content-type": "video/mp4",
      "content-length": "2048",
    });
    expect(bluesky.uploaded()).toEqual(bytes);

    const polls = bluesky.calls.filter((c) => c.url.includes("getJobStatus"));
    expect(polls.map((c) => c.url)).toEqual([
      `${VIDEO_SERVICE}/xrpc/app.bsky.video.getJobStatus?jobId=job-1`,
      `${VIDEO_SERVICE}/xrpc/app.bsky.video.getJobStatus?jobId=job-1`,
    ]);

    const record = createdRecord(bluesky.calls);
    expect(record["text"]).toBe(TEXT);
    // The link stays clickable; the video takes the card's place.
    expect(record["facets"]).toHaveLength(1);
    expect(record["embed"]).toEqual({
      $type: "app.bsky.embed.video",
      video: VIDEO_BLOB,
      alt: "Building a paperstage",
      aspectRatio: { width: 1080, height: 1920 },
    });
    expect(result).toEqual({
      id: "at://did:plc:abc/app.bsky.feed.post/3kvid",
      url: "https://bsky.app/profile/ada.bsky.social/post/3kvid",
    });
  });

  it("sends a MOV or WebM as what it is, and leaves out a frame size it doesn't know", async () => {
    const bluesky = fakeBluesky({ states: ["JOB_STATE_COMPLETED"] });
    const { client } = clientWith(bluesky.fetch);
    const {
      width: _w,
      height: _h,
      ...data
    } = video(10, {
      mimeType: "video/webm",
      filename: "clip.webm",
    }).data;

    await client.publish("A clip", {}, undefined, undefined, data);

    const upload = bluesky.calls.find((c) => c.url.includes("uploadVideo"));
    expect(upload?.headers["content-type"]).toBe("video/webm");
    expect(createdRecord(bluesky.calls)["embed"]).toEqual({
      $type: "app.bsky.embed.video",
      video: VIDEO_BLOB,
      alt: "Video title",
    });
  });

  it("uses the blob of a video the service already processed", async () => {
    const bluesky = fakeBluesky({
      upload: {
        status: 409,
        body: {
          jobId: "job-0",
          did: "did:plc:abc",
          state: "JOB_STATE_FAILED",
          error: "already_exists",
          blob: VIDEO_BLOB,
        },
      },
    });
    const { client } = clientWith(bluesky.fetch);

    await client.publish("Again", {}, undefined, undefined, video(10).data);

    expect(bluesky.calls.some((c) => c.url.includes("getJobStatus"))).toBe(
      false,
    );
    expect(createdRecord(bluesky.calls)["embed"]).toMatchObject({
      video: VIDEO_BLOB,
    });
  });

  it("fails the publish when the video service can't process the video", async () => {
    const bluesky = fakeBluesky({ states: ["JOB_STATE_FAILED"] });
    const { client } = clientWith(bluesky.fetch);

    expect(
      await rejection(
        client.publish("A video", {}, undefined, undefined, video(10).data),
      ),
    ).toBe("Bluesky could not process the video: Video is too long");
    expect(bluesky.calls.some((c) => c.url.endsWith("createRecord"))).toBe(
      false,
    );
  });

  it("fails the publish when the video service refuses the upload, with its reason", async () => {
    const bluesky = fakeBluesky({
      upload: {
        status: 400,
        body: { error: "InvalidRequest", message: "Email not verified" },
      },
    });
    const { client } = clientWith(bluesky.fetch);

    expect(
      await rejection(
        client.publish("A video", {}, undefined, undefined, video(10).data),
      ),
    ).toBe(
      "Bluesky's video service refused the video: 400 - Email not verified",
    );
  });

  it("gives up when the video is not processed within 5 minutes", async () => {
    const bluesky = fakeBluesky({ states: [] });
    const { client, clock } = clientWith(bluesky.fetch);

    expect(
      await rejection(
        client.publish("A video", {}, undefined, undefined, video(10).data),
      ),
    ).toBe("Bluesky did not finish processing the video within 5 minutes");
    expect(clock.sleeps.every((ms) => ms === 2000)).toBe(true);
  });

  it("refuses a video over Bluesky's limits before anything is sent", async () => {
    const bluesky = fakeBluesky();
    const { client } = clientWith(bluesky.fetch);

    expect(
      await rejection(
        client.publish("Long", {}, undefined, undefined, {
          ...video(10).data,
          durationSeconds: 601,
        }),
      ),
    ).toBe(
      "Bluesky videos are at most 10 minutes long; this one is 601 seconds",
    );
    expect(
      await rejection(
        client.publish("Big", {}, undefined, undefined, {
          ...video(10).data,
          sizeBytes: 300_000_001,
        }),
      ),
    ).toBe("Bluesky videos are at most 300 MB; this one is 300.0 MB");
    expect(bluesky.calls).toEqual([]);
  });
});
