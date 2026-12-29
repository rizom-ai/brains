/** @jsxImportSource react */
import { installDomGlobals } from "@brains/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { StudioDocumentDetails } from "./studio-document-details";

describe("a document's details", () => {
  it("stay on screen when they cannot be read back after a save", async () => {
    const page = new Window({ url: "http://brain.test/studio/documents" });
    const restore = installDomGlobals(page, {
      HTMLInputElement: page.HTMLInputElement,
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
        if (!url.pathname.endsWith("/document-details"))
          return new Response(new Uint8Array([1]));
        if (init?.method === "PUT") {
          bases.push(JSON.parse(String(init.body)).baseVersion);
          return Response.json({
            entityId: "report",
            skipped: false,
            version: `saved-${bases.length}`,
          });
        }
        if (bases.length > 0) return new Response(null, { status: 503 });
        return Response.json({
          id: "report",
          title: "Field report",
          format: "EPUB",
          filename: "report.epub",
          visibility: "public",
          updated: "2026-07-01T00:00:00.000Z",
          contentHash: "hash-report",
          version: "opened",
          contents: [{ title: "Soundings", depth: 0 }],
          usedIn: [],
        });
      }),
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    await act(async () =>
      root.render(
        createElement(
          QueryClientProvider,
          { client },
          createElement(
            StudioApiProvider,
            { api },
            createElement(StudioDocumentDetails, { documentId: "report" }),
          ),
        ),
      ),
    );
    await settle();
    const button = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "Save details",
    );
    await act(async () => button?.click());
    await settle();

    expect(document.body.textContent).not.toContain("not available here");
    expect(document.body.textContent).toContain("Details saved.");
    await act(async () => button?.click());
    await settle();
    expect(bases).toEqual(["opened", "saved-1"]);
    await act(async () => root.unmount());
    client.clear();
    await page.happyDOM.abort();
    page.close();
    restore();
  });
});
