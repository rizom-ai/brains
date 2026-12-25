const MB = 1024 * 1024;

/**
 * The largest request body a route is handed unless it declares its own
 * `maxBodyBytes`. Bun's default is 128 MB for every route, which an anonymous
 * request could make the brain hold.
 */
export const DEFAULT_MAX_BODY_BYTES: number = MB;

const tooLarge = (maxBytes: number): Response =>
  Response.json(
    {
      error: `This request is too large: the limit is ${Math.floor(maxBytes / MB)} MB.`,
    },
    // The rest of the body is not read. Without closing, the connection waits
    // for it, and holds up a shutdown.
    {
      status: 413,
      headers: { "Cache-Control": "no-store", Connection: "close" },
    },
  );

/**
 * Run a route with a request whose body is at most `maxBytes`. A longer named
 * length is refused before the route runs. A body that names none is cut off
 * where it crosses the limit, and the answer is the refusal, whatever the
 * route made of the read that failed.
 */
export async function withinBodyLimit(
  request: Request,
  maxBytes: number,
  run: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  const declared = request.headers.get("content-length");
  // The HTTP server itself holds a body to the length it names.
  if (declared !== null)
    return Number(declared) > maxBytes ? tooLarge(maxBytes) : run(request);
  if (!request.body) return run(request);

  let read = 0;
  const counted = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller): void {
        read += chunk.byteLength;
        if (read > maxBytes) controller.error(new Error("Body too large"));
        else controller.enqueue(chunk);
      },
    }),
  );
  try {
    const response = await run(
      new Request(request, { body: counted, signal: request.signal }),
    );
    return read > maxBytes ? tooLarge(maxBytes) : response;
  } catch (error) {
    if (read > maxBytes) return tooLarge(maxBytes);
    throw error;
  }
}
