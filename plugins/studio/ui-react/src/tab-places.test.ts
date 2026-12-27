import { installDomGlobals } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { expect, it } from "bun:test";
import { Window } from "happy-dom";
import { boardColumn, clearTabPlaces, tabPlace } from "./tab-places";

it("keeps only recent places for the signed-in owner and resists late writes after logout", () => {
  const browser = new Window({ url: "https://brain.test/studio" });
  const restore = installDomGlobals(browser);
  try {
    const root = document.createElement("div");
    root.setAttribute("data-studio-root", "");
    document.body.append(root);
    const position = z.number().nonnegative();
    const read = (key: string): number | undefined =>
      tabPlace(key, position).saved;
    tabPlace("first", position).save(4);
    expect(window.sessionStorage.length).toBe(0);
    root.setAttribute("data-studio-principal-id", "reader");
    window.history.replaceState({ __TSR_key: "one" }, "");
    boardColumn("cards").save("doing");
    expect(boardColumn("cards").saved).toBe("doing");
    expect(boardColumn("agenda").saved).toBeUndefined();
    window.history.replaceState({ __TSR_key: "two" }, "");
    expect(boardColumn("cards").saved).toBeUndefined();
    const visit = tabPlace("first", position);
    visit.save(24);
    expect(read("first")).toBe(24);
    for (let i = 0; i < 32; i++) tabPlace(`entry-${i}`, position).save(i);
    expect(read("first")).toBeUndefined();
    expect(read("entry-31")).toBe(31);
    root.setAttribute("data-studio-principal-id", "second-reader");
    expect(read("entry-31")).toBeUndefined();
    visit.save(82);
    expect(read("first")).toBeUndefined();
    tabPlace("other", position).save(99);
    root.setAttribute("data-studio-principal-id", "reader");
    clearTabPlaces("reader");
    visit.save(90);
    expect(window.sessionStorage.length).toBe(1);
    root.setAttribute("data-studio-principal-id", "second-reader");
    expect(read("other")).toBe(99);
  } finally {
    restore();
    browser.close();
  }
});
