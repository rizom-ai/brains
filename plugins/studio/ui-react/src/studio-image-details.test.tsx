/** @jsxImportSource react */
import { installDomGlobals } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import { z } from "@brains/utils/zod";
import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { StudioImageDetails } from "./studio-image-details";

describe("an image's details", () => {
  it("fold under the preview inside an entry, so they never read as the entry's", () => {
    const tucked = renderToStaticMarkup(
      createElement(StudioImageDetails, { imageId: "cover", tucked: true }),
    );
    expect(tucked).toContain("<details");
    expect(tucked).toContain("Image title and alt text");
    const open = renderToStaticMarkup(
      createElement(StudioImageDetails, { imageId: "cover" }),
    );
    expect(open).not.toContain("<details");
    expect(open).toContain("Title");
  });

  it("stay the picked image's when another one's save ends later", async () => {
    const page = new Window({ url: "http://brain.test/studio/images" });
    const restore = installDomGlobals(page, {
      HTMLInputElement: page.HTMLInputElement,
      Event: page.Event,
    });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const { watch, held, settle } = watchRequests();
    const saving = deferred();
    const saves: unknown[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: watch(async (input, init): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        if (!url.pathname.endsWith("/image-details"))
          return new Response(new Uint8Array([1]));
        if (init?.method === "PUT") {
          const { id } = z
            .looseObject({ id: z.string() })
            .parse(JSON.parse(String(init.body)));
          saves.push(JSON.parse(String(init.body)));
          if (id === "ledger") await held(saving.promise);
          return Response.json({ entityId: id, skipped: false });
        }
        const id = url.searchParams.get("id") ?? "";
        return Response.json({
          id,
          title: `The ${id}`,
          alt: `Alt of ${id}`,
          altSource: "owner",
          contentHash: `hash-${id}`,
          version: `version-${id}`,
        });
      }),
    });
    const pick = async (imageId: string): Promise<void> => {
      await act(async () =>
        root.render(
          createElement(
            StudioApiProvider,
            { api },
            createElement(StudioImageDetails, { imageId }),
          ),
        ),
      );
      await settle();
    };
    const save = async (): Promise<void> => {
      const button = [...document.querySelectorAll("button")].find(
        ({ textContent }) => textContent === "Save image details",
      );
      await act(async () => button?.click());
      await settle();
    };
    await pick("ledger");
    await save();
    await pick("harbor");
    await act(async () => saving.resolve());
    await settle();
    expect(document.body.textContent).not.toContain("Image details saved.");
    await save();
    expect(saves.at(-1)).toEqual({
      id: "harbor",
      title: "The harbor",
      alt: "Alt of harbor",
      baseVersion: "version-harbor",
    });
    await act(async () => root.unmount());
    await page.happyDOM.abort();
    page.close();
    restore();
  });

  it("are shown as saved when they cannot be read back after a save", async () => {
    const page = new Window({ url: "http://brain.test/studio/images" });
    const restore = installDomGlobals(page, {
      HTMLInputElement: page.HTMLInputElement,
      HTMLTextAreaElement: page.HTMLTextAreaElement,
      Event: page.Event,
    });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const { watch, settle } = watchRequests();
    const bases: unknown[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: watch(async (input, init): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        if (!url.pathname.endsWith("/image-details"))
          return new Response(new Uint8Array([1]));
        if (init?.method === "PUT") {
          bases.push(JSON.parse(String(init.body)).baseVersion);
          return Response.json({
            entityId: "ledger",
            skipped: false,
            version: `saved-${bases.length}`,
          });
        }
        if (bases.length > 0) return new Response(null, { status: 503 });
        return Response.json({
          id: "ledger",
          title: "The ledger",
          alt: "A page of figures",
          altSource: "generated",
          contentHash: "hash-ledger",
          version: "opened",
        });
      }),
    });
    await act(async () =>
      root.render(
        createElement(
          StudioApiProvider,
          { api },
          createElement(StudioImageDetails, { imageId: "ledger" }),
        ),
      ),
    );
    await settle();
    const button = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "Save image details",
    );
    await act(async () => button?.click());
    await settle();

    expect(document.body.textContent).toContain("Image details saved.");
    // Only what the person changed is theirs: here nothing of the alt text.
    expect(document.body.textContent).toContain("Written by the brain");
    const alt = document.querySelector("textarea");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(alt, "A page of figures in ink");
      alt?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button?.click());
    await settle();
    expect(document.body.textContent).toContain("Written by you");
    expect(bases).toEqual(["opened", "saved-1"]);
    await act(async () => root.unmount());
    await page.happyDOM.abort();
    page.close();
    restore();
  });
});
