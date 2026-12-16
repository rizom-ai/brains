import { describe, expect, it } from "bun:test";
import { waitUntil } from "@brains/test-utils";
import {
  MediaRenderError,
  renderPdf,
  screenshotPng,
  type BrowserFactory,
  type MediaBrowser,
  type MediaPage,
  type ViewportOptions,
} from "../src";
import { deferred } from "@brains/utils/deferred";

const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pdfBuffer = Buffer.from("%PDF-1.7\n%test");

/**
 * A mocked operation that outlasts the render timeout under test.
 *
 * The duration is the point here — the tests set `timeoutMs` well below it and
 * assert the timeout fires — so this is a real sleep rather than a wait for a
 * condition. Named so the call site says why it takes time.
 */
const RENDER_TIMEOUT_OVERRUN_MS = 100;
async function longerThanRenderTimeout(): Promise<void> {
  await Bun.sleep(RENDER_TIMEOUT_OVERRUN_MS);
}

/**
 * Whether `work` is still unsettled after a window.
 *
 * Asserting that something has *not* happened needs a duration: there is no
 * condition to wait for, only time in which it did not occur.
 */
async function stillPendingAfter(
  work: Promise<unknown>,
  windowMs: number,
): Promise<"settled" | "pending"> {
  return Promise.race([
    work.then(() => "settled" as const),
    Bun.sleep(windowMs).then(() => "pending" as const),
  ]);
}

class FakePage implements MediaPage {
  private readonly screenshotData: Buffer;
  private readonly pdfData: Buffer;
  public gotoCalls: Array<{
    url: string;
    options: {
      waitUntil: "load" | "domcontentloaded" | "networkidle";
      timeout: number;
    };
  }> = [];
  public closed = false;
  public printed = false;
  /** What the page's own readiness resolves to; null when it declares none. */
  public readiness: Promise<unknown> = Promise.resolve(null);
  public evaluated: string[] = [];

  constructor(screenshotData: Buffer = pngBuffer, pdfData: Buffer = pdfBuffer) {
    this.screenshotData = screenshotData;
    this.pdfData = pdfData;
  }

  async goto(
    url: string,
    options: {
      waitUntil: "load" | "domcontentloaded" | "networkidle";
      timeout: number;
    },
  ): Promise<void> {
    this.gotoCalls.push({ url, options });
  }

  async screenshot(): Promise<Buffer> {
    return this.screenshotData;
  }

  async pdf(): Promise<Buffer> {
    this.printed = true;
    return this.pdfData;
  }

  async evaluate(expression: string): Promise<unknown> {
    this.evaluated.push(expression);
    return this.readiness;
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}

class FakeBrowser implements MediaBrowser {
  public readonly page: FakePage;
  private readonly closeBehavior: "ok" | "throw";
  public closeCalls = 0;
  public closed = false;
  public receivedViewport: ViewportOptions | undefined;

  constructor(page: FakePage, closeBehavior: "ok" | "throw" = "ok") {
    this.page = page;
    this.closeBehavior = closeBehavior;
  }

  async newPage(options?: { viewport?: ViewportOptions }): Promise<MediaPage> {
    this.receivedViewport = options?.viewport;
    return this.page;
  }

  async close(): Promise<void> {
    this.closeCalls++;
    this.closed = true;
    if (this.closeBehavior === "throw") {
      throw new Error("browser already closed");
    }
  }
}

function fakeFactory(browser: MediaBrowser): BrowserFactory {
  return {
    async launch(): Promise<MediaBrowser> {
      return browser;
    },
  };
}

describe("media renderer", () => {
  it("captures a PNG screenshot with the requested viewport", async () => {
    const page = new FakePage();
    const browser = new FakeBrowser(page);

    const result = await screenshotPng(
      "http://localhost/_media/og/example",
      { width: 1200, height: 630 },
      { browserFactory: fakeFactory(browser), waitUntil: "load" },
    );

    expect(result).toEqual(pngBuffer);
    expect(browser.receivedViewport).toEqual({ width: 1200, height: 630 });
    expect(page.gotoCalls).toEqual([
      {
        url: "http://localhost/_media/og/example",
        options: { waitUntil: "load", timeout: 30_000 },
      },
    ]);
    expect(page.closed).toBe(true);
    expect(browser.closed).toBe(true);
  });

  it("renders a PDF and enforces maxBytes", async () => {
    const page = new FakePage(pngBuffer, pdfBuffer);
    const browser = new FakeBrowser(page);

    try {
      await renderPdf("http://localhost/_media/carousel/example", {
        browserFactory: fakeFactory(browser),
        maxBytes: 4,
      });
      throw new Error("Expected renderPdf to reject");
    } catch (error) {
      expect(error).toMatchObject({ code: "output-too-large" });
    }

    expect(page.closed).toBe(true);
    expect(browser.closed).toBe(true);
  });

  it("prints a PDF only once the page reports itself ready", async () => {
    const page = new FakePage();
    const ready = deferred<unknown>();
    page.readiness = ready.promise;

    const rendering = renderPdf("http://localhost/_media/pamphlet/example", {
      browserFactory: fakeFactory(new FakeBrowser(page)),
    });

    await waitUntil(
      () => page.evaluated.length === 1,
      "the page readiness is awaited",
    );
    expect(page.printed).toBe(false);
    ready.resolve({ ok: true });
    expect(await rendering).toEqual(pdfBuffer);
    expect(page.printed).toBe(true);
  });

  it("refuses a PDF whose page reports it cannot render, with its reason", async () => {
    const page = new FakePage();
    page.readiness = Promise.resolve({
      ok: false,
      reason: "Cut about 300 words",
      details: { cut: 300 },
    });

    const rendering = renderPdf("http://localhost/_media/pamphlet/example", {
      browserFactory: fakeFactory(new FakeBrowser(page)),
    });

    const refusal = await rendering.then(
      () => new Error("Expected renderPdf to reject"),
      (error: unknown) => error,
    );
    expect(refusal).toMatchObject({
      code: "page-refused",
      message: "Cut about 300 words",
      details: { cut: 300 },
    });
    expect(page.printed).toBe(false);
    expect(page.closed).toBe(true);
  });

  it("closes the browser only once when a timeout fires", async () => {
    class SlowPage extends FakePage {
      override async goto(): Promise<void> {
        await longerThanRenderTimeout();
      }
    }
    const page = new SlowPage();
    const browser = new FakeBrowser(page);

    try {
      await renderPdf("http://localhost/_media/carousel/slow", {
        browserFactory: fakeFactory(browser),
        timeoutMs: 10,
      });
      throw new Error("Expected renderPdf to reject");
    } catch (error) {
      expect(error).toMatchObject({ code: "render-timeout" });
    }

    // Promise.race leaves the close to a straggling microtask, so wait for it
    // to happen rather than for a duration to pass. The count is still
    // asserted exactly: the point is that the timeout closes once, not twice.
    await waitUntil(() => browser.closeCalls > 0, "the browser to close");
    expect(browser.closeCalls).toBe(1);
  });

  it("waits for browser release before returning a timeout", async () => {
    const releaseClose = deferred();
    let closeStarted: (() => void) | undefined;
    const closeWasStarted = new Promise<void>((resolve) => {
      closeStarted = resolve;
    });
    let killCalls = 0;
    const page = new FakePage();
    page.goto = async (): Promise<void> => new Promise<void>(() => {});
    const browser: MediaBrowser = {
      newPage: async () => page,
      close: async () => {
        closeStarted?.();
        await releaseClose.promise;
      },
      process: () => ({
        kill: (): boolean => {
          killCalls++;
          return true;
        },
      }),
    };
    let renderError: unknown;
    const rendering = renderPdf("http://localhost/_media/carousel/slow-close", {
      browserFactory: fakeFactory(browser),
      timeoutMs: 5,
    }).catch((error: unknown) => {
      renderError = error;
    });

    await closeWasStarted;
    const state = await stillPendingAfter(rendering, 25);

    expect(state).toBe("pending");
    expect(renderError).toBeUndefined();
    expect(killCalls).toBe(0);

    releaseClose.resolve();
    await rendering;
    expect(renderError).toMatchObject({ code: "render-timeout" });
  });

  it("preserves caller abort reasons and releases the browser", async () => {
    const enteredGoto = deferred();
    const abortReason = new Error("caller stopped rendering");
    const controller = new AbortController();
    const page = new FakePage();
    page.goto = async (): Promise<void> => {
      enteredGoto.resolve();
      await new Promise<void>(() => {});
    };
    const browser = new FakeBrowser(page);
    const rendering = renderPdf("http://localhost/_media/carousel/aborted", {
      browserFactory: fakeFactory(browser),
      signal: controller.signal,
    });

    await enteredGoto.promise;
    controller.abort(abortReason);

    let rejection: unknown;
    try {
      await rendering;
    } catch (error) {
      rejection = error;
    }

    expect(rejection).toBe(abortReason);
    expect(browser.closeCalls).toBe(1);
  });

  it("times out when browser launch hangs", async () => {
    let launchCalled = false;
    const slowFactory: BrowserFactory = {
      async launch(): Promise<MediaBrowser> {
        launchCalled = true;
        await longerThanRenderTimeout();
        return new FakeBrowser(new FakePage());
      },
    };

    try {
      await renderPdf("http://localhost/_media/carousel/hang", {
        browserFactory: slowFactory,
        timeoutMs: 10,
      });
      throw new Error("Expected renderPdf to reject");
    } catch (error) {
      expect(error).toMatchObject({ code: "render-timeout" });
    }

    expect(launchCalled).toBe(true);
  });

  it("kills a late-arriving browser when launch resolves after timeout", async () => {
    let createdBrowser: FakeBrowser | undefined;
    const slowFactory: BrowserFactory = {
      async launch(): Promise<MediaBrowser> {
        await longerThanRenderTimeout();
        createdBrowser = new FakeBrowser(new FakePage());
        return createdBrowser;
      },
    };

    try {
      await renderPdf("http://localhost/_media/carousel/late", {
        browserFactory: slowFactory,
        timeoutMs: 10,
      });
      throw new Error("Expected renderPdf to reject");
    } catch (error) {
      expect(error).toMatchObject({ code: "render-timeout" });
    }

    // The late launch resolves after the timeout has already rejected, and
    // cleanup runs in its `.then()`. Wait for that to have happened rather
    // than for long enough that it probably has.
    await waitUntil(
      () => (createdBrowser?.closeCalls ?? 0) > 0,
      "the late browser to be killed",
    );
    expect(createdBrowser?.closeCalls).toBe(1);
  });

  it("rejects invalid PDF output", async () => {
    const page = new FakePage(pngBuffer, Buffer.from("not a pdf"));
    const browser = new FakeBrowser(page);

    try {
      await renderPdf("http://localhost/_media/carousel/example", {
        browserFactory: fakeFactory(browser),
      });
      throw new Error("Expected renderPdf to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(MediaRenderError);
    }
  });
});
