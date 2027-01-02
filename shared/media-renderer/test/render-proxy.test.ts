import { afterEach, describe, expect, it } from "bun:test";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { connect, createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createChromiumBrowserFactory, renderPdf, screenshotPng } from "../src";
import { startRenderProxy, type RenderProxy } from "../src/render-proxy";

const closing: (() => unknown)[] = [];
afterEach(async () => {
  await Promise.all(closing.splice(0).map((close) => close()));
});

async function proxied(
  names: Record<string, string> = {},
): Promise<{ proxy: RenderProxy; port: number }> {
  const proxy = await startRenderProxy({
    resolveHostname: async (name) => (names[name] ? [names[name]] : []),
  });
  closing.push(() => proxy.close());
  const port = /^--proxy-server=http:\/\/127\.0\.0\.1:(\d+)$/.exec(
    proxy.browserArgs[0] ?? "",
  )?.[1];
  return { proxy, port: Number(port) };
}

/** A server on this machine that keeps what it is asked. */
function insideServer(): { url: URL; asked: string[] } {
  const asked: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => {
      const { pathname, search } = new URL(request.url);
      asked.push(`${request.method} ${pathname}${search}`);
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="60"><rect width="300" height="60" fill="#ff0000"/></svg>',
        { headers: { "content-type": "image/svg+xml" } },
      );
    },
  });
  closing.push(() => server.stop(true));
  return { url: server.url, asked };
}

/** What comes back on a connection to the proxy that says this. */
function say(port: number, ...lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () =>
      socket.write(`${lines.join("\r\n")}\r\n\r\n`),
    );
    const answer: string[] = [];
    socket.on("data", (data) => {
      answer.push(data.toString());
      if (answer.join("").includes("\r\n\r\n")) socket.destroy();
    });
    socket.on("close", () => resolve(answer.join("")));
    socket.on("error", reject);
  });
}
const get = (port: number, url: string): Promise<string> =>
  say(port, `GET ${url} HTTP/1.1`, `Host: ${new URL(url).host}`);
const tunnel = (port: number, authority: string): Promise<string> =>
  say(port, `CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`);

describe("what a browser that renders can reach", () => {
  it("is the server of the page, while the page is rendered", async () => {
    const { proxy, port } = await proxied();
    const { url, asked } = insideServer();
    const page = new URL("/_media/post?x=1", url).href;

    expect(await get(port, page)).toStartWith("HTTP/1.1 403");
    const withdraw = proxy.allow(page);
    const other = proxy.allow(page);
    expect(await get(port, page)).toStartWith("HTTP/1.1 200");
    withdraw();
    expect(await get(port, page)).toStartWith("HTTP/1.1 200");
    other();
    expect(await get(port, page)).toStartWith("HTTP/1.1 403");
    expect(asked).toEqual(["GET /_media/post?x=1", "GET /_media/post?x=1"]);
  });

  it("is nothing else of this machine or its network, by address or by name", async () => {
    const { port } = await proxied({
      "inside.example": "10.0.0.7",
      "here.example": "127.0.0.1",
    });
    const { url, asked } = insideServer();
    for (const address of [
      url.href,
      `http://localhost:${url.port}/`,
      "http://169.254.169.254/latest/meta-data/",
      `http://here.example:${url.port}/`,
      "http://public.example/",
    ]) {
      expect(await get(port, address)).toStartWith("HTTP/1.1 403");
    }
    for (const authority of [
      url.host,
      `localhost:${url.port}`,
      `[::1]:${url.port}`,
      "inside.example:443",
      `here.example:${url.port}`,
      "nowhere.example:443",
      "not an address",
    ]) {
      expect(await tunnel(port, authority)).not.toContain(" 200 ");
    }
    expect(asked).toEqual([]);
  });

  it("is a page's own server over HTTPS too", async () => {
    const { proxy, port } = await proxied();
    const server: Server = createServer((socket) => socket.end());
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    closing.push(() => server.close());
    const address = server.address();
    if (typeof address !== "object" || !address) throw new Error("No port");
    const authority = `127.0.0.1:${address.port}`;

    expect(await tunnel(port, authority)).toStartWith("HTTP/1.1 403");
    proxy.allow(`https://${authority}/render`);
    expect(await tunnel(port, authority)).toStartWith("HTTP/1.1 200");
  });
});

it("is what every browser is started with, this machine included", async () => {
  const directory = await mkdtemp(join(tmpdir(), "proxied-chrome-"));
  closing.push(() => rm(directory, { recursive: true, force: true }));
  const executablePath = join(directory, "chrome");
  await writeFile(
    executablePath,
    `#!/bin/sh\nprintf '%s\\n' "$@" > "${directory}/args"\nexec sleep 60\n`,
  );
  await chmod(executablePath, 0o755);

  await createChromiumBrowserFactory({ executablePath, launchTimeoutMs: 400 })
    .launch()
    .catch(() => undefined);
  Bun.WebView.closeAll();

  const args = (await readFile(join(directory, "args"), "utf8")).split("\n");
  expect(args).toContainEqual(
    expect.stringMatching(/^--proxy-server=http:\/\/127\.0\.0\.1:\d+$/),
  );
  expect(args).toContain("--proxy-bypass-list=<-loopback>");
});

const chromePath = process.env["BUN_WEBVIEW_TEST_CHROME_PATH"];

describe.skipIf(!chromePath)("a page rendered in a real browser", () => {
  it("gets its own parts, and asks nothing of the server's network", async () => {
    const inside = insideServer();
    const from = (path: string): string => new URL(path, inside.url).href;
    const loaded: string[] = [];
    const page = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: (request) => {
        const { pathname } = new URL(request.url);
        loaded.push(pathname);
        return pathname === "/"
          ? new Response(
              `<!doctype html><link rel="stylesheet" href="/main.css"><style>@import url("${from("style.css")}"); body { background: url("${from("background.svg")}") }</style><img src="${from("image.svg")}"><iframe src="${from("frame")}"></iframe><svg><image href="${from("svg-image.svg")}"/></svg>`,
              { headers: { "content-type": "text/html" } },
            )
          : new Response("body { color: red }", {
              headers: { "content-type": "text/css" },
            });
      },
    });
    closing.push(() => page.stop(true));
    const browserFactory = createChromiumBrowserFactory({
      executablePath: chromePath ?? "",
    });

    await renderPdf(page.url.href, { browserFactory });
    await screenshotPng(
      page.url.href,
      { width: 320, height: 180 },
      { browserFactory },
    );

    expect(loaded.filter((path) => path === "/main.css")).not.toBeEmpty();
    expect(inside.asked).toEqual([]);
  }, 30_000);
});
