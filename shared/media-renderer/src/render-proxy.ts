import {
  createServer,
  request as requestFrom,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { connect } from "node:net";
import type { Duplex } from "node:stream";
import {
  checkPublicHttpsUrl,
  type ResolveHostname,
} from "@brains/utils/safe-public-fetch";

export interface RenderProxyOptions {
  resolveHostname?: ResolveHostname | undefined;
}

/** What the browser reaches the world through while it renders. */
export interface RenderProxy {
  /** What the browser is started with to send everything through here. */
  readonly browserArgs: readonly string[];
  /** Lets the browser reach this page's own server, until told otherwise. */
  allow(pageUrl: string): () => void;
  close(): Promise<void>;
}

/** Where a request goes: a host and port that a connection can be made to. */
interface Destination {
  host: string;
  port: number;
}

/**
 * A page being rendered shows text that anyone who writes to the brain can
 * set, so an address in it is an untrusted one. The browser asks for whatever
 * the page names, in a picture, a style or a frame, and sends all of it
 * through this proxy. It connects to the servers of the pages being rendered
 * and to public addresses over HTTPS, checked as every other fetch of an
 * untrusted address is; not to this machine or its network.
 */
export async function startRenderProxy(
  options: RenderProxyOptions = {},
): Promise<RenderProxy> {
  /** The pages' own servers, each as often as a page of it is rendered. */
  const pages = new Map<string, number>();

  const destinationOf = async (url: URL): Promise<Destination | undefined> => {
    const own = destinationIn(url);
    if (pages.has(keyOf(own))) return own;
    try {
      const { addresses } = await checkPublicHttpsUrl(
        url,
        options.resolveHostname,
      );
      return { host: addresses[0], port: own.port };
    } catch {
      // Not public, not HTTPS, or a name that leads nowhere.
      return undefined;
    }
  };

  const server = createServer((request, response) => {
    void passOn(request, response, destinationOf);
  });
  server.on("connect", (request: IncomingMessage, client: Duplex) => {
    void openTunnel(request.url ?? "", client, destinationOf);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  // It is there for the browser, and keeps no process from ending.
  server.unref();
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("The render proxy did not bind to a TCP port");
  }

  return {
    browserArgs: [
      `--proxy-server=http://127.0.0.1:${address.port}`,
      // Chrome passes its proxy by for this machine unless it is told not to.
      "--proxy-bypass-list=<-loopback>",
    ],
    allow: (pageUrl): (() => void) => {
      const key = keyOf(destinationIn(new URL(pageUrl)));
      pages.set(key, (pages.get(key) ?? 0) + 1);
      return () => {
        const others = (pages.get(key) ?? 1) - 1;
        if (others > 0) pages.set(key, others);
        else pages.delete(key);
      };
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

let shared: Promise<RenderProxy> | undefined;

/** One for the process, as its browser is: that keeps what it started with. */
export function sharedRenderProxy(): Promise<RenderProxy> {
  shared ??= startRenderProxy().catch((error: unknown) => {
    // The next render tries again.
    shared = undefined;
    throw error;
  });
  return shared;
}

type FindDestination = (url: URL) => Promise<Destination | undefined>;

/** A request over plain HTTP, which comes with its whole address. */
async function passOn(
  request: IncomingMessage,
  response: ServerResponse,
  destinationOf: FindDestination,
): Promise<void> {
  const url = URL.parse(request.url ?? "");
  const destination = url && (await destinationOf(url));
  if (!url || !destination) {
    response.writeHead(403).end();
    return;
  }
  const passed = requestFrom(
    {
      ...destination,
      method: request.method,
      path: `${url.pathname}${url.search}`,
      headers: request.headers,
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    },
  );
  passed.on("error", () => {
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
  response.on("close", () => passed.destroy());
  request.pipe(passed);
}

/** An HTTPS connection: the browser says to where, and talks to it itself. */
async function openTunnel(
  authority: string,
  client: Duplex,
  destinationOf: FindDestination,
): Promise<void> {
  client.on("error", () => client.destroy());
  const url = URL.parse(`https://${authority}`);
  const destination = url && (await destinationOf(url));
  if (!destination) {
    client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    return;
  }
  const server = connect(destination, () => {
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    server.pipe(client);
    client.pipe(server);
  });
  server.on("error", () => client.destroy());
  client.on("close", () => server.destroy());
}

/** As the URL has it: by name, unless it names an address. */
function destinationIn(url: URL): Destination {
  return {
    host: url.hostname.replace(/^\[(.*)\]$/, "$1"),
    port: Number(url.port || (url.protocol === "https:" ? 443 : 80)),
  };
}

function keyOf({ host, port }: Destination): string {
  return `${host} ${port}`;
}
