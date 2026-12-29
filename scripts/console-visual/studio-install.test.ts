import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { DEFAULT_FAVICON_SVG } from "@brains/contracts";
import { installableSite } from "../../plugins/site-builder/src/lib/installable-site";

const chrome = process.env["CONSOLE_CHROMIUM_PATH"];
const built = existsSync(
  new URL(
    "../../plugins/studio/dist/ui/studio-asset-manifest.json",
    import.meta.url,
  ),
);

/** A public site with its own app and root worker on the same origin. */
async function siteFiles(): Promise<Map<string, Response>> {
  const site = await installableSite({
    installable: {},
    site: { title: "Rover" },
    staticAssets: { "/favicon.svg": DEFAULT_FAVICON_SVG },
    publicAssets: {},
  });
  const files = new Map<string, Response>();
  files.set(
    "/",
    new Response(
      `<!doctype html><head>${site.headScripts.join("")}</head><body>Rover</body>`,
      { headers: { "Content-Type": "text/html" } },
    ),
  );
  files.set(
    "/favicon.svg",
    new Response(DEFAULT_FAVICON_SVG, {
      headers: { "Content-Type": "image/svg+xml" },
    }),
  );
  for (const [path, content] of Object.entries(site.staticAssets))
    files.set(
      path,
      new Response(content, {
        headers: {
          "Content-Type": path.endsWith(".js")
            ? "text/javascript"
            : "application/manifest+json",
        },
      }),
    );
  for (const [path, png] of Object.entries(site.generatedAssets))
    files.set(
      path,
      new Response(Buffer.from(png, "base64"), {
        headers: { "Content-Type": "image/png" },
      }),
    );
  return files;
}

/** Change the real worker while a save response and a Chat stream are still arriving. */
async function checkWorkerUpdate(
  page: Page,
  files: Map<string, Response>,
): Promise<void> {
  const path = "/studio/sw.js";
  const script = await page.request.get(new URL(path, page.url()).href);
  files.set(
    path,
    new Response(`${await script.text()}\n// next release`, {
      headers: {
        "Content-Type": "text/javascript",
        "Service-Worker-Allowed": "/studio",
        "Cache-Control": "no-cache",
      },
    }),
  );
  const finish: Array<() => void> = [];
  for (const endpoint of ["/studio/api/entities", "/api/chat"]) {
    files.set(
      endpoint,
      new Response(
        new ReadableStream({
          start(controller): void {
            controller.enqueue(new TextEncoder().encode("started"));
            finish.push(() => {
              controller.enqueue(new TextEncoder().encode("-finished"));
              controller.close();
            });
          },
        }),
      ),
    );
  }
  const replies = await page.evaluateHandle(async () => {
    const registration = await navigator.serviceWorker.ready;
    const responses = await Promise.all([
      fetch("/studio/api/entities", { method: "PUT" }),
      fetch("/api/chat", { method: "POST" }),
    ]);
    await registration.update();
    return responses;
  });
  try {
    await page.waitForFunction(
      async () => !!(await navigator.serviceWorker.ready).waiting,
      undefined,
      { timeout: 8000 },
    );
  } finally {
    for (const end of finish) end();
    for (const endpoint of ["/studio/api/entities", "/api/chat"])
      files.delete(endpoint);
  }
  expect(
    await replies.evaluate((responses) =>
      Promise.all(responses.map((response) => response.text())),
    ),
  ).toEqual(["started-finished", "started-finished"]);
  await replies.dispose();
}

test.skipIf(!chrome || !built)(
  "Chromium installs Studio beside a public site and opens its workspaces standalone",
  async () => {
    const { startFixtureServer } = await import("./fixture-server");
    const files = await siteFiles();
    const server = await startFixtureServer(files);
    const context = await chromium.launchPersistentContext("", {
      executablePath: chrome ?? "",
      viewport: null,
    });
    try {
      const browser = context.browser();
      if (!browser) throw new Error("Expected Chromium");
      const cdp = await browser.newBrowserCDPSession();
      const tab = await context.newPage();
      const site = `${server.origin}/`;
      const manifestId = `${server.origin}/studio`;
      await tab.setViewportSize({ width: 390, height: 844 });
      await tab.goto(`${manifestId}/workspaces/studio%3Aaccount`);
      await tab
        .getByRole("link", { name: /Apps & devices/ })
        .click({ timeout: 8000 });
      const install = tab.getByRole("button", { name: "Install", exact: true });
      await install.waitFor({ timeout: 8000 });
      const title = tab.getByText("Install Studio", { exact: true });
      expect(
        await title.evaluate(
          (element) => element.getBoundingClientRect().height,
        ),
      ).toBeLessThan(40);
      await tab.goto(site);
      await tab.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await cdp.send("PWA.install", {
        manifestId: site,
        installUrlOrBundleUrl: site,
      });
      // Chrome may suppress the second prompt under an already installed
      // scope. Check actual installability and distinct app identities.
      await tab.goto(manifestId);
      const session = await context.newCDPSession(tab);
      expect(await session.send("Page.getInstallabilityErrors")).toEqual({
        installabilityErrors: [],
      });
      await cdp.send("PWA.install", {
        manifestId,
        installUrlOrBundleUrl: manifestId,
      });
      await cdp.send("PWA.changeAppUserSettings", {
        manifestId,
        displayMode: "standalone",
      });
      const [page] = await Promise.all([
        context.waitForEvent("page"),
        cdp.send("PWA.launch", { manifestId }),
      ]);
      await page.waitForSelector("[data-studio-home]");
      await page.waitForFunction(
        async () =>
          (
            await navigator.serviceWorker.getRegistration("/studio")
          )?.active?.scriptURL.endsWith("/studio/sw.js"),
        undefined,
        { timeout: 5000 },
      );
      for (const [width, height] of [
        [390, 844],
        [768, 1024],
        [1280, 800],
      ] as const) {
        await page.setViewportSize({ width, height });
        for (const [path, selector] of [
          ["/studio", "[data-studio-home]"],
          [
            "/studio/entities/posts/field-notes",
            ".studio-editor-head-save-status",
          ],
          ["/chat?session=responsive", ".studio-chat-message"],
          [
            "/studio/workspaces/studio%3Aaccount?section=profile",
            "#account-profile",
          ],
        ] as const) {
          await page.goto(`${server.origin}${path}`, {
            waitUntil: "domcontentloaded",
          });
          const control = await page.waitForSelector(`${selector}:visible`, {
            timeout: 5000,
          });
          if (path.startsWith("/chat") || path.startsWith("/studio/entities")) {
            expect(
              await control.evaluate((element) => {
                const box = element.getBoundingClientRect();
                return box.top >= 0 && box.bottom <= innerHeight;
              }),
            ).toBe(true);
          }
          expect(
            await page.evaluate(
              () => navigator.serviceWorker.controller?.scriptURL,
            ),
          ).toBe(
            `${server.origin}${path.startsWith("/chat") ? "/site-sw.js" : "/studio/sw.js"}`,
          );
          expect(
            await page.evaluate(() => ({
              standalone: matchMedia("(display-mode: standalone)").matches,
              width: document.documentElement.scrollWidth,
            })),
          ).toEqual({ standalone: true, width });
        }
      }
      await checkWorkerUpdate(page, files);
      const cached = await page.evaluate(async () => {
        const names = await caches.keys();
        return (
          await Promise.all(
            names.map(async (name) =>
              (await (await caches.open(name)).keys()).map((request) => ({
                name,
                path: new URL(request.url).pathname,
              })),
            ),
          )
        ).flat();
      });
      expect(cached.filter((item) => item.name.startsWith("studio-"))).toEqual([
        { name: expect.stringMatching(/^studio-/), path: "/studio/offline" },
      ]);
      expect(
        cached.filter((item) =>
          /^\/(?:chat|auth|api|login|studio(?:$|\/(?:entities|api|workspaces)))/.test(
            item.path,
          ),
        ),
      ).toEqual([]);
      await context.setOffline(true);
      await page.goto(manifestId);
      const retry = page.getByRole("link", { name: "Try again" });
      await retry.waitFor();
      await context.setOffline(false);
      await retry.click();
      await page.waitForSelector("[data-studio-home]");
    } finally {
      await context.close();
      await server.stop();
    }
  },
  60_000,
);
