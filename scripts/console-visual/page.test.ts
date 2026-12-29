import { describe, expect, it } from "bun:test";
import {
  boundPageCall,
  describeLiveness,
  scriptExcerpt,
  watchNavigation,
} from "./page";

describe("navigation idle", () => {
  it("ignores outgoing pagehide requests before and after the new document, not its own delayed fetches", () => {
    const page = new EventTarget();
    const url = "http://localhost/chat?session=cards";
    let time = 0;
    const watch = watchNavigation(page, `${url}#messages`, () => time);
    const start = (
      requestId: string,
      loaderId: string,
      type = "Fetch",
      href = "/api/chat/continuity",
    ): void => {
      page.dispatchEvent(
        new MessageEvent("Network.requestWillBeSent", {
          data: { requestId, loaderId, type, request: { url: href } },
        }),
      );
    };
    const finish = (
      requestId: string,
      event = "Network.loadingFinished",
    ): void => {
      page.dispatchEvent(new MessageEvent(event, { data: { requestId } }));
    };
    start("before", "previous");
    start("document", "current", "Document", url);
    start("after", "previous");
    start("frame", "child", "Document", "http://localhost/preview");
    start("draft", "current");
    start("image", "current", "Image", "/fixture/verdigris.png");
    finish("document");
    time += 500;
    expect(watch.idle()).toBe(false);
    finish("image", "Network.loadingFailed");
    time += 500;
    expect(watch.idle()).toBe(false);
    finish("draft");
    time += 499;
    expect(watch.idle()).toBe(false);
    time += 1;
    expect(watch.idle()).toBe(true);
    finish("after");
    expect(watch.idle()).toBe(true);
    watch.dispose();
    start("next", "current");
    expect(watch.idle()).toBe(true);
  });
});

const hung = (): Promise<never> => new Promise<never>(() => {});

describe("scriptExcerpt", () => {
  it("names a short page script whole, on one line", () => {
    expect(scriptExcerpt("(() =>\n    document.fonts.ready\n)()")).toBe(
      "(() => document.fonts.ready )()",
    );
  });

  it("cuts a long page script to its opening", () => {
    const excerpt = scriptExcerpt(
      `(() => { ${"window.scrollTo(0, 0); ".repeat(40)}})()`,
    );

    expect(excerpt).toHaveLength(160);
    expect(excerpt.startsWith("(() => { window.scrollTo(0, 0);")).toBe(true);
    expect(excerpt.endsWith("…")).toBe(true);
  });
});

describe("boundPageCall", () => {
  it("returns the call's result when it answers in time", async () => {
    expect(
      await boundPageCall(Promise.resolve(42), "evaluate 41 + 1", hung, 1_000),
    ).toBe(42);
  });

  it("fails a stalled call naming it and the page's state", async () => {
    await expect(
      boundPageCall(
        hung(),
        "evaluate (() => document.fonts.ready)()",
        () => Promise.resolve("the page still answers: 30 frames"),
        20,
      ),
    ).rejects.toThrow(
      "evaluate (() => document.fonts.ready)() did not finish within 20ms; the page still answers: 30 frames",
    );
  });

  it("passes the call's own failure through without probing the page", async () => {
    await expect(
      boundPageCall(
        Promise.reject(new Error("Execution context was destroyed")),
        "evaluate document.title",
        () => Promise.reject(new Error("probed a page that answered")),
        1_000,
      ),
    ).rejects.toThrow("Execution context was destroyed");
  });
});

describe("describeLiveness", () => {
  it("reports a page that answers with its state", async () => {
    expect(
      await describeLiveness(
        Promise.resolve("60 animation frames in 500ms, visible"),
        1_000,
      ),
    ).toBe("the page still answers: 60 animation frames in 500ms, visible");
  });

  it("reports a page that does not answer at all", async () => {
    expect(await describeLiveness(hung(), 20)).toBe(
      "the page does not answer an evaluation either: liveness probe did not finish within 20ms",
    );
  });
});
