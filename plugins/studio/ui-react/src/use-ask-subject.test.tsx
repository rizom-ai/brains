/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { OpenPage, OpenRecord } from "./app-view-props";
import { useAskSubject } from "./use-ask-subject";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let told: (OpenRecord | OpenPage | null)[];
let renders: number;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  told = [];
  renders = 0;
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

/** Studio as it is around a page: told what is beside, it draws again. */
function Studio(props: { open: string | null; asks: boolean }): ReactElement {
  const [beside, setBeside] = useState<OpenRecord | OpenPage | null>(null);
  renders += 1;
  return <Page {...props} beside={beside} tell={setBeside} />;
}
function Page(props: {
  open: string | null;
  asks: boolean;
  beside: OpenRecord | OpenPage | null;
  tell: (beside: OpenRecord | OpenPage | null) => void;
}): null {
  told = [...told, props.beside];
  // Fresh objects on every render, as the page's own are.
  useAskSubject({
    detail:
      props.open === null
        ? null
        : {
            title: "Order the lanterns",
            record: { entityType: "action-item", id: props.open },
          },
    active: {
      id: "action-board:board",
      label: "Board",
      ...(props.asks && { asks: true as const }),
    },
    tell: props.tell,
  });
  return null;
}
const shown = async (open: string | null, asks = true): Promise<unknown> => {
  await act(async () => root.render(<Studio open={open} asks={asks} />));
  return told.at(-1);
};

it("is the page while nothing is open on it, and what is open otherwise", async () => {
  expect(await shown(null)).toEqual({
    page: "action-board:board",
    title: "Board",
  });
  expect(await shown("c1")).toEqual({
    entityType: "action-item",
    id: "c1",
    title: "Order the lanterns",
  });
  expect(await shown(null)).toMatchObject({ page: "action-board:board" });
});

it("is nothing on a page the brain cannot read", async () => {
  expect(await shown(null, false)).toBeNull();
  expect(await shown("c1", false)).toMatchObject({ id: "c1" });
});

it("tells Studio once, however often the page is drawn", async () => {
  await shown(null);
  const settled = renders;
  expect(settled).toBeLessThan(5);
  await act(async () => {
    await Bun.sleep(5);
  });
  expect(renders).toBe(settled);
});
