/**
 * The largest A2A request body this brain reads. An A2A request here carries
 * text and small data parts, never files, and a chat message's text is capped
 * at 1,000,000 characters: this leaves room for that and its JSON envelope.
 */
export const A2A_MAX_REQUEST_BYTES: number = 2 * 1024 * 1024;

export type RequestBodyRead =
  | { status: "read"; text: string }
  | { status: "too-large" }
  | { status: "unreadable" };

/**
 * Read a request's body as text, up to a byte limit. A declared length over
 * the limit is refused unread, and a longer stream is dropped at the chunk
 * that crosses it, so an oversized body is never held whole.
 */
export async function readRequestText(
  request: Request,
  maxBytes: number,
): Promise<RequestBodyRead> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { status: "too-large" };
  }
  if (!request.body) return { status: "read", text: "" };

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    // Leaving the loop early cancels the stream: nothing more is pulled.
    for await (const chunk of request.body) {
      total += chunk.byteLength;
      if (total > maxBytes) return { status: "too-large" };
      chunks.push(chunk);
    }
  } catch {
    // A body cut off mid-read, by the client or by a stopping host's forced
    // close, is the caller's lost request, not a fault here.
    return { status: "unreadable" };
  }
  return {
    status: "read",
    text: new TextDecoder().decode(Buffer.concat(chunks)),
  };
}
