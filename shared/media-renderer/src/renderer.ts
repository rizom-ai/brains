import { z } from "@brains/utils/zod";
import { withBrowser } from "./browser-lifecycle";
import type {
  BrowserFactory,
  MediaPage,
  ViewportOptions,
  WaitUntilState,
} from "./browser-types";
import { MediaRenderError } from "./media-render-error";
import { createChromiumBrowserFactory } from "./webview-browser";

export interface ScreenshotPngOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  waitUntil?: WaitUntilState;
  fullPage?: boolean;
  omitBackground?: boolean;
  browserFactory?: BrowserFactory;
}

export interface PdfRenderOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  waitUntil?: WaitUntilState;
  width?: string | number;
  height?: string | number;
  format?: string;
  printBackground?: boolean;
  preferCSSPageSize?: boolean;
  maxBytes?: number;
  margin?: {
    top?: string | number;
    right?: string | number;
    bottom?: string | number;
    left?: string | number;
  };
  browserFactory?: BrowserFactory;
}

const DEFAULT_TIMEOUT_MS = 30_000;

export async function screenshotPng(
  url: string,
  viewport: ViewportOptions,
  options: ScreenshotPngOptions = {},
): Promise<Buffer> {
  return withBrowser(
    options.browserFactory ?? createChromiumBrowserFactory(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    async (browser) => {
      const page = await browser.newPage({ viewport });
      try {
        await page.goto(url, {
          waitUntil: options.waitUntil ?? "networkidle",
          timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        });
        const screenshotOptions: {
          type: "png";
          fullPage?: boolean;
          omitBackground?: boolean;
        } = {
          type: "png",
          fullPage: options.fullPage ?? false,
          ...(options.omitBackground !== undefined && {
            omitBackground: options.omitBackground,
          }),
        };
        const data = await page.screenshot(screenshotOptions);
        const buffer = Buffer.from(data);
        assertPng(buffer);
        return buffer;
      } finally {
        await closePage(page);
      }
    },
    () =>
      new MediaRenderError(
        `Media render timed out after ${options.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms`,
        "render-timeout",
      ),
    { ...(options.signal && { signal: options.signal }) },
  );
}

export async function renderPdf(
  url: string,
  options: PdfRenderOptions = {},
): Promise<Buffer> {
  return withBrowser(
    options.browserFactory ?? createChromiumBrowserFactory(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    async (browser) => {
      const page = await browser.newPage();
      try {
        await page.goto(url, {
          waitUntil: options.waitUntil ?? "networkidle",
          timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        });
        await awaitPageReadiness(page);
        const pdfOptions: Parameters<MediaPage["pdf"]>[0] = {
          ...(options.width !== undefined && { width: options.width }),
          ...(options.height !== undefined && { height: options.height }),
          ...(options.format !== undefined && { format: options.format }),
          printBackground: options.printBackground ?? true,
          preferCSSPageSize: options.preferCSSPageSize ?? true,
          ...(options.margin !== undefined && { margin: options.margin }),
        };
        const data = await page.pdf(pdfOptions);
        const buffer = Buffer.from(data);
        assertPdf(buffer);
        if (
          options.maxBytes !== undefined &&
          buffer.length > options.maxBytes
        ) {
          throw new MediaRenderError(
            `Rendered PDF is ${buffer.length} bytes, exceeding maxBytes=${options.maxBytes}`,
            "output-too-large",
          );
        }
        return buffer;
      } finally {
        await closePage(page);
      }
    },
    () =>
      new MediaRenderError(
        `Media render timed out after ${options.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms`,
        "render-timeout",
      ),
    { ...(options.signal && { signal: options.signal }) },
  );
}

/**
 * A page that lays itself out, such as a pamphlet paginating its text, sets
 * `brainMediaReady` to a promise; it is printed once that settles. Settling
 * `{ ok: false, reason }` refuses the render with the page's own reason.
 */
const PAGE_READINESS_EXPRESSION = "globalThis.brainMediaReady ?? null";

const pageRefusalSchema = z.object({
  ok: z.literal(false),
  reason: z.string().min(1),
  /** What the page says about why, for a caller that acts on it. */
  details: z.unknown().optional(),
});

async function awaitPageReadiness(page: MediaPage): Promise<void> {
  const readiness = await page.evaluate(PAGE_READINESS_EXPRESSION);
  const refusal = pageRefusalSchema.safeParse(readiness);
  if (refusal.success) {
    throw new MediaRenderError(
      refusal.data.reason,
      "page-refused",
      refusal.data.details,
    );
  }
}

async function closePage(page: MediaPage): Promise<void> {
  await page.close?.().catch(() => undefined);
}

function assertPng(buffer: Buffer): void {
  const pngMagic = [0x89, 0x50, 0x4e, 0x47] as const;
  const isPng = pngMagic.every((byte, index) => buffer[index] === byte);
  if (!isPng) {
    throw new MediaRenderError(
      "Screenshot output was not a PNG",
      "invalid-output",
    );
  }
}

function assertPdf(buffer: Buffer): void {
  if (buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
    throw new MediaRenderError(
      "Rendered output was not a PDF",
      "invalid-output",
    );
  }
}
