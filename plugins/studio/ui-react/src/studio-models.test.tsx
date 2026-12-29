/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioModels from "./studio-models";

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
beforeEach(() => {
  dom = new Window({ url: "https://studio.test/studio" });
  Object.defineProperty(dom, "isSecureContext", {
    value: true,
    configurable: true,
  });
  restore = installDomGlobals(dom, {
    MutationObserver: dom.MutationObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    Event: dom.Event,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

async function click(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (item) => item.textContent === label,
  );
  if (!button) throw new Error(`Missing ${label}`);
  await act(async () => button.click());
}
const shown = (): string => document.body.textContent;

it("says when the Brain is too busy, then follows a restart until the changes run", async () => {
  let isPending = true;
  let restartStatus = 423;
  let reads = 0;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_path, init): Promise<Response> => {
      if (init?.method === "POST")
        return new Response(null, { status: restartStatus });
      reads++;
      return Response.json({
        revision: 3,
        writable: true,
        pending: isPending,
        canRestart: true,
        choices: {},
        providers: [],
        roles: [],
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioModels />
      </StudioApiProvider>,
    ),
  );
  await click("Review and apply");
  await click("Apply now");
  expect(shown()).toContain("Saved. The Brain is busy");
  restartStatus = 202;
  await click("Review and apply");
  expect(shown()).not.toContain("The Brain is busy");
  await click("Apply now");
  expect(shown()).toContain("Restarting the Brain…");
  const before = reads;
  await act(async () => Bun.sleep(1700));
  expect(reads).toBe(before + 1);
  expect(shown()).toContain("Restarting the Brain…");
  isPending = false;
  await act(async () => Bun.sleep(1700));
  expect(shown()).toContain("Changes applied.");
  expect(shown()).not.toContain("Saved, not running yet");
}, 15_000);
