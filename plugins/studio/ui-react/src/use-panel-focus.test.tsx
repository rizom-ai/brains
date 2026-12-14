/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act, useRef, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { usePanelFocus } from "./use-panel-focus";
import { StudioEditorProperties } from "./studio-editor-content";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLElement: windowInstance.HTMLElement,
    MutationObserver: windowInstance.MutationObserver,
    KeyboardEvent: windowInstance.KeyboardEvent,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

function Panel({ locked = false }: { locked?: boolean }): ReactElement {
  const ref = useRef<HTMLElement>(null);
  usePanelFocus(ref, "textarea", "[data-opener]");
  return (
    <aside ref={ref}>
      <button type="button">Close</button>
      <textarea aria-label="Message" disabled={locked} />
    </aside>
  );
}

function Page({
  open,
  locked = false,
}: {
  open: boolean;
  locked?: boolean;
}): ReactElement {
  return (
    <>
      <button type="button" data-opener="">
        Ask
      </button>
      {open && <Panel locked={locked} />}
    </>
  );
}

test("an opened panel takes focus to its input, and gives it back when it closes", async () => {
  await act(async () => root.render(<Page open={false} />));
  const opener = document.querySelector<HTMLElement>("[data-opener]");
  opener?.focus();
  await act(async () => root.render(<Page open />));
  expect(document.activeElement?.tagName).toBe("TEXTAREA");

  // Closing from inside the panel: focus would otherwise fall to the page.
  document.querySelector<HTMLElement>("aside button")?.focus();
  await act(async () => root.render(<Page open={false} />));
  expect(document.activeElement).toBe(opener);
});

test("Details takes focus only as a sheet, respects inner controls and restores the trigger", async () => {
  let closes = 0;
  const render = (sheet: boolean): ReactElement => (
    <>
      <button className="studio-details-toggle" type="button">
        Details
      </button>
      <StudioEditorProperties
        presentation="split"
        reveal={false}
        sheet={sheet}
        onCloseSheet={() => {
          closes++;
        }}
      >
        <input onKeyDown={(event) => event.preventDefault()} />
      </StudioEditorProperties>
    </>
  );
  await act(async () => root.render(render(false)));
  const opener = document.querySelector<HTMLButtonElement>(
    ".studio-details-toggle",
  );
  opener?.focus();
  await act(async () => root.render(render(true)));
  expect(document.activeElement?.textContent).toBe("Done");
  const escape = (): KeyboardEvent =>
    new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
  document.querySelector("input")?.dispatchEvent(escape());
  expect(closes).toBe(0);
  document.activeElement?.dispatchEvent(escape());
  expect(closes).toBe(1);
  await act(async () => root.render(render(false)));
  expect(document.activeElement).toBe(opener);
});

test("a panel opening locked takes focus once its input unlocks", async () => {
  await act(async () => root.render(<Page open={false} />));
  document.querySelector<HTMLElement>("[data-opener]")?.focus();
  await act(async () => root.render(<Page open locked />));
  expect(document.activeElement?.tagName).not.toBe("TEXTAREA");
  await act(async () => root.render(<Page open locked={false} />));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(document.activeElement?.tagName).toBe("TEXTAREA");
});

test("a panel mounted while focus is elsewhere does not take it", async () => {
  const elsewhere = document.body.appendChild(document.createElement("input"));
  elsewhere.focus();
  await act(async () => root.render(<Page open />));
  expect(document.activeElement).toBe(elsewhere);
});

test("a panel closed while focus is elsewhere leaves focus there", async () => {
  await act(async () => root.render(<Page open />));
  const elsewhere = document.body.appendChild(document.createElement("input"));
  elsewhere.focus();
  await act(async () => root.render(<Page open={false} />));
  expect(document.activeElement).toBe(elsewhere);
});
