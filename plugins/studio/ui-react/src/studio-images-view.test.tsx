/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, useState, type ReactElement } from "react";
import { z } from "@brains/utils/zod";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioImagesView } from "./studio-images-view";

/** Keeps the open image, as the address does. */
function ImagesPage(): ReactElement {
  const [imageId, setImageId] = useState<string | null>(null);
  return (
    <StudioImagesView
      imageId={imageId}
      onPick={setImageId}
      onDeleted={() => setImageId(null)}
    />
  );
}

let windowInstance: Window;
let restore: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "https://studio.test/studio/images" });
  restore = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    Event: windowInstance.Event,
    // The delete confirmation is a Radix dialog.
    NodeFilter: windowInstance.NodeFilter,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    ResizeObserver: windowInstance.ResizeObserver,
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restore();
});

async function settle(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (check()) return;
    await act(async () => {
      await Bun.sleep(5);
    });
  }
  throw new Error(`Images did not settle: ${document.body.textContent}`);
}

it("distinguishes a slow or failed read from an empty library and retries the read", async () => {
  const first = Promise.withResolvers<Response>();
  let reads = 0;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> =>
      ++reads === 1 ? first.promise : Response.json({ total: 0, images: [] }),
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <StudioImagesView
            imageId={null}
            onPick={() => {}}
            onDeleted={() => {}}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "Loading images…",
  );
  expect(document.body.textContent).not.toContain("0 images");
  first.resolve(
    Response.json({ error: "Images unavailable" }, { status: 503 }),
  );
  await settle(() => !!document.querySelector('[role="alert"] button'));
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(
    "Could not load images. Images unavailable",
  );
  expect(document.body.textContent).not.toContain("No images yet");
  expect(document.body.textContent).not.toContain("Loading images");
  const retry = document.querySelector<HTMLButtonElement>(
    '[role="alert"] button',
  );
  expect(retry?.textContent).toBe("Retry");
  await act(async () => retry?.click());
  await settle(() => document.body.textContent.includes("No images yet"));
  expect(reads).toBe(2);
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it("shows the brain's images and opens one to describe it", async () => {
  const requests: string[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      const url = new URL(String(input), "https://studio.test");
      requests.push(`${url.pathname}${url.search}`);
      if (url.pathname.endsWith("/image-library"))
        return Response.json({
          total: 2,
          images: [
            {
              id: "ledger",
              title: "Ledger",
              alt: "",
              altSource: "fallback",
              updated: "2026-07-03T00:00:00.000Z",
            },
            {
              id: "sensor-wall",
              title: "Sensor wall",
              alt: "Rows of sensors on a brick wall",
              altSource: "owner",
              updated: "2026-07-01T00:00:00.000Z",
            },
          ],
        });
      if (url.pathname.endsWith("/image-details"))
        return Response.json({
          id: "ledger",
          title: "Ledger",
          alt: "",
          altSource: "fallback",
          contentHash: "hash",
        });
      return new Response(new Uint8Array([1]), {
        headers: { "Content-Type": "image/png" },
      });
    },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <ImagesPage />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle(
    () => document.querySelectorAll("[data-studio-image]").length === 2,
  );
  expect(document.querySelector("h1")?.textContent).toBe("Images");
  expect(document.body.textContent).toContain("2 images");
  // Thumbnails are asked for small.
  expect(requests.filter((request) => request.includes("/images?"))).toEqual([
    "/studio/api/images?id=ledger&width=160",
    "/studio/api/images?id=sensor-wall&width=160",
  ]);
  const ledger = document.querySelector<HTMLButtonElement>(
    '[data-studio-image="ledger"]',
  );
  // An image without alt text says so, so it can be described.
  expect(ledger?.textContent).toContain("No alt text");
  expect(
    document.querySelector('[data-studio-image="sensor-wall"]')?.textContent,
  ).not.toContain("No alt text");
  await act(async () => ledger?.click());
  expect(ledger?.getAttribute("aria-pressed")).toBe("true");
  await settle(() =>
    requests.some((request) => request.includes("/image-details?id=ledger")),
  );
  await settle(
    () => document.querySelector("[data-studio-image-details]") !== null,
  );
});

it("uploads an image and opens it to describe", async () => {
  const requests: string[] = [];
  let uploaded = false;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      const url = new URL(String(input), "https://studio.test");
      requests.push(`${init?.method ?? "GET"} ${url.pathname}`);
      if (url.pathname.endsWith("/upload")) {
        uploaded = true;
        return Response.json({ entityId: "harbor" });
      }
      if (url.pathname.endsWith("/image-library"))
        return Response.json({
          total: uploaded ? 1 : 0,
          images: uploaded
            ? [
                {
                  id: "harbor",
                  title: "Harbor",
                  alt: "",
                  altSource: "fallback",
                  updated: "2026-07-04T00:00:00.000Z",
                },
              ]
            : [],
        });
      if (url.pathname.endsWith("/image-details"))
        return Response.json({
          id: "harbor",
          title: "Harbor",
          alt: "",
          altSource: "fallback",
          contentHash: "hash",
        });
      return new Response(new Uint8Array([1]), {
        headers: { "Content-Type": "image/png" },
      });
    },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <ImagesPage />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle(() => document.body.textContent.includes("0 images"));
  const input = document.querySelector<HTMLInputElement>(
    'input[type="file"][aria-label="Upload image"]',
  );
  if (!input) throw new Error("Missing upload");
  const file = new windowInstance.File([new Uint8Array([1])], "harbor.png", {
    type: "image/png",
  });
  Object.defineProperty(input, "files", { value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle(
    () => document.querySelector('[data-studio-image="harbor"]') !== null,
  );
  expect(requests).toContain("POST /studio/api/upload");
  // The new image is open, ready to describe.
  expect(
    document
      .querySelector('[data-studio-image="harbor"]')
      ?.getAttribute("aria-pressed"),
  ).toBe("true");
  await settle(
    () => document.querySelector("[data-studio-image-details]") !== null,
  );
});

it("names the open image and deletes it when no entry uses it", async () => {
  const requests: string[] = [];
  let usedIn: { entityType: string; id: string; title: string }[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      const url = new URL(String(input), "https://studio.test");
      requests.push(`${init?.method ?? "GET"} ${url.pathname}${url.search}`);
      if (url.pathname.endsWith("/image-library"))
        return Response.json({
          total: 1,
          images: [
            {
              id: "ledger",
              title: "Ledger page",
              alt: "",
              altSource: "fallback",
              updated: "2026-07-03T00:00:00.000Z",
            },
          ],
        });
      if (url.pathname.endsWith("/image-details"))
        return Response.json({
          id: "ledger",
          title: "Ledger page",
          alt: "",
          altSource: "fallback",
          contentHash: "hash",
          usedIn,
        });
      if (url.pathname.endsWith("/entities"))
        return Response.json({ deleted: true });
      return new Response(new Uint8Array([1]), {
        headers: { "Content-Type": "image/png" },
      });
    },
  });
  const render = async (): Promise<void> =>
    act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <ImagesPage />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
  const button = (text: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (candidate) => candidate.textContent === text,
    );
  const open = async (): Promise<void> => {
    await settle(() => document.querySelector("[data-studio-image]") !== null);
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[data-studio-image="ledger"]')
        ?.click(),
    );
    await settle(() => button("Delete image") !== undefined);
  };

  // An image an entry uses is kept; the panel says why.
  usedIn = [{ entityType: "post", id: "field-notes", title: "Field notes" }];
  await render();
  await open();
  expect(
    document.querySelector("[data-studio-media-panel] h2")?.textContent,
  ).toBe("Ledger page");
  expect(button("Delete image")?.disabled).toBe(true);
  expect(document.body.textContent).toContain(
    "Remove it from these entries before deleting it.",
  );

  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement("div")));
  usedIn = [];
  await render();
  await open();
  expect(button("Delete image")?.disabled).toBe(false);
  await act(async () => button("Delete image")?.click());
  await settle(() => button("Delete") !== undefined);
  await act(async () => button("Delete")?.click());
  await settle(() =>
    requests.some((request) =>
      request.startsWith("DELETE /studio/api/entities"),
    ),
  );
  expect(requests).toContain(
    "DELETE /studio/api/entities?type=image&id=ledger",
  );
  await settle(
    () => document.querySelector("[data-studio-media-panel]") === null,
  );
});

it("refuses to delete an image changed since it was shown, then shows the latest", async () => {
  const deletes: unknown[] = [];
  let contentHash = "hash-shown";
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      const url = new URL(String(input), "https://studio.test");
      if (url.pathname.endsWith("/image-library"))
        return Response.json({
          total: 1,
          images: [
            {
              id: "ledger",
              title: "Ledger page",
              alt: "",
              altSource: "fallback",
              updated: "2026-07-03T00:00:00.000Z",
            },
          ],
        });
      if (url.pathname.endsWith("/image-details"))
        return Response.json({
          id: "ledger",
          title:
            contentHash === "hash-shown" ? "Ledger page" : "Ledger, retitled",
          alt: "",
          altSource: "fallback",
          contentHash,
          usedIn: [],
        });
      if (url.pathname.endsWith("/entities") && init?.method === "DELETE") {
        const body = z
          .object({ confirmed: z.literal(true), baseContentHash: z.string() })
          .parse(JSON.parse(String(init.body)));
        deletes.push(body);
        return body.baseContentHash === contentHash
          ? Response.json({ deleted: true })
          : Response.json(
              {
                error:
                  "This entry changed since you opened it. Nothing was deleted. Review the latest version before deleting it.",
                currentContentHash: contentHash,
              },
              { status: 409 },
            );
      }
      return new Response(new Uint8Array([1]), {
        headers: { "Content-Type": "image/png" },
      });
    },
  });
  const button = (text: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (candidate) => candidate.textContent === text,
    );
  const confirmDelete = async (): Promise<void> => {
    await act(async () => button("Delete image")?.click());
    await settle(() => button("Delete") !== undefined);
    await act(async () => button("Delete")?.click());
  };
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <ImagesPage />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle(() => document.querySelector("[data-studio-image]") !== null);
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[data-studio-image="ledger"]')
      ?.click(),
  );
  await settle(() => button("Delete image") !== undefined);

  // Another writer retitles the image while it is shown.
  contentHash = "hash-latest";
  await confirmDelete();
  await settle(() =>
    document.body.textContent.includes("Nothing was deleted."),
  );
  expect(deletes).toEqual([{ confirmed: true, baseContentHash: "hash-shown" }]);
  await settle(
    () =>
      document.querySelector<HTMLInputElement>(
        "[data-studio-image-details] input",
      )?.value === "Ledger, retitled",
  );

  // Deleting again, knowingly, deletes the version now shown.
  await confirmDelete();
  await settle(
    () => document.querySelector("[data-studio-media-panel]") === null,
  );
  expect(deletes).toEqual([
    { confirmed: true, baseContentHash: "hash-shown" },
    { confirmed: true, baseContentHash: "hash-latest" },
  ]);
});
