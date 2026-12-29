import type { PublishVideoData } from "@brains/contracts";
import type { FetchLike } from "@brains/utils/fetch-like";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";

/** How long LinkedIn may take to process a video before the publish gives up. */
export const VIDEO_PROCESSING_TIMEOUT_MS: number = 5 * 60 * 1000;
const POLL_INTERVAL_MS = 5000;
const RETRY_DELAY_MS = 1000;
/** A part is sent at most this many times. */
const PART_ATTEMPTS = 3;

export interface LinkedInVideoUploadDeps {
  readonly fetch: FetchLike;
  readonly logger: Logger;
  readonly restApiBaseUrl: string;
  readonly accessToken: string;
  /** The versioned /rest API's headers, as every /rest call sends them. */
  readonly restHeaders: () => Record<string, string>;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
}

const initializeSchema = z.looseObject({
  value: z.looseObject({
    video: z.string().min(1),
    uploadToken: z.string(),
    uploadInstructions: z
      .array(
        z.looseObject({
          uploadUrl: z.url(),
          firstByte: z.number().int().min(0),
          lastByte: z.number().int().min(0),
        }),
      )
      .min(1),
  }),
});

const videoStatusSchema = z.looseObject({
  status: z.string(),
  processingFailureReason: z.string().optional(),
});

type Instruction = z.output<
  typeof initializeSchema
>["value"]["uploadInstructions"][number];

/**
 * Upload a video to LinkedIn and wait until LinkedIn has processed it;
 * its URN, for a post to name. Every failure throws: the video is the post.
 *
 * 1. Initialize the upload with the video's size: LinkedIn answers with the
 *    video's URN, a token, and one upload URL per part.
 * 2. Send each part, gathered from the stream so at most one is in memory,
 *    trying a failed part again twice; keep each part's ETag.
 * 3. Finalize with the ETags in order.
 * 4. Poll the video every five seconds until it is AVAILABLE; give up on
 *    PROCESSING_FAILED, or after five minutes.
 */
export async function uploadLinkedInVideo(
  deps: LinkedInVideoUploadDeps,
  owner: string,
  video: PublishVideoData,
): Promise<string> {
  const initialized = await initialize(deps, owner, video.sizeBytes);
  const instructions = orderedInstructions(
    initialized.uploadInstructions,
    video.sizeBytes,
  );
  const etags = await uploadParts(deps, instructions, await video.open());
  await finalize(deps, {
    video: initialized.video,
    uploadToken: initialized.uploadToken,
    uploadedPartIds: etags,
  });
  await waitUntilAvailable(
    deps,
    initialized.video,
    deps.now() + VIDEO_PROCESSING_TIMEOUT_MS,
  );
  deps.logger.info("LinkedIn video uploaded", {
    videoUrn: initialized.video,
    filename: video.filename,
    parts: etags.length,
  });
  return initialized.video;
}

async function initialize(
  deps: LinkedInVideoUploadDeps,
  owner: string,
  fileSizeBytes: number,
): Promise<z.output<typeof initializeSchema>["value"]> {
  const response = await deps.fetch(
    `${deps.restApiBaseUrl}/videos?action=initializeUpload`,
    {
      method: "POST",
      headers: deps.restHeaders(),
      body: JSON.stringify({
        initializeUploadRequest: {
          owner,
          fileSizeBytes,
          uploadCaptions: false,
          uploadThumbnail: false,
        },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `LinkedIn video upload initialization failed: ${response.status} - ${await errorText(response)}`,
    );
  }
  const parsed = initializeSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("LinkedIn video upload initialization was malformed");
  }
  return parsed.data.value;
}

/** The parts in byte order, refused unless they cover the video exactly once. */
function orderedInstructions(
  instructions: readonly Instruction[],
  sizeBytes: number,
): Instruction[] {
  const ordered = [...instructions].sort((a, b) => a.firstByte - b.firstByte);
  const contiguous = ordered.every(
    (part, index) =>
      part.lastByte >= part.firstByte &&
      part.firstByte ===
        (index === 0 ? 0 : (ordered[index - 1]?.lastByte ?? -2) + 1),
  );
  if (!contiguous || ordered.at(-1)?.lastByte !== sizeBytes - 1) {
    throw new Error(
      "LinkedIn's upload instructions do not cover the video's bytes",
    );
  }
  return ordered;
}

async function uploadParts(
  deps: LinkedInVideoUploadDeps,
  instructions: readonly Instruction[],
  chunks: AsyncIterable<Uint8Array>,
): Promise<string[]> {
  const etags: string[] = [];
  const sizes = instructions.map((part) => part.lastByte - part.firstByte + 1);
  for await (const part of partsOf(chunks, sizes)) {
    const instruction = instructions[etags.length];
    if (!instruction) {
      throw new Error(
        "The video's stored bytes do not match its recorded size",
      );
    }
    etags.push(
      await sendPart(deps, instruction.uploadUrl, part, {
        number: etags.length + 1,
        of: instructions.length,
        attempt: 1,
      }),
    );
  }
  return etags;
}

interface Gathering {
  /** The sizes of the parts still to fill, the current one first. */
  readonly sizes: readonly number[];
  readonly buffer: Uint8Array<ArrayBuffer> | undefined;
  readonly filled: number;
}

/**
 * The stream's bytes as parts of the given sizes, each yielded once full:
 * at most one part is held, plus the chunk being read.
 */
async function* partsOf(
  chunks: AsyncIterable<Uint8Array>,
  sizes: readonly number[],
): AsyncGenerator<Uint8Array<ArrayBuffer>> {
  let state: Gathering = { sizes, buffer: undefined, filled: 0 };
  for await (const chunk of chunks) {
    const taken = take(state, chunk);
    state = taken.state;
    yield* taken.ready;
  }
  if (state.sizes.length > 0) {
    throw new Error("The video's stored bytes do not match its recorded size");
  }
}

/** Fill the current part from `chunk`; the parts it completes, and what is left. */
function take(
  state: Gathering,
  chunk: Uint8Array,
): { state: Gathering; ready: Uint8Array<ArrayBuffer>[] } {
  if (chunk.byteLength === 0) return { state, ready: [] };
  const size = state.sizes[0];
  if (size === undefined) {
    throw new Error("The video's stored bytes do not match its recorded size");
  }
  const buffer = state.buffer ?? new Uint8Array(size);
  const count = Math.min(size - state.filled, chunk.byteLength);
  buffer.set(chunk.subarray(0, count), state.filled);
  const filled = state.filled + count;
  if (filled < size) {
    return { state: { sizes: state.sizes, buffer, filled }, ready: [] };
  }
  const rest = take(
    { sizes: state.sizes.slice(1), buffer: undefined, filled: 0 },
    chunk.subarray(count),
  );
  return { state: rest.state, ready: [buffer, ...rest.ready] };
}

/** Send one part; its ETag. A failed send is tried again, twice at most. */
async function sendPart(
  deps: LinkedInVideoUploadDeps,
  uploadUrl: string,
  bytes: Uint8Array<ArrayBuffer>,
  part: { number: number; of: number; attempt: number },
): Promise<string> {
  const outcome = await deps
    .fetch(uploadUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${deps.accessToken}`,
        "Content-Type": "application/octet-stream",
      },
      body: bytes,
    })
    .then(
      (response) =>
        response.ok
          ? { etag: response.headers.get("etag") ?? undefined }
          : { status: String(response.status) },
      // A part the network lost is tried again like one LinkedIn refused;
      // the last attempt's failure is what the publish reports.
      (error: unknown) => ({
        status: getErrorMessage(error),
      }),
    );
  if ("etag" in outcome) {
    if (!outcome.etag) {
      throw new Error(
        `LinkedIn video part ${part.number} of ${part.of} was uploaded without an ETag`,
      );
    }
    return outcome.etag;
  }
  if (part.attempt >= PART_ATTEMPTS) {
    throw new Error(
      `LinkedIn video part ${part.number} of ${part.of} upload failed: ${outcome.status}`,
    );
  }
  deps.logger.warn("LinkedIn video part upload failed; trying again", {
    part: part.number,
    status: outcome.status,
  });
  await deps.sleep(RETRY_DELAY_MS);
  return sendPart(deps, uploadUrl, bytes, {
    ...part,
    attempt: part.attempt + 1,
  });
}

async function finalize(
  deps: LinkedInVideoUploadDeps,
  request: { video: string; uploadToken: string; uploadedPartIds: string[] },
): Promise<void> {
  const response = await deps.fetch(
    `${deps.restApiBaseUrl}/videos?action=finalizeUpload`,
    {
      method: "POST",
      headers: deps.restHeaders(),
      body: JSON.stringify({ finalizeUploadRequest: request }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `LinkedIn video upload finalization failed: ${response.status} - ${await errorText(response)}`,
    );
  }
}

async function waitUntilAvailable(
  deps: LinkedInVideoUploadDeps,
  videoUrn: string,
  deadline: number,
): Promise<void> {
  const response = await deps.fetch(
    `${deps.restApiBaseUrl}/videos/${encodeURIComponent(videoUrn)}`,
    { method: "GET", headers: deps.restHeaders() },
  );
  if (!response.ok) {
    throw new Error(
      `LinkedIn video status check failed: ${response.status} - ${await errorText(response)}`,
    );
  }
  const parsed = videoStatusSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("LinkedIn video status was malformed");
  }
  const { status, processingFailureReason } = parsed.data;
  if (status === "AVAILABLE") return;
  if (status === "PROCESSING_FAILED") {
    throw new Error(
      `LinkedIn could not process the video: ${processingFailureReason ?? "no reason given"}`,
    );
  }
  if (deps.now() >= deadline) {
    throw new Error(
      "LinkedIn did not finish processing the video within 5 minutes",
    );
  }
  await deps.sleep(POLL_INTERVAL_MS);
  return waitUntilAvailable(deps, videoUrn, deadline);
}

const ERROR_BODY_MAX_LENGTH = 200;

/** LinkedIn's error body, cut short: it can echo auth context back. */
async function errorText(response: Response): Promise<string> {
  const text = await response.text();
  return text.length <= ERROR_BODY_MAX_LENGTH
    ? text
    : `${text.slice(0, ERROR_BODY_MAX_LENGTH)}… (truncated, ${text.length} bytes)`;
}
