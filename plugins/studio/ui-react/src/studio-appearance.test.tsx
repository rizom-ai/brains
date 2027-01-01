/** @jsxImportSource react */
import type { DashboardAppearanceView } from "@brains/contracts/dashboard-appearance";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioAppearance from "./studio-appearance";

const published: DashboardAppearanceView = {
  appearance: {
    revision: 2,
    introduction: "Field notes",
    logoId: null,
    coverId: null,
  },
  choices: [],
  title: "Mira",
  description: "A brain",
  href: "/dashboard",
};

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let writes: unknown[];
/** The brain's answers, each given when the test says so. */
let read: Deferred<Response>;
let write: Deferred<Response>;

beforeEach(async () => {
  dom = new Window({ url: "https://studio.test/studio" });
  restore = installDomGlobals(dom, {
    Event: dom.Event,
    HTMLTextAreaElement: dom.HTMLTextAreaElement,
    scrollTo: (): void => undefined,
    self: dom,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  writes = [];
  read = deferred();
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_path, init): Promise<Response> => {
      if (init?.method !== "POST") return read.promise;
      writes.push(JSON.parse(String(init.body)));
      write = deferred();
      return write.promise;
    },
  });
  const router = createRouter({
    routeTree: createRootRoute({ component: StudioAppearance }),
    history: createMemoryHistory(),
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <RouterProvider router={router} />
      </StudioApiProvider>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (each) => each.textContent === label,
  );
  if (!found) throw new Error(`Missing ${label}`);
  return found;
}
const click = (label: string): Promise<void> =>
  act(async () => button(label).click());
function introduction(): HTMLTextAreaElement {
  const field = document.querySelector("textarea");
  if (!field) throw new Error("Missing introduction");
  return field;
}
const type = (text: string): Promise<void> =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(introduction(), text);
    introduction().dispatchEvent(new Event("input", { bubbles: true }));
  });
const said = (role: "status" | "alert"): string | undefined =>
  document.querySelector(`[role=${role}]`)?.textContent;

it("discards a featured record where none was published", async () => {
  await act(async () =>
    read.resolve(
      Response.json({
        ...published,
        choices: [{ kind: "works", id: "post:rivers", title: "Rivers" }],
      }),
    ),
  );
  const select = document.querySelector("select");
  if (!select) throw new Error("Missing featured choice");
  await act(async () => {
    select.value = "post:rivers";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(select.value).toBe("post:rivers");
  expect(said("status")).toBe("Not yet published");
  await click("Discard changes");
  expect(select.value).toBe("");
  expect(button("Save appearance").disabled).toBe(true);
});

it("says when the page could not be read", async () => {
  expect(said("status")).toBe("Loading appearance…");
  await act(async () => read.resolve(new Response(null, { status: 503 })));
  expect(said("alert")).toBe("Could not load Dashboard appearance.Retry");
  expect(document.querySelector("textarea")).toBeNull();
  read = Promise.withResolvers<Response>();
  await click("Retry");
  expect(said("alert")).toBeUndefined();
  expect(said("status")).toBe("Loading appearance…");
  await act(async () => read.resolve(Response.json(published)));
  expect(document.querySelector("textarea")).not.toBeNull();
});

it("saves the draft, and keeps it when the save is not confirmed", async () => {
  await act(async () => read.resolve(Response.json(published)));
  expect(button("Save appearance").disabled).toBe(true);
  await type("Field notes, revised");
  expect(said("status")).toBe("Not yet published");
  await click("Save appearance");
  expect(button("Saving…").disabled).toBe(true);
  expect(button("Discard changes").disabled).toBe(true);
  expect(document.querySelector("fieldset")?.disabled).toBe(true);
  await act(async () => write.reject(new Error("Offline")));
  expect(said("alert")).toBe(
    "Could not confirm the save. Your changes are still here.",
  );
  expect(introduction().value).toBe("Field notes, revised");

  await click("Save appearance");
  expect(said("alert")).toBeUndefined();
  await act(async () => write.resolve(new Response(null, { status: 409 })));
  expect(said("alert")).toContain("Someone else saved changes.");

  await type("Field notes, again");
  expect(said("alert")).toBeUndefined();
  await click("Save appearance");
  const appearance = {
    ...published.appearance,
    revision: 3,
    introduction: "Field notes, again",
  };
  await act(async () =>
    write.resolve(Response.json({ ...published, appearance })),
  );
  expect(said("status")).toBe("Saved to the public Dashboard.");
  expect(writes).toHaveLength(3);
  expect(button("Save appearance").disabled).toBe(true);

  await type("More");
  expect(said("status")).toBe("Not yet published");
});
