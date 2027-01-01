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
import { TaskProposal } from "./task-proposal";

const { watch, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
/** How the board answers a task that is added. */
let onAdd: () => Response;
let added: number;

const text = (): string => document.getElementById("root")?.textContent ?? "";
const find = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name);
async function press(name: string): Promise<void> {
  const button = find(name);
  if (!button) throw new Error(`No button ${name}`);
  await act(async () => button.click());
  await settle();
}

beforeEach(async () => {
  added = 0;
  onAdd = (): Response => Response.json({ result: {} });
  windowInstance = new Window({ url: "http://brain.test/studio" });
  windowInstance.document.body.innerHTML =
    '<div id="root" data-studio-root data-studio-principal-id="noor"></div>';
  restoreGlobals = installDomGlobals(windowInstance);
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (_input, init) => {
      if (init?.method === "POST") {
        added += 1;
        return onAdd();
      }
      return Response.json({
        workspace: {
          id: "action-board:board",
          data: {
            view: {
              title: "Tasks",
              blocks: [],
              primaryAction: {
                actionId: "create",
                label: "New task",
                input: { project: "Harbor", expectedVisibility: "shared" },
              },
            },
          },
        },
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
          <TaskProposal title="Check the budget" project="Harbor" />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await press("Review as task");
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("says that the task was added, and does not offer it again", async () => {
  await press("New task");
  expect(text()).toBe("Added to Tasks.");
  expect(added).toBe(1);
});

it("does not offer a task again that the board may already have", async () => {
  onAdd = (): Response => new Response("lost", { status: 500 });
  await press("New task");
  expect(text()).toBe(
    "Could not confirm the task. Check Tasks before trying again.",
  );
  expect(added).toBe(1);
});

it("keeps the task on offer when the board says why it was not added", async () => {
  onAdd = (): Response =>
    Response.json({ result: { status: "refused", message: "No owner" } });
  await press("New task");
  expect(find("New task")?.disabled).toBe(false);
});
