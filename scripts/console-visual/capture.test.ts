import { afterEach, describe, expect, it } from "bun:test";
import { chromeBackend, chromeProfile } from "../accessibility/browser";
import { settleVisualCapture } from "./capture";

const CHROMIUM_PATH = process.env["CONSOLE_CHROMIUM_PATH"];

describe.skipIf(!CHROMIUM_PATH)("settleVisualCapture", () => {
  let view: Bun.WebView | undefined;
  afterEach(() => {
    view?.close();
    view = undefined;
  });

  it("finishes a transition already running, so the capture shows its end", async () => {
    view = new Bun.WebView({
      width: 400,
      height: 300,
      backend: chromeBackend(CHROMIUM_PATH ?? ""),
      dataStore: chromeProfile(),
    });
    await view.navigate(
      "data:text/html,<div id=box style='width:80px;height:80px;border:4px solid rgb(0, 0, 0);transition:border-color 10s linear'></div>",
    );
    // A control enabled once its data loads starts a transition before the
    // capture settles: that transition must not still be under way.
    await view.evaluate(`(async () => {
      const box = document.getElementById("box");
      getComputedStyle(box).borderColor;
      box.style.borderColor = "rgb(255, 255, 255)";
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`);
    await settleVisualCapture(view);
    expect(
      await view.evaluate<string>(
        `getComputedStyle(document.getElementById("box")).borderTopColor`,
      ),
    ).toBe("rgb(255, 255, 255)");
  });
});
