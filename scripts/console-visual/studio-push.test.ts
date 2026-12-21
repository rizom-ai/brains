import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

const chrome = process.env["CONSOLE_CHROMIUM_PATH"];
const built = existsSync(
  new URL(
    "../../plugins/studio/dist/ui/studio-asset-manifest.json",
    import.meta.url,
  ),
);

test.skipIf(!chrome || !built)(
  "Studio requests notification permission only from Account and unsubscribes on this device",
  async () => {
    const { startFixtureServer } = await import("./fixture-server");
    const server = await startFixtureServer();
    const browser = await chromium.launch({ executablePath: chrome ?? "" });
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      const actions: unknown[] = [];
      await page.route("**/studio/api/push", async (route) => {
        const body: unknown = route.request().postDataJSON();
        actions.push(body);
        await route.fulfill({
          json: {
            available: true,
            publicKey: "test-key",
            inbox: true,
            approvals: true,
            enabled: actions.length === 2,
          },
        });
      });
      await page.addInitScript(() => {
        const record = (value: string): void => {
          document.documentElement.dataset["lastPushAction"] = value;
        };
        Object.defineProperty(navigator, "clearAppBadge", {
          value: async () => {
            const root = document.documentElement;
            root.dataset["badgeClears"] = String(
              Number(root.dataset["badgeClears"] ?? 0) + 1,
            );
          },
        });
        Object.defineProperty(Notification, "requestPermission", {
          value: async () => {
            record("permission");
            return "granted";
          },
        });
        const device = {
          endpoint: "https://web.push.apple.com/example",
          toJSON: (): PushSubscriptionJSON => ({
            endpoint: "https://web.push.apple.com/example",
            keys: { auth: "a", p256dh: "b" },
          }),
          unsubscribe: async (): Promise<boolean> => {
            record("unsubscribed");
            return true;
          },
        };
        let current: typeof device | null = null;
        Object.defineProperties(PushManager.prototype, {
          getSubscription: { value: async () => current },
          subscribe: {
            value: async (options: PushSubscriptionOptionsInit) => {
              if (
                document.documentElement.dataset["lastPushAction"] !==
                  "permission" ||
                !options.userVisibleOnly ||
                options.applicationServerKey !== "test-key"
              )
                throw Error("Unexpected subscription");
              current = device;
              return device;
            },
          },
        });
      });
      await page.goto(`${server.origin}/studio`);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await page.goto(`${server.origin}/studio/workspaces/studio%3Aaccount`);
      const button = page.getByRole("button", { name: /Studio notifications/ });
      const notifications = page.getByRole("link", { name: /Notifications/ });
      await notifications.waitFor({ timeout: 8000 });
      expect(await notifications.innerText()).toContain("Off");
      expect(await button.isVisible()).toBe(false);
      await notifications.click();
      await button.waitFor({ timeout: 8000 });
      const clears = (): Promise<string | null> =>
        page.locator("html").getAttribute("data-badge-clears");
      expect(await clears()).toBe("1");
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "hidden",
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(await clears()).toBe("1");
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "visible",
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(await clears()).toBe("2");
      expect(actions).toEqual([{ action: "status", endpoint: null }]);
      expect(
        await page.locator("html").getAttribute("data-last-push-action"),
      ).toBeNull();
      await button.click();
      await page
        .locator(
          '[aria-label="Turn off Studio notifications"][aria-pressed="true"]',
        )
        .waitFor({ timeout: 5000 });
      expect(actions[1]).toEqual({
        action: "enable",
        subscription: {
          endpoint: "https://web.push.apple.com/example",
          keys: { auth: "a", p256dh: "b" },
        },
      });
      await page.getByRole("button", { name: "Back to Account" }).click();
      await notifications.waitFor();
      expect(await notifications.innerText()).toMatch(/\bOn$/);
      expect(
        await notifications.evaluate((el) => document.activeElement === el),
      ).toBe(true);
      await page.setViewportSize({ width: 844, height: 390 });
      await notifications.click();
      await button.waitFor();
      // The account heading must not push the control under the phone tabs.
      const box = await button.boundingBox();
      expect(box?.y).toBeGreaterThanOrEqual(56);
      expect(box && box.y + box.height).toBeLessThanOrEqual(390 - 64);
      await page.setViewportSize({ width: 390, height: 844 });
      await button.click();
      await page
        .locator('html[data-last-push-action="unsubscribed"]')
        .waitFor({ timeout: 5000 });
      expect(actions[2]).toEqual({ action: "disable" });
      expect(await clears()).toBe("3");
      expect(await button.getAttribute("aria-pressed")).toBe("false");
    } finally {
      await browser.close();
      await server.stop();
    }
  },
  30000,
);
