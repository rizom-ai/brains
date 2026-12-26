import { expect, it } from "bun:test";
import { studioAppHead, studioAppRoutes } from "../src/installable";

const origin = "https://brain.test";
const base = "/tools/author";
const identity = (): { name: string; hasChat: boolean } => ({
  name: "Brain",
  hasChat: true,
});

it("never registers over a site's root worker", () => {
  expect(
    studioAppRoutes("", identity).some((route) => route.path === "/sw.js"),
  ).toBe(false);
  expect(studioAppHead("", "n")).not.toContain("serviceWorker");
  expect(studioAppHead(base, "n")).toContain("serviceWorker.register");
});

it("never renders push text or navigates to an untrusted destination", async () => {
  const route = studioAppRoutes(base, identity).find(
    (entry) => entry.path === `${base}/sw.js`,
  );
  if (!route) throw new Error("No worker");
  const script = await route.handler(new Request(origin + route.path));
  const shown: unknown[] = [];
  const opened: string[] = [];
  interface Event {
    data: { text: () => string };
    notification: { data: string; close: () => void };
    waitUntil: (task: Promise<void>) => void;
  }
  const listeners = new Map<string, (event: Event) => void>();
  const badges: unknown[][] = [];
  const worker = {
    navigator: {
      setAppBadge: async (...args: unknown[]): Promise<void> => {
        badges.push(args);
        if (badges.length === 2) throw new Error("Badging blocked");
      },
    },
    registration: {
      scope: origin + base,
      showNotification: async (
        title: string,
        options: unknown,
      ): Promise<void> => {
        shown.push({ title, options });
      },
    },
    clients: {
      openWindow: async (url: string): Promise<void> => {
        opened.push(url);
      },
    },
    addEventListener: (
      name: string,
      listener: (event: Event) => void,
    ): void => {
      listeners.set(name, listener);
    },
  };
  new Function("self", await script.text())(worker);
  const tasks: Promise<void>[] = [];
  for (const data of [
    "inbox",
    "approval",
    "test",
    "https://outside.example/private-title",
  ]) {
    const event: Event = {
      data: { text: () => data },
      notification: { data, close: () => undefined },
      waitUntil: (task) => tasks.push(task),
    };
    listeners.get("push")?.(event);
    listeners.get("notificationclick")?.(event);
  }
  await Promise.all(tasks);
  // All three reminders use the same numeric flag, never an unread count.
  expect(badges).toEqual([[1], [1], [1]]);
  expect(shown).toHaveLength(3);
  expect(shown[2]).toMatchObject({
    title: "Studio",
    options: {
      body: "Test notification. This device can receive reminders.",
      data: "test",
      tag: "studio-test",
      renotify: false,
    },
  });
  expect(shown[0]).toMatchObject({
    title: "Studio",
    options: { body: "Open Studio to review what needs your attention." },
  });
  expect(JSON.stringify(shown)).not.toContain("private-title");
  expect(opened).toEqual([
    `${origin}${base}/workspaces/unified-inbox%3Ainbox`,
    `${origin}/chat`,
    `${origin}${base}/workspaces/studio%3Aaccount?section=notifications`,
  ]);
});

type Handler = (event: {
  request?: Request;
  waitUntil(work: Promise<void>): void;
  respondWith(response: Promise<Response>): void;
}) => void;

it("only handles Studio shell navigations, and never stores the network answer", async () => {
  const path = `${base}/sw.js`;
  const route = studioAppRoutes(base, identity).find(
    (route) => route.path === path,
  );
  if (!route) throw new Error("No Studio worker");
  const script = await route.handler(new Request(origin + path));
  expect(script.headers.get("Service-Worker-Allowed")).toBe(base);
  expect(script.headers.get("Cache-Control")).toBe("no-cache");
  expect(script.headers.get("Content-Type")).toContain("javascript");
  const listeners = new Map<string, Handler>();
  const self = {
    location: new URL(origin + path),
    registration: { scope: origin + base },
    addEventListener(name: string, handler: Handler): void {
      listeners.set(name, handler);
    },
  };
  let online = true;
  const network = async (): Promise<Response> => {
    if (!online) throw new TypeError("unreachable");
    return new Response("live", { status: 401 });
  };
  const entries = new Map<string, Response>();
  const cache = {
    async put(key: string, value: Response): Promise<void> {
      entries.set(key, value);
    },
    async match(key: string): Promise<Response | undefined> {
      return entries.get(key)?.clone();
    },
  };
  const caches = {
    async open(name: string): Promise<typeof cache> {
      expect(name).toStartWith("studio-");
      return cache;
    },
  };
  new Function("self", "caches", "fetch", await script.text())(
    self,
    caches,
    network,
  );
  const pending: Promise<void>[] = [];
  const waitUntil = (work: Promise<void>): void => {
    pending.push(work);
  };
  listeners.get("install")?.({ waitUntil, respondWith: () => {} });
  await Promise.all(pending);
  const request = (
    url: string,
    mode: RequestMode = "navigate",
    method = "GET",
  ): Promise<Response> | undefined => {
    let answer: Promise<Response> | undefined;
    listeners.get("fetch")?.({
      request: new Request(new URL(url, origin), { mode, method }),
      waitUntil,
      respondWith(response) {
        answer = response;
      },
    });
    return answer;
  };
  for (const ignored of [
    "/chat",
    "/login",
    `${base}-config`,
    `${base}/api/types`,
    `${base}/assets/app.js`,
    `${base}/icons/icon-192.png`,
    path,
    `https://other.test${base}`,
  ])
    expect(request(ignored)).toBeUndefined();
  expect(request(base, "cors")).toBeUndefined();
  expect(request(base, "navigate", "POST")).toBeUndefined();
  expect((await request(base))?.status).toBe(401);
  online = false;
  for (const destination of [
    base,
    `${base}/`,
    `${base}/entities/note/a%2Fb`,
    `${base}/workspaces/studio%3Aaccount`,
    `${base}/groups/people`,
    `${base}/images`,
    `${base}/documents?id=example`,
  ]) {
    const offline = await request(destination);
    expect(offline?.status).toBe(503);
    expect(await offline?.text()).toContain("Try again");
  }
  online = true;
  expect(await (await request(base))?.text()).toBe("live");
  expect([...entries.keys()]).toEqual([`${origin}${base}/offline`]);
  expect(listeners.has("activate")).toBe(false);
});
