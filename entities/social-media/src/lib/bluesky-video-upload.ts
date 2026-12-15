import type { AtprotoPdsClient, AtprotoSession } from "@brains/atproto-client";
import type { AtprotoBlobRef } from "@brains/atproto-contracts";
import type { PublishVideoData } from "@brains/contracts";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";

/** Bluesky's limit on a video's file: app.bsky.embed.video's blob maxSize. */
export const BLUESKY_VIDEO_MAX_BYTES: number = 300_000_000;
/** Bluesky's limit on a video's length. */
export const BLUESKY_VIDEO_MAX_SECONDS: number = 10 * 60;

/** Where Bluesky processes videos before they are stored on the PDS. */
export const BLUESKY_VIDEO_SERVICE: string = "https://video.bsky.app";

const POLL_INTERVAL_MS = 2_000;
const PROCESSING_TIMEOUT_MS = 5 * 60 * 1_000;
const SERVICE_TOKEN_SECONDS = 30 * 60;

const blobRefSchema = z.looseObject({
  $type: z.literal("blob").optional(),
  ref: z.looseObject({ $link: z.string() }),
  mimeType: z.string(),
  size: z.number(),
});

const jobStatusSchema = z.looseObject({
  jobId: z.string().optional(),
  state: z.string().optional(),
  blob: blobRefSchema.optional(),
  error: z.string().optional(),
  message: z.string().optional(),
});

type JobStatus = z.output<typeof jobStatusSchema>;

// The lexicon wraps a job's status in `jobStatus`; the service has also
// answered with the status itself.
const jobAnswerSchema = z.union([
  z.looseObject({ jobStatus: jobStatusSchema }).transform((a) => a.jobStatus),
  jobStatusSchema,
]);

const errorAnswerSchema = z.looseObject({
  error: z.string().optional(),
  message: z.string().optional(),
});

export interface BlueskyVideoUploadDeps {
  pds: AtprotoPdsClient;
  session: AtprotoSession;
  /** How the client reaches the video service. */
  fetch: FetchLike;
  videoServiceUrl: string;
  logger: Logger;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/** Why Bluesky won't take this video, if it won't. */
export function blueskyVideoRefusal(
  video: PublishVideoData,
): string | undefined {
  if (video.sizeBytes > BLUESKY_VIDEO_MAX_BYTES) {
    return `Bluesky videos are at most 300 MB; this one is ${(video.sizeBytes / 1_000_000).toFixed(1)} MB`;
  }
  if (
    video.durationSeconds !== undefined &&
    video.durationSeconds > BLUESKY_VIDEO_MAX_SECONDS
  ) {
    return `Bluesky videos are at most 10 minutes long; this one is ${Math.round(video.durationSeconds)} seconds`;
  }
  return undefined;
}

/**
 * Upload a video through Bluesky's video service and wait until it is
 * stored on the account's PDS; its blob, for a post to embed. Every
 * failure throws: the video is the post.
 *
 * 1. Ask the account's PDS for a service token that lets the video service
 *    upload one blob to it as the account, for 30 minutes. The token's
 *    audience is the PDS that hosts the account, named by its did:web.
 * 2. Stream the video to the service's uploadVideo with that token.
 * 3. Poll the job every two seconds until it holds the blob; give up when
 *    it fails, or after five minutes. A video the service processed before
 *    comes back with its blob at once.
 */
export async function uploadBlueskyVideo(
  deps: BlueskyVideoUploadDeps,
  video: PublishVideoData,
): Promise<AtprotoBlobRef> {
  const token = await deps.pds.getServiceAuth({
    aud: `did:web:${new URL(deps.session.accountPdsEndpoint).host}`,
    lxm: "com.atproto.repo.uploadBlob",
    exp: Math.floor(deps.now() / 1000) + SERVICE_TOKEN_SECONDS,
  });
  const params = new URLSearchParams({
    did: deps.session.did,
    name: video.filename,
  });
  const request: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": video.mimeType,
      "Content-Length": String(video.sizeBytes),
    },
    body: streamOf(await video.open()),
    // A streamed request body is sent as it is read.
    duplex: "half",
  };
  const response = await deps.fetch(
    `${deps.videoServiceUrl}/xrpc/app.bsky.video.uploadVideo?${params}`,
    request,
  );
  const answer: unknown = await response.json().catch(() => ({}));
  const job = jobAnswerSchema.safeParse(answer);
  // A video the service already processed is refused with its blob.
  if (job.success && job.data.blob) return job.data.blob;
  if (!response.ok || !job.success || !job.data.jobId) {
    const reason = errorAnswerSchema.safeParse(answer);
    const why = reason.success
      ? (reason.data.message ?? reason.data.error)
      : undefined;
    throw new Error(
      `Bluesky's video service refused the video: ${response.status}${why ? ` - ${why}` : ""}`,
    );
  }
  deps.logger.info("Bluesky video uploaded; processing", {
    jobId: job.data.jobId,
  });
  return waitForBlob(deps, job.data.jobId, deps.now() + PROCESSING_TIMEOUT_MS);
}

/** The video's chunks as a request body, read one at a time as it is sent. */
function streamOf(
  chunks: AsyncIterable<Uint8Array>,
): ReadableStream<Uint8Array> {
  const iterator = chunks[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller): Promise<void> {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel(): Promise<void> {
      await iterator.return?.();
    },
  });
}

async function waitForBlob(
  deps: BlueskyVideoUploadDeps,
  jobId: string,
  deadline: number,
): Promise<AtprotoBlobRef> {
  const response = await deps.fetch(
    `${deps.videoServiceUrl}/xrpc/app.bsky.video.getJobStatus?${new URLSearchParams({ jobId })}`,
  );
  const parsed = jobAnswerSchema.safeParse(
    await response.json().catch(() => undefined),
  );
  if (!parsed.success) {
    throw new Error(`Bluesky video status check failed: ${response.status}`);
  }
  const status: JobStatus = parsed.data;
  if (status.blob) return status.blob;
  if (status.state === "JOB_STATE_FAILED") {
    throw new Error(
      `Bluesky could not process the video: ${status.error ?? status.message ?? "no reason given"}`,
    );
  }
  if (deps.now() >= deadline) {
    throw new Error(
      "Bluesky did not finish processing the video within 5 minutes",
    );
  }
  await deps.sleep(POLL_INTERVAL_MS);
  return waitForBlob(deps, jobId, deadline);
}
