import type { TestBrain } from "./brain";

/** A test brain answering on a real port, as a deployed brain does. */
export interface ServedBrain {
  /** Its address, as `brain vault --address` takes it. */
  address: string;
  stop(): Promise<void>;
}

/**
 * Serve a test brain over HTTP on a free port, for a client that runs as a
 * process of its own. Close the brain before stopping the server: closing it
 * answers the asks for changes it holds.
 */
export function serveBrain(
  brain: TestBrain,
  /** A certificate and key, as PEM: served over HTTPS, as a deployed brain is. */
  tls?: { cert: string; key: string },
): ServedBrain {
  const server = Bun.serve({
    port: 0,
    ...(tls && { tls }),
    // As the brain's own host has it: the change feed holds an ask for 25 s.
    idleTimeout: 255,
    fetch: async (request) => {
      const { pathname, search } = new URL(request.url);
      const body = new Uint8Array(await request.arrayBuffer());
      // A client that goes away is not waited for, as a real host does not.
      const gone = new Promise<undefined>((resolveGone) => {
        request.signal.addEventListener("abort", () => resolveGone(undefined));
      });
      const answer = await Promise.race([
        brain.fetch({
          url: `https://brain.example${pathname}${search}`,
          method: request.method,
          headers: headersFor(request),
          body,
        }),
        gone,
      ]);
      if (answer === undefined) return new Response(null, { status: 499 });
      return new Response(new Uint8Array(answer.body), {
        status: answer.status,
        headers: answer.headers,
      });
    },
  });
  return {
    address: `${tls ? "https" : "http"}://localhost:${server.port}`,
    stop: (): Promise<void> => server.stop(true),
  };
}

/**
 * The request's headers as the brain is asked them: a WebDAV Destination
 * names this server, which the brain sees as https://brain.example, as it
 * sees the request itself.
 */
function headersFor(request: Request): Record<string, string> {
  const headers = Object.fromEntries(request.headers);
  const destination = headers["destination"];
  if (destination !== undefined && URL.canParse(destination)) {
    const { pathname, search } = new URL(destination);
    headers["destination"] = `https://brain.example${pathname}${search}`;
  }
  return headers;
}
