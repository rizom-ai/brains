import { beforeEach, describe, expect, it } from "bun:test";
import { siteWorkerSource } from "../../src/lib/installable-site";

const ORIGIN = "https://site.test";

/** Cache storage as a worker sees it, kept in memory. */
class MemoryCache {
  readonly entries = new Map<string, Response>();
  async match(request: Request | string): Promise<Response | undefined> {
    const url = typeof request === "string" ? request : request.url;
    return this.entries.get(url)?.clone();
  }
  async put(request: Request | string, response: Response): Promise<void> {
    const url = typeof request === "string" ? request : request.url;
    this.entries.set(url, response);
  }
  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async delete(request: Request | string): Promise<boolean> {
    const url = typeof request === "string" ? request : request.url;
    return this.entries.delete(url);
  }
}

class MemoryCaches {
  readonly stores = new Map<string, MemoryCache>();
  async open(name: string): Promise<MemoryCache> {
    const store = this.stores.get(name) ?? new MemoryCache();
    this.stores.set(name, store);
    return store;
  }
  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
  async match(request: Request): Promise<Response | undefined> {
    for (const store of this.stores.values()) {
      const found = await store.match(request);
      if (found) return found;
    }
    return undefined;
  }
}

type Handler = (event: {
  request: Request;
  respondWith(response: Promise<Response>): void;
  waitUntil(work: Promise<unknown>): void;
}) => void;

interface Worker {
  caches: MemoryCaches;
  online: boolean;
  served: Map<string, () => Response>;
  fetched: string[];
  fetch(request: Request): Promise<Response | undefined>;
  activate(): Promise<void>;
}

/** The worker's source run with a fake network and cache storage. */
function startWorker(): Worker {
  const listeners = new Map<string, Handler>();
  const worker: Worker = {
    caches: new MemoryCaches(),
    online: true,
    served: new Map(),
    fetched: [],
    fetch: async (request) => {
      let answer: Promise<Response> | undefined;
      const pending: Promise<unknown>[] = [];
      listeners.get("fetch")?.({
        request,
        respondWith: (response) => {
          answer = response;
        },
        waitUntil: (work) => {
          pending.push(work);
        },
      });
      const response = await answer;
      await Promise.all(pending);
      return response;
    },
    activate: async () => {
      const pending: Promise<unknown>[] = [];
      listeners.get("activate")?.({
        request: new Request(ORIGIN),
        respondWith: () => undefined,
        waitUntil: (work) => {
          pending.push(work);
        },
      });
      await Promise.all(pending);
    },
  };
  const self = {
    location: new URL(`${ORIGIN}/site-sw.js`),
    addEventListener: (type: string, handler: Handler): void => {
      listeners.set(type, handler);
    },
    skipWaiting: (): Promise<void> => Promise.resolve(),
    clients: { claim: (): Promise<void> => Promise.resolve() },
  };
  const network = async (input: Request | string): Promise<Response> => {
    const request = typeof input === "string" ? new Request(input) : input;
    worker.fetched.push(request.url);
    if (!worker.online) throw new TypeError("Failed to fetch");
    const answer = worker.served.get(request.url);
    return answer ? answer() : new Response("missing", { status: 404 });
  };
  new Function("self", "caches", "fetch", siteWorkerSource())(
    self,
    worker.caches,
    network,
  );
  return worker;
}

const page = (body: string, cacheControl?: string) => (): Response =>
  new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...(cacheControl && { "Cache-Control": cacheControl }),
    },
  });

/** The worker's answer to a request it must answer. */
async function answer(worker: Worker, request: Request): Promise<Response> {
  const response = await worker.fetch(request);
  if (!response) throw new Error(`not answered: ${request.url}`);
  return response;
}

const navigate = (path: string): Request =>
  new Request(`${ORIGIN}${path}`, { mode: "navigate" });

describe("the site's worker", () => {
  let worker: Worker;
  beforeEach(() => {
    worker = startWorker();
  });

  it("reads a page from the network, and from its copy once offline", async () => {
    worker.served.set(
      `${ORIGIN}/essay/`,
      page("fresh", "public, max-age=3600"),
    );
    expect(await (await answer(worker, navigate("/essay/"))).text()).toBe(
      "fresh",
    );
    worker.online = false;
    expect(await (await answer(worker, navigate("/essay/"))).text()).toBe(
      "fresh",
    );
  });

  it("always asks the network first while online", async () => {
    worker.served.set(`${ORIGIN}/essay/`, page("old", "no-cache"));
    await worker.fetch(navigate("/essay/"));
    worker.served.set(`${ORIGIN}/essay/`, page("new", "no-cache"));
    expect(await (await answer(worker, navigate("/essay/"))).text()).toBe(
      "new",
    );
  });

  it("keeps nothing the brain marks private or not to be stored, or leaves unmarked", async () => {
    worker.served.set(`${ORIGIN}/studio/`, page("signed in", "no-store"));
    worker.served.set(
      `${ORIGIN}/dashboard/`,
      page("mine", "private, no-store"),
    );
    worker.served.set(`${ORIGIN}/chat/`, page("unmarked"));
    for (const path of ["/studio/", "/dashboard/", "/chat/"])
      await worker.fetch(navigate(path));
    worker.online = false;
    for (const path of ["/studio/", "/dashboard/", "/chat/"]) {
      const response = await answer(worker, navigate(path));
      expect(await response.text()).not.toMatch(/signed in|mine|unmarked/);
    }
  });

  it("shows a page never opened here as offline, not as a browser error", async () => {
    worker.online = false;
    const response = await answer(worker, navigate("/never/"));
    expect(response.status).toBe(503);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(await response.text()).toContain("offline");
  });

  it("serves a versioned file from its copy without asking again", async () => {
    const url = `${ORIGIN}/scripts/paperstage.js?v=abc123`;
    worker.served.set(
      url,
      () =>
        new Response("script", {
          headers: { "Cache-Control": "no-cache" },
        }),
    );
    await worker.fetch(new Request(url));
    worker.fetched.length = 0;
    expect(await (await answer(worker, new Request(url))).text()).toBe(
      "script",
    );
    expect(worker.fetched).toEqual([]);
  });

  it("keeps a picture for offline, and leaves other sites' requests and writes to the browser", async () => {
    const picture = `${ORIGIN}/images/star.png`;
    worker.served.set(
      picture,
      () =>
        new Response("png", {
          headers: { "Cache-Control": "public, max-age=3600" },
        }),
    );
    await worker.fetch(new Request(picture));
    worker.online = false;
    expect(await (await answer(worker, new Request(picture))).text()).toBe(
      "png",
    );

    expect(
      await worker.fetch(
        new Request(`${ORIGIN}/paperstage/draw`, { method: "POST" }),
      ),
    ).toBeUndefined();
    expect(
      await worker.fetch(new Request("https://elsewhere.test/track.js")),
    ).toBeUndefined();
  });

  it("drops the copies of an older worker when it takes over", async () => {
    await worker.caches.open("site-pages-old");
    await worker.caches.open("someone-elses");
    await worker.activate();
    const names = await worker.caches.keys();
    expect(names).not.toContain("site-pages-old");
    expect(names).toContain("someone-elses");
  });
});
