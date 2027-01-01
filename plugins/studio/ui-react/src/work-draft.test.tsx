/** @jsxImportSource react */
import { afterEach, beforeEach, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { WorkDraft } from "./work-draft";

const { watch, held, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let reply: (response: Response) => void;
let created: number;

const status = (): string | undefined =>
  document.querySelector("form > [data-studio-status]")?.textContent;
function find(name: string): HTMLButtonElement {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name,
  );
  if (!button) throw new Error(`No button ${name}`);
  return button;
}
async function press(name: string): Promise<void> {
  await act(async () => find(name).click());
  await settle();
}
async function answer(response: Response): Promise<void> {
  await act(async () => reply(response));
  await settle();
}

beforeEach(async () => {
  created = 0;
  const saved = new Promise<Response>((resolve) => {
    reply = resolve;
  });
  windowInstance = new Window({ url: "http://brain.test/studio" });
  windowInstance.document.body.innerHTML =
    '<div id="root" data-studio-root data-studio-principal-id="noor"></div>';
  restoreGlobals = installDomGlobals(windowInstance, {
    FormData: windowInstance.FormData,
  });
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (_input, init) => {
      if (init?.method === "POST") {
        created += 1;
        return held(saved);
      }
      return Response.json({
        types: [
          {
            entityType: "assignment",
            classification: "content",
            capabilities: { canRead: true, canCreate: true, canUpdate: true },
          },
        ],
        groupings: [],
        workspaces: [],
      });
    }),
  });
  const container = document.getElementById("root");
  if (!container) throw new Error("No root");
  root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <StudioApiProvider api={api}>
          <WorkDraft
            type="assignment"
            label="Draft an assignment"
            initial="Survey"
            body="Ask ten people."
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await press("Draft an assignment");
  const confirm = document.querySelector<HTMLInputElement>(
    'input[name="confirm"]',
  );
  if (!confirm) throw new Error("Nothing to confirm");
  confirm.checked = true;
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("is saved once, and then opened from here", async () => {
  await press("Save assignment");
  expect(status()).toBe("Saving…");
  expect(find("Save assignment").disabled).toBe(true);
  expect(find("Cancel").disabled).toBe(true);
  await answer(Response.json({ entityId: "survey", jobId: "1" }));
  expect(created).toBe(1);
  expect(document.querySelector("a")?.textContent).toBe(
    "Open saved assignment",
  );
  expect(document.querySelector("a")?.getAttribute("href")).toContain(
    "assignment/survey",
  );
});

it("stays, but is not sent again, when the save may have landed", async () => {
  await press("Save assignment");
  await answer(new Response("lost", { status: 500 }));
  expect(status()).toBe(
    "Could not confirm the save. Check the assignment list before trying again.",
  );
  expect(document.querySelector("textarea")?.value).toBe("Ask ten people.");
  expect(find("Save assignment").disabled).toBe(true);
  expect(find("Cancel").disabled).toBe(false);
  expect(created).toBe(1);
});
