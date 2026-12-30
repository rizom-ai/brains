import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Element, Window } from "happy-dom";
import { installGlobals, type RestoreGlobals } from "@brains/test-utils";
import { storyRuntimeScript } from "../../src/story/runtime";
import { pageWindow } from "../page-window";

// Whose answer lights the network, while questions are asked in the box and
// answered ones are opened beneath it, by the script the page runs.

const BRAINS = ["becca", "jo", "lin"];
const from = (name: string): { id: string; title: string; brain: object } => ({
  id: `post:${name}`,
  title: name,
  brain: { name, url: `https://${name}.rizom.ai` },
});

let window: Window;
let restoreGlobals: RestoreGlobals;
let watchers: (() => void)[] = [];

const find = (selector: string): Element => {
  const element = window.document.querySelector(selector);
  if (!element) throw new Error(`Nothing at ${selector}`);
  return element;
};
/** The page's own changes, as its observers hear them. */
const mutate = (): void => watchers.forEach((notify) => notify());

beforeEach(() => {
  window = pageWindow("/ask");
  watchers = [];
  const kept = JSON.stringify([from("jo")]).replaceAll('"', "&quot;");
  window.document.body.innerHTML = `
    <div class="story" data-ask-room="">
      <div class="chapters">
        <div class="net-layer" data-ask-drawing="">
          <svg class="net-stem"></svg>
          <ul class="net-marks">
            ${BRAINS.map((name) => `<li class="net-mark" data-brain="${name}.rizom.ai" data-ask-mark="${name}.rizom.ai"><a href="/agents/${name}" aria-label="${name}"></a></li>`).join("")}
          </ul>
        </div>
        <section class="chapter" id="hero"><div data-ask-box=""></div></section>
        <details name="asked" data-ask-answer="${kept}"><summary>One</summary></details>
        <details name="asked" data-ask-answer="[]"><summary>Two</summary></details>
      </div>
      <figure class="figure" data-stage="0" data-stages="7"></figure>
    </div>`;
  class Watcher {
    constructor(callback: () => void) {
      watchers.push(callback);
    }
    observe(): void {}
  }
  Object.assign(window, { innerHeight: 900, MutationObserver: Watcher });
  restoreGlobals = installGlobals({
    window,
    document: window.document,
    innerHeight: 900,
    scrollY: 0,
    addEventListener: window.addEventListener.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
    CustomEvent: window.CustomEvent,
    MutationObserver: Watcher,
  });
  new Function(storyRuntimeScript)();
});
afterEach(() => restoreGlobals());

/** A question sent from the box: its row waits until the answer begins. */
function ask(): void {
  const box = find("[data-ask-box]");
  const message = window.document.createElement("article");
  message.className = "guest-message";
  const waiting = window.document.createElement("div");
  waiting.className = "brain-box-waiting";
  box.append(message, waiting);
  mutate();
}
/** The waiting row goes, as the answer begins, fails or is stopped. */
function settle(): void {
  find(".brain-box-waiting").remove();
  mutate();
}
function answer(...names: string[]): void {
  find("[data-ask-box]").dispatchEvent(
    new window.CustomEvent("ask:sources", {
      bubbles: true,
      detail: { sources: names.map(from) },
    }),
  );
}
function open(index: number, on = true): void {
  const target = window.document.querySelectorAll("details")[index];
  if (!target) throw new Error("No such question");
  if (on) target.setAttribute("open", "");
  else target.removeAttribute("open");
  target.dispatchEvent(new window.Event("toggle"));
}
function review(domains: string[], sending = false): void {
  find("[data-ask-box]").dispatchEvent(
    new window.CustomEvent("ask:consultation", {
      bubbles: true,
      detail: { domains, sending },
    }),
  );
}
const marked = (name: string): string[] =>
  Array.from(window.document.querySelectorAll(`.net-mark.${name}`)).map(
    (mark) => (mark.getAttribute("data-brain") ?? "").split(".")[0] ?? "",
  );
const lit = (): string[] => marked("is-lit");
const asking = (): boolean => find(".net-layer").classList.contains("asking");

describe("whose answer lights the network", () => {
  test("a saved answer lights its own, and the conversation's come back when it closes", () => {
    answer("becca");
    expect(lit()).toEqual(["becca"]);
    open(0);
    expect(lit()).toEqual(["jo"]);
    open(0, false);
    expect(lit()).toEqual(["becca"]);
  });

  test("a new question puts all lights out, a saved answer's too", () => {
    answer("becca");
    open(0);
    ask();
    expect(asking()).toBe(true);
    expect(lit()).toEqual([]);
    // Closed after that, it brings nothing of the last conversation back.
    open(0, false);
    expect(lit()).toEqual([]);
    settle();
    expect(asking()).toBe(false);
    expect(lit()).toEqual([]);
  });

  test("a saved answer opened while one is on its way lights its own until that one comes", () => {
    ask();
    open(0);
    expect(asking()).toBe(true);
    expect(lit()).toEqual(["jo"]);
    answer("lin");
    expect(lit()).toEqual(["lin"]);
    settle();
    expect(asking()).toBe(false);
    expect(lit()).toEqual(["lin"]);
  });

  test("a saved answer opened while asking stays when the question is stopped", () => {
    ask();
    open(0);
    settle();
    expect(lit()).toEqual(["jo"]);
    open(0, false);
    expect(lit()).toEqual([]);
  });

  test("the drawing lent to the box shows the box's conversation, and is left alone when it does", () => {
    answer("becca");
    open(0);
    window.document.dispatchEvent(new window.Event("ask:lent"));
    expect(lit()).toEqual(["becca"]);
    // With no saved answer in it there is nothing to put away.
    review(["lin.rizom.ai"]);
    window.document.dispatchEvent(new window.Event("ask:lent"));
    expect(marked("is-reviewed")).toEqual(["lin"]);
  });

  test("brains about to be asked are marked over the lights, until an answer or a question", () => {
    answer("becca");
    review(["jo.rizom.ai"], true);
    expect(lit()).toEqual(["becca"]);
    expect(marked("is-reviewed")).toEqual(["jo"]);
    expect(marked("is-outgoing")).toEqual(["jo"]);
    ask();
    expect(marked("is-reviewed")).toEqual([]);
    expect(marked("is-outgoing")).toEqual([]);
  });
});
