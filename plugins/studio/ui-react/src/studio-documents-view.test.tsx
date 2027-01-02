/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioDocumentsView } from "./studio-documents-view";

let windowInstance: Window;
let restore: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "https://studio.test/studio/documents" });
  restore = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    Event: windowInstance.Event,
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
  throw new Error(`Documents did not settle: ${document.body.textContent}`);
}

const report = {
  id: "field-report",
  title: "Field report",
  format: "PDF",
  pageCount: 12,
  sizeBytes: 2_400_000,
  updated: "2026-07-01T00:00:00.000Z",
};
const carousel = {
  id: "harbor-deck-carousel",
  title: "harbor-deck.pdf",
  format: "PDF",
  updated: "2026-07-03T00:00:00.000Z",
};

const book = {
  id: "harbor",
  title: "Harbor and Tide",
  format: "EPUB",
  sectionCount: 4,
  sizeBytes: 1_100_000,
  updated: "2026-07-05T00:00:00.000Z",
};

interface Server {
  requests: string[];
  documents: Array<typeof report | typeof carousel | typeof book>;
  /** The file read answers this; a failure when absent. */
  file?: Response;
}

function apiFor(server: Server): StudioApi {
  return new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      const url = new URL(String(input), "https://studio.test");
      server.requests.push(
        `${init?.method ?? "GET"} ${url.pathname}${url.search}`,
      );
      if (url.pathname.endsWith("/upload")) {
        server.documents = [
          { ...report, id: "minutes", title: "Minutes" },
          ...server.documents,
        ];
        return Response.json({ entityId: "minutes" });
      }
      if (url.pathname.endsWith("/document-library"))
        return Response.json({
          total: server.documents.length,
          documents: server.documents,
        });
      if (url.pathname.endsWith("/document-details")) {
        if (init?.method === "PUT")
          return Response.json({ entityId: "field-report", skipped: false });
        const id = url.searchParams.get("id");
        const found = server.documents.find((entry) => entry.id === id);
        if (!found) return Response.json({ error: "gone" }, { status: 404 });
        return Response.json({
          ...found,
          title: found.id === "harbor-deck-carousel" ? "" : found.title,
          filename: `${found.id}.pdf`,
          contentHash: "hash",
          version: "version",
          ...(found.id === "field-report" && {
            madeBy: "Niels",
            changedBy: "Jo",
          }),
          usedIn:
            found.id === "field-report"
              ? [{ entityType: "post", id: "launch", title: "Launch post" }]
              : [],
          ...(found.id === "harbor-deck-carousel" && {
            madeFrom: { entityType: "deck", id: "harbor", title: "Harbor" },
          }),
          ...(found.id === "harbor" && {
            contents: [
              { title: "Part One", depth: 0 },
              { title: "Leaving & arriving", depth: 1 },
              { title: "Afterword", depth: 0 },
            ],
          }),
        });
      }
      return (
        server.file?.clone() ??
        Response.json({ error: "Document unavailable" }, { status: 404 })
      );
    },
  });
}

/** The view as the app holds it: the open document lives with the host. */
function Harness(props: { api: StudioApi; initial?: string }): ReactElement {
  const [picked, setPicked] = useState<string | null>(props.initial ?? null);
  return (
    <QueryClientProvider client={createStudioQueryClient()}>
      <StudioApiProvider api={props.api}>
        <StudioDocumentsView
          role="admin"
          documentId={picked}
          onPick={setPicked}
        />
      </StudioApiProvider>
    </QueryClientProvider>
  );
}

const pdfResponse = (): Response =>
  new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
    headers: { "Content-Type": "application/pdf" },
  });

const card = (id: string): HTMLButtonElement | null =>
  document.querySelector<HTMLButtonElement>(`[data-studio-document="${id}"]`);

it("lists the brain's documents with their format and facts", async () => {
  const server: Server = { requests: [], documents: [carousel, report] };
  await act(async () => root.render(<Harness api={apiFor(server)} />));
  await settle(
    () => document.querySelectorAll("[data-studio-document]").length === 2,
  );

  expect(document.querySelector("h1")?.textContent).toBe("Documents");
  expect(document.body.textContent).toContain("2 documents");
  expect(card("field-report")?.textContent).toContain("Field report");
  expect(card("field-report")?.textContent).toContain(
    "PDF · 12 pages · 2.4 MB",
  );
  // Facts the file never recorded are left out, not guessed.
  expect(card("harbor-deck-carousel")?.textContent).toContain("PDF");
  expect(card("harbor-deck-carousel")?.textContent).not.toContain("pages");
  // No file is read until a document is opened.
  expect(server.requests.some((entry) => entry.includes("/document?"))).toBe(
    false,
  );
});

it("opens a document with its file, title, facts and where it is used", async () => {
  const server: Server = {
    requests: [],
    documents: [carousel, report],
    file: pdfResponse(),
  };
  await act(async () => root.render(<Harness api={apiFor(server)} />));
  await settle(() => card("field-report") !== null);

  await act(async () => card("field-report")?.click());
  expect(card("field-report")?.getAttribute("aria-pressed")).toBe("true");
  // The file and the details load apart; wait for both.
  await settle(
    () =>
      document.querySelector("[data-studio-document-preview]") !== null &&
      document.querySelector("[data-studio-document-uses]") !== null,
  );

  const panel = document.querySelector("[data-studio-document-details]");
  expect(
    panel?.querySelector<HTMLInputElement>('input[type="text"]')?.value,
  ).toBe("Field report");
  expect(panel?.textContent).toContain("12 pages");
  expect(panel?.textContent).toContain("2.4 MB");
  expect(panel?.textContent).toContain("field-report.pdf");
  expect(panel?.textContent).toContain("Added byNiels");
  expect(panel?.textContent).toContain("Last changed byJo");
  const download = panel?.querySelector<HTMLAnchorElement>("a[download]");
  expect(download?.getAttribute("href")).toBe(
    "/studio/api/document?id=field-report&download=1",
  );
  expect(panel?.querySelector("[data-studio-document-uses]")?.textContent).toBe(
    "Used inLaunch post",
  );
  expect(panel?.querySelector("[data-studio-document-source]")).toBeNull();
});

it("opens an EPUB with its table of contents and the download, and no viewer", async () => {
  const server: Server = { requests: [], documents: [book, report] };
  await act(async () => root.render(<Harness api={apiFor(server)} />));
  await settle(() => card("harbor") !== null);
  expect(card("harbor")?.textContent).toContain("EPUB · 4 sections · 1.1 MB");

  await act(async () => card("harbor")?.click());
  await settle(
    () => document.querySelector("[data-studio-document-contents]") !== null,
  );

  const entries = [
    ...document.querySelectorAll("[data-studio-document-contents] li"),
  ].map((entry) => `${entry.getAttribute("data-depth")}:${entry.textContent}`);
  expect(entries).toEqual([
    "0:Part One",
    "1:Leaving & arriving",
    "0:Afterword",
  ]);
  const panel = document.querySelector("[data-studio-document-details]");
  expect(panel?.textContent).toContain("4 sections");
  expect(
    panel
      ?.querySelector<HTMLAnchorElement>("a[download]")
      ?.getAttribute("href"),
  ).toBe("/studio/api/document?id=harbor&download=1");
  // A browser has no viewer for an EPUB: its file is never fetched to show.
  expect(document.querySelector("[data-studio-document-preview]")).toBeNull();
  expect(
    server.requests.some((entry) => entry.includes("/api/document?")),
  ).toBe(false);
});

it("names what a rendered document was made from", async () => {
  const server: Server = {
    requests: [],
    documents: [carousel, report],
    file: pdfResponse(),
  };
  await act(async () =>
    root.render(
      <Harness api={apiFor(server)} initial="harbor-deck-carousel" />,
    ),
  );
  await settle(
    () => document.querySelector("[data-studio-document-source]") !== null,
  );

  const source = document.querySelector<HTMLAnchorElement>(
    "[data-studio-document-source] a",
  );
  expect(source?.textContent).toBe("Harbor");
  expect(source?.getAttribute("href")).toBe("/studio/entities/deck/harbor");
  // An untitled document's field is empty; its file name stands in above.
  expect(
    document.querySelector<HTMLInputElement>(
      '[data-studio-document-details] input[type="text"]',
    )?.value,
  ).toBe("");
});

it("says so and offers the download when the file cannot be shown", async () => {
  const server: Server = { requests: [], documents: [report] };
  await act(async () =>
    root.render(<Harness api={apiFor(server)} initial="field-report" />),
  );
  await settle(() =>
    document.body.textContent.includes(
      "This document cannot be shown here. Download it to read it.",
    ),
  );

  expect(document.querySelector("[data-studio-document-preview]")).toBeNull();
  expect(
    document.querySelector("[data-studio-document-details] a[download]"),
  ).not.toBeNull();
});

it("saves a document's title against the version it opened", async () => {
  const server: Server = {
    requests: [],
    documents: [report],
    file: pdfResponse(),
  };
  const bodies: unknown[] = [];
  const api = apiFor(server);
  const send = api.fetch;
  const recording = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      if (init?.method === "PUT" && typeof init.body === "string")
        bodies.push(JSON.parse(init.body));
      return send(input, init);
    },
  });
  await act(async () =>
    root.render(<Harness api={recording} initial="field-report" />),
  );
  await settle(
    () =>
      document.querySelector<HTMLInputElement>(
        '[data-studio-document-details] input[type="text"]',
      )?.value === "Field report",
  );
  const input = document.querySelector<HTMLInputElement>(
    '[data-studio-document-details] input[type="text"]',
  );
  if (!input) throw new Error("Missing title");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, "Field report, spring");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const save = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Save details",
  );
  await act(async () => save?.click());
  await settle(() => document.body.textContent.includes("Details saved."));

  expect(bodies).toEqual([
    {
      id: "field-report",
      title: "Field report, spring",
      description: "",
      baseVersion: "version",
    },
  ]);
});

it("uploads a PDF and opens it", async () => {
  const server: Server = {
    requests: [],
    documents: [],
    file: pdfResponse(),
  };
  await act(async () => root.render(<Harness api={apiFor(server)} />));
  await settle(() => document.body.textContent.includes("0 documents"));
  const input = document.querySelector<HTMLInputElement>(
    'input[type="file"][aria-label="Upload document"]',
  );
  if (!input) throw new Error("Missing upload");
  expect(input.getAttribute("accept")).toBe(
    "application/pdf,application/epub+zip,.pdf,.epub",
  );
  const file = new windowInstance.File([new Uint8Array([1])], "minutes.pdf", {
    type: "application/pdf",
  });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await settle(() => card("minutes")?.getAttribute("aria-pressed") === "true");
  expect(server.requests).toContain("POST /studio/api/upload");
  expect(document.body.textContent).toContain("1 document");
});

it("uploads an EPUB the browser gave no type, as the type its name says", async () => {
  const server: Server = { requests: [], documents: [] };
  const sent: string[] = [];
  const api = apiFor(server);
  const send = api.fetch;
  const recording = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
      const file =
        init?.body instanceof FormData ? init.body.get("file") : null;
      if (file instanceof File && init?.body instanceof FormData)
        sent.push(
          `${file.name}:${file.type}:${String(init.body.get("visibility"))}`,
        );
      return send(input, init);
    },
  });
  await act(async () => root.render(<Harness api={recording} />));
  await settle(() => document.body.textContent.includes("0 documents"));
  expect(document.querySelector('[role="status"]')?.textContent).toContain(
    "No documents yet",
  );
  const audience = document.querySelector<HTMLSelectElement>(
    'select[aria-label="Who can read the uploaded document"]',
  );
  if (!audience) throw new Error("Missing audience");
  await act(async () => {
    audience.value = "restricted";
    audience.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const input = document.querySelector<HTMLInputElement>(
    'input[type="file"][aria-label="Upload document"]',
  );
  if (!input) throw new Error("Missing upload");
  const file = new windowInstance.File([new Uint8Array([1])], "Harbor.EPUB", {
    type: "",
  });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await settle(() => sent.length === 1);
  expect(sent).toEqual(["Harbor.EPUB:application/epub+zip:restricted"]);
});

it("refuses a file that is not a PDF without sending it", async () => {
  const server: Server = { requests: [], documents: [] };
  await act(async () => root.render(<Harness api={apiFor(server)} />));
  await settle(() => document.body.textContent.includes("0 documents"));
  const input = document.querySelector<HTMLInputElement>(
    'input[type="file"][aria-label="Upload document"]',
  );
  if (!input) throw new Error("Missing upload");
  const file = new windowInstance.File([new Uint8Array([1])], "photo.png", {
    type: "image/png",
  });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await settle(() =>
    document.body.textContent.includes("Documents takes PDF and EPUB files."),
  );
  expect(server.requests).not.toContain("POST /studio/api/upload");
});
