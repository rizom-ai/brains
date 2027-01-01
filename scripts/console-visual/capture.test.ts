import { afterEach, describe, expect, it } from "bun:test";
import { chromeBackend, chromeProfile } from "../accessibility/browser";
import {
  openCapturePage,
  rememberInteraction,
  restoreInteraction,
  settleVisualCapture,
} from "./capture";
import { FIXED_NOW } from "./options";

const CHROMIUM_PATH = process.env["CONSOLE_CHROMIUM_PATH"];

describe.skipIf(!CHROMIUM_PATH)("openCapturePage", () => {
  // A page that left the year out of this year's dates drew every one of them
  // differently from January on.
  it("holds the page at one moment, however it asks for the time", async () => {
    using server = Bun.serve({
      port: 0,
      fetch: () =>
        new Response("<!doctype html>", {
          headers: { "content-type": "text/html" },
        }),
    });
    const origin = `http://127.0.0.1:${server.port}`;
    const view = await openCapturePage(
      { width: 400, height: 300 },
      chromeBackend(CHROMIUM_PATH ?? ""),
      origin,
      "conversation",
    );
    try {
      await view.navigate(origin);
      const times = await view.evaluate<unknown[]>(
        `[Date.now(), new Date().getTime(), Date.parse(Date()), new Date(0).getTime(), new Date(2020, 1, 3).getMonth(), new Date() instanceof Date]`,
      );
      expect(times).toEqual([FIXED_NOW, FIXED_NOW, FIXED_NOW, 0, 1, true]);
    } finally {
      view.close();
    }
  });
});

describe.skipIf(!CHROMIUM_PATH)("settleVisualCapture", () => {
  let view: Bun.WebView | undefined;
  afterEach(() => {
    view?.close();
    view = undefined;
  });

  it("finishes a transition already running, so the capture shows its end", async () => {
    view = new Bun.WebView({
      width: 400,
      height: 300,
      backend: chromeBackend(CHROMIUM_PATH ?? ""),
      dataStore: chromeProfile(),
    });
    await view.navigate(
      "data:text/html,<div id=box style='width:80px;height:80px;border:4px solid rgb(0, 0, 0);transition:border-color 10s linear'></div>",
    );
    // A control enabled once its data loads starts a transition before the
    // capture settles: that transition must not still be under way.
    await view.evaluate(`(async () => {
      const box = document.getElementById("box");
      getComputedStyle(box).borderColor;
      box.style.borderColor = "rgb(255, 255, 255)";
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`);
    await settleVisualCapture(view);
    expect(
      await view.evaluate<string>(
        `getComputedStyle(document.getElementById("box")).borderTopColor`,
      ),
    ).toBe("rgb(255, 255, 255)");
  });
});

describe.skipIf(!CHROMIUM_PATH)(
  "rememberInteraction and restoreInteraction",
  () => {
    let view: Bun.WebView | undefined;
    let server: ReturnType<typeof Bun.serve> | undefined;
    afterEach(() => {
      view?.close();
      view = undefined;
      void server?.stop(true);
      server = undefined;
    });

    // Served over HTTP: Chrome tracks no hover on a data: page. The link sits
    // far below, so restoring focus to it would scroll if it were allowed to.
    async function open(): Promise<Bun.WebView> {
      server = Bun.serve({
        port: 0,
        fetch: () =>
          new Response(
            "<!doctype html><button id=b style='position:fixed;left:0;top:0;width:200px;height:100px'>Go</button><textarea id=t></textarea><div style='height:3000px'></div><a id=a href=#>Link</a>",
            { headers: { "content-type": "text/html" } },
          ),
      });
      const page = new Bun.WebView({
        width: 400,
        height: 300,
        backend: chromeBackend(CHROMIUM_PATH ?? ""),
        dataStore: chromeProfile(),
      });
      await page.navigate(`http://127.0.0.1:${server.port}/`);
      return page;
    }

    async function hoverButton(page: Bun.WebView): Promise<void> {
      await page.cdp("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: 10,
        y: 10,
      });
      // Hover follows the pointer a few frames later.
      await page.evaluate(`new Promise((resolve) => {
      const until = performance.now() + 2000;
      const tick = () =>
        document.getElementById("b").matches(":hover") || performance.now() > until
          ? resolve(undefined)
          : requestAnimationFrame(tick);
      tick();
    })`);
      expect(
        await page.evaluate<boolean>(
          `document.getElementById("b").matches(":hover")`,
        ),
      ).toBe(true);
    }

    it("gives back the focus the surface had before the checks moved it, without scrolling, and parks the pointer off the page", async () => {
      view = await open();
      // The surface left focus on a control below the fold, scrolled back
      // to the top, as a long page does after its flow.
      await view.evaluate(
        `document.getElementById("a").focus({ preventScroll: true })`,
      );
      const ring = await view.evaluate<boolean>(
        `document.getElementById("a").matches(":focus-visible")`,
      );
      await rememberInteraction(view);
      // Checks then move focus elsewhere, scroll back, and hover a control.
      await view.evaluate(
        `(document.getElementById("t").focus(), scrollTo(0, 0))`,
      );
      await hoverButton(view);

      await restoreInteraction(view);

      expect(
        await view.evaluate<string>(`document.activeElement?.id ?? ""`),
      ).toBe("a");
      expect(
        await view.evaluate<boolean>(
          `document.activeElement.matches(":focus-visible")`,
        ),
      ).toBe(ring);
      expect(await view.evaluate<number>(`scrollY`)).toBe(0);
      expect(
        await view.evaluate<number>(
          `document.querySelectorAll(":hover").length`,
        ),
      ).toBe(0);
    });

    it("leaves nothing focused when nothing was before the checks", async () => {
      view = await open();
      await rememberInteraction(view);
      await view.evaluate(`document.getElementById("t").focus()`);
      await hoverButton(view);

      await restoreInteraction(view);

      expect(
        await view.evaluate<string>(`document.activeElement?.tagName ?? ""`),
      ).toBe("BODY");
      expect(
        await view.evaluate<number>(
          `document.querySelectorAll(":hover").length`,
        ),
      ).toBe(0);
    });
  },
);
