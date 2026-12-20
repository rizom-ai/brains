import { describe, expect, it } from "bun:test";
import { watchVisiblePage } from "./watch-visible-page";

describe("watchVisiblePage", () => {
  it("refreshes now and whenever the page is shown, clears when it is hidden away, and stops on dispose", () => {
    const calls: string[] = [];
    const dispose = watchVisiblePage(
      () => calls.push("refresh"),
      () => calls.push("clear"),
    );
    expect(calls).toEqual(["refresh"]);
    document.dispatchEvent(new window.Event("visibilitychange"));
    window.dispatchEvent(new window.Event("pageshow"));
    window.dispatchEvent(new window.Event("pagehide"));
    expect(calls).toEqual(["refresh", "refresh", "refresh", "clear"]);
    dispose();
    document.dispatchEvent(new window.Event("visibilitychange"));
    window.dispatchEvent(new window.Event("pageshow"));
    window.dispatchEvent(new window.Event("pagehide"));
    expect(calls).toHaveLength(4);
  });
});
