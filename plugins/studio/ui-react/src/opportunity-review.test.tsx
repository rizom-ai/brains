/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { untilIdle } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { OpportunityReview } from "./opportunity-review";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";

const opportunity = {
  entityType: "opportunity",
  id: "harbor",
  contentHash: "harbor-1",
  frontmatter: { title: "Harbor", status: "watch" },
  body: "",
  updated: "2026-12-01T00:00:00.000Z",
};

let restoreGlobals: RestoreGlobals;
let root: Root;
let queries: QueryClient;
let opened: string[];
/** The writes that wait for the test's answer, by what they ask for. */
let writes: { asks: string; reply: (response: Response) => void }[];

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (_input, init): Promise<Response> => {
    if ((init?.method ?? "GET") === "GET")
      return Response.json({ entity: opportunity });
    const body = JSON.parse(String(init?.body));
    return new Promise((reply) =>
      writes.push({ asks: body.action?.actionId ?? body.entityType, reply }),
    );
  },
});

const settle = (): Promise<void> => untilIdle(() => queries.isFetching() > 0);
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No ${label}: ${document.body.textContent}`);
  return found;
};
async function press(label: string): Promise<void> {
  await act(async () => button(label).click());
  await settle();
}
async function reply(response: Response): Promise<void> {
  await act(async () => writes.at(-1)?.reply(response));
  await settle();
}
const alert = (): string | undefined =>
  document.querySelector('[role="alert"]')?.textContent;

beforeEach(async () => {
  const windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    FormData: windowInstance.FormData,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  queries = createStudioQueryClient();
  opened = [];
  writes = [];
  const page = document.createElement("div");
  page.setAttribute("data-studio-root", "");
  page.setAttribute("data-studio-principal-id", "u-mara");
  document.body.append(page);
  root = createRoot(page);
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <StudioApiProvider api={api}>
          <OpportunityReview
            id="harbor"
            principal="u-mara"
            group={{
              key: "projects",
              field: "projects",
              label: "Projects",
              types: ["opportunity"],
              rules: { multiple: false, values: ["Harbor"] },
            }}
            roster={[]}
            hasBoard={false}
            opened={(id) => opened.push(id)}
            cancel={() => undefined}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  restoreGlobals();
});

/** Propose a project, choose its value and ask for it to be started. */
async function start(): Promise<void> {
  await press("Propose a project");
  await reply(Response.json({ result: { goal: "Submit", cards: [] } }));
  const value = document.querySelector("select");
  if (!value) throw new Error("No value to choose");
  await act(async () => {
    value.value = "Harbor";
    value.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await press("Start the project");
}

it("proposes a project, and can be asked again when that fails", async () => {
  await press("Propose a project");
  expect(button("Preparing…").disabled).toBe(true);
  expect(button("Back to Opportunities").disabled).toBe(true);
  await reply(Response.json({ error: "broken" }, { status: 500 }));
  expect(alert()).toBe(
    "Couldn’t prepare a proposal. Reopen the opportunity and check it hasn’t changed.",
  );
  expect(button("Propose a project").disabled).toBe(false);
  await press("Propose a project");
  expect(alert()).toBeUndefined();
  await reply(Response.json({ result: { goal: "Submit", cards: [] } }));
  expect(document.querySelector("textarea")?.value).toBe("Submit");
  expect(button("Start the project").disabled).toBe(false);
});

it("starts the project once", async () => {
  await start();
  expect(button("Starting…").disabled).toBe(true);
  expect(button("Back to Opportunities").disabled).toBe(true);
  await reply(Response.json({ entityId: "harbor-project", jobId: "1" }));
  await reply(Response.json({ entityId: "harbor", jobId: "2" }));
  expect(opened).toEqual(["harbor-project"]);
  expect(writes.map(({ asks }) => asks)).toEqual([
    "propose-project",
    "project",
    "opportunity",
  ]);
  expect(alert()).toBeUndefined();
  expect(button("Start the project").disabled).toBe(true);
});

it("does not start the project again when it may have been created", async () => {
  await start();
  await reply(Response.json({ error: "lost" }, { status: 502 }));
  expect(alert()).toBe(
    "Could not confirm creation. Check Projects for this value before trying again.",
  );
  expect(button("Start the project").disabled).toBe(true);
  expect(button("Back to Opportunities").disabled).toBe(false);
  expect(document.querySelector("textarea")?.value).toBe("Submit");
  expect(opened).toEqual([]);
});
