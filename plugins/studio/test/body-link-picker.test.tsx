/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { StateEffect } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { installDomGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BodyLinkPicker } from "../ui-react/src/body-link-picker";

describe("the link picker's place", () => {
  let window: Window;
  let restore: () => void;
  let root: Root;
  let view: EditorView;

  beforeEach(() => {
    window = new Window({
      url: "https://studio.test/studio",
      width: 1024,
      height: 768,
    });
    restore = installDomGlobals(window, {
      MutationObserver: window.MutationObserver,
      ResizeObserver: window.ResizeObserver,
      requestAnimationFrame: window.requestAnimationFrame.bind(window),
      cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
      getComputedStyle: window.getComputedStyle.bind(window),
    });
    const doc = "Keep the field notes close.";
    view = new EditorView({
      doc,
      selection: { anchor: doc.length },
      parent: document.body.appendChild(document.createElement("div")),
    });
    root = createRoot(document.body.appendChild(document.createElement("div")));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    view.destroy();
    await window.happyDOM.abort();
    window.close();
    restore();
  });

  test("follows the cursor when its line is drawn again", async () => {
    // Where the cursor's line puts it: its Markdown while the writing has
    // focus, its drawn link once the search takes it.
    let cursorLeft = 380;
    view.coordsAtPos = (): ReturnType<EditorView["coordsAtPos"]> => ({
      left: cursorLeft,
      right: cursorLeft,
      top: 600,
      bottom: 620,
    });
    await act(async () =>
      root.render(
        <BodyLinkPicker
          view={view}
          host={createRef<HTMLElement>()}
          findEntries={async () => []}
          onClose={() => undefined}
        />,
      ),
    );
    const picker = document.querySelector<HTMLElement>("[data-link-picker]");
    expect(picker?.style.left).toBe("380px");

    cursorLeft = 138;
    await act(async () => {
      view.dispatch({
        effects: StateEffect.appendConfig.of(
          EditorView.decorations.of(
            Decoration.set([Decoration.mark({ class: "drawn" }).range(9, 20)]),
          ),
        ),
      });
      await Bun.sleep(0);
    });
    expect(picker?.style.left).toBe("138px");
  });
});
