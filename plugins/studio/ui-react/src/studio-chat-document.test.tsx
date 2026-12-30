/** @jsxImportSource react */
import { afterEach, beforeEach, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { studioTypeHierarchy } from "../../src/config";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi, type EntityDetail, type EntityTypeInfo } from "./api";
import { CanvasSession } from "./chat-canvas-session";
import { StudioApiProvider } from "./studio-api-context";
import { DocumentEditor } from "./studio-chat-document";

const updated = "2026-12-01T00:00:00.000Z";
const entry = (entityType: string, values = {}): EntityDetail => ({
  entityType,
  id: "harbor",
  displayTitle: "Harbor",
  frontmatter: { title: "Harbor", visibility: "restricted", ...values },
  body: "As saved.",
  contentHash: "one",
  created: updated,
  updated,
});
const type = (entityType: string): EntityTypeInfo => ({
  entityType,
  label: entityType,
  singularLabel: entityType,
  isSingleton: false,
  classification: "content",
  count: 1,
  hierarchy: studioTypeHierarchy(entityType),
  hasBody: true,
  capabilities: {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  },
});

const { watch, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let canvas: CanvasSession;
let stored: EntityDetail;
/** How the brain answers a write, by its method. */
let onWrite: (input: { id?: string; idPath?: string[] }) => Response;
let written: string[];

beforeEach(() => {
  written = [];
  windowInstance = new Window({ url: "http://brain.test/studio" });
  windowInstance.document.body.innerHTML =
    '<div id="root" data-studio-root data-studio-principal-id="noor"></div>';
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    NodeFilter: windowInstance.NodeFilter,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

async function show(open: (canvas: CanvasSession) => void): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input, init) => {
      const method = init?.method ?? "GET";
      if (method !== "GET") {
        const body = JSON.parse(String(init?.body));
        written.push(`${method} ${body.entityType}`);
        return onWrite(body);
      }
      return String(input).includes("/schema")
        ? Response.json({ fields: [], hasBody: true })
        : Response.json({ entity: stored });
    }),
  });
  canvas = new CanvasSession();
  const container = document.getElementById("root");
  if (!container) throw new Error("No root");
  root = createRoot(container);
  await act(async () => {
    open(canvas);
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <StudioApiProvider api={api}>
          <DocumentEditor
            canvas={canvas}
            types={[type("note"), type("opportunity")]}
            messages={[]}
            settled
            review={undefined}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    );
  });
}
const button = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name);
async function press(name: string): Promise<void> {
  const found = button(name);
  if (!found) throw new Error(`No button ${name}`);
  await act(async () => found.click());
  await settle();
}
const text = (): string => document.body.textContent;

it("keeps edits that could not be saved, says why, and saves them when asked again", async () => {
  stored = entry("note");
  onWrite = (): Response =>
    Response.json({ error: "Offline." }, { status: 503 });
  await show((session) => session.open(stored, ""));
  await act(async () => canvas.edit({ body: "As edited." }));
  await press("Save entry");
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "Offline.",
  );
  expect(canvas.snapshot().document?.draft.body).toBe("As edited.");

  onWrite = ({ id }): Response =>
    Response.json({ entityId: id, jobId: "", skipped: false });
  await press("Save entry");
  expect(written).toEqual(["PUT note", "PUT note"]);
  expect(canvas.hasDocument()).toBe(false);
});

it("compares with the newer entry when a save was refused over it", async () => {
  stored = entry("note");
  onWrite = (): Response => {
    stored = { ...stored, body: "By someone else.", contentHash: "two" };
    return Response.json({ error: "Changed." }, { status: 409 });
  };
  await show((session) => session.open(stored, "A reply."));
  await act(async () => canvas.edit({ body: "As edited." }));
  await press("Save entry");
  expect(text()).toContain("By someone else.");
  expect(button("Save entry")?.disabled).toBe(true);
  await press("Use latest as comparison base");
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(button("Save entry")?.disabled).toBe(false);
});

const application = (session: CanvasSession): void =>
  session.application(stored, "We would like to join.", [
    { entityType: "opportunity", id: stored.id, updated },
  ]);

it("saves an application once agreed to, and again once its text differs", async () => {
  stored = entry("opportunity", { status: "drafting" });
  let slug = "";
  onWrite = ({ id, idPath }): Response => {
    if (idPath) {
      [slug = ""] = idPath;
      return Response.json({ entityId: slug, jobId: "" });
    }
    stored = {
      ...stored,
      contentHash: "two",
      frontmatter: { ...stored.frontmatter, applications: [`note/${slug}`] },
    };
    return Response.json({ entityId: id, jobId: "", skipped: false });
  };
  await show(application);
  await press("Save application");
  expect(written).toEqual([]);
  await press("Create note and link");
  expect(text()).toContain("Saved and linked note/application-");
  expect(button("Save application")).toBeUndefined();
  await act(async () => canvas.edit({ body: "We would love to join." }));
  expect(button("Save application")?.disabled).toBe(false);
});

it("offers no second copy while the first may have been saved", async () => {
  stored = entry("opportunity", { status: "drafting" });
  onWrite = (): Response => Response.json({ error: "Lost." }, { status: 502 });
  await show(application);
  await press("Save application");
  await press("Create note and link");
  expect(text()).toContain("Save unconfirmed. Check note/application-");
  await act(async () => canvas.edit({ body: "We would love to join." }));
  expect(button("Save application")).toBeUndefined();
});

it("starts no copy over sources that changed, and lets it be tried again", async () => {
  stored = entry("opportunity", { status: "drafting" });
  await show(application);
  stored = { ...stored, updated: "2026-12-02T00:00:00.000Z" };
  await press("Save application");
  await press("Create note and link");
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(
    "No copy was started.",
  );
  expect(written).toEqual([]);
  expect(button("Save application")?.disabled).toBe(false);
});
