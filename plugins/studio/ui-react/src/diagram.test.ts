import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { isDiagram, watchDiagram, type Diagram } from "./diagram";

let window: Window;
let restore: RestoreGlobals;
beforeEach(() => {
  window = new Window();
  restore = installDomGlobals(window);
});
afterEach(async () => {
  restore();
  await window.happyDOM.close();
});

const picture = (title: string): Diagram => ({
  src: "data:,",
  width: 1,
  height: 1,
  least: 1,
  title,
});
const settle = (): Promise<void> => Bun.sleep(5);

it("knows a diagram by the language its block names", () => {
  expect(isDiagram("Mermaid")).toBe(true);
  expect(isDiagram("ts")).toBe(false);
});

it("draws again when the colors change, and never after it was let go", async () => {
  const shown: (string | undefined)[] = [];
  let drawn = 0;
  const stop = watchDiagram(
    "a",
    (diagram) => shown.push(diagram?.title),
    async () => picture(`${++drawn}`),
  );
  await settle();
  document.documentElement.setAttribute("data-climate", "instrument");
  await settle();
  expect(shown).toEqual(["1", "2"]);
  stop();
  document.documentElement.setAttribute("data-climate", "paper");
  await settle();
  expect(shown).toEqual(["1", "2"]);
});

it("shows the newest drawing, not one that came in late", async () => {
  const shown: (string | undefined)[] = [];
  const waiting: ((diagram: Diagram) => void)[] = [];
  watchDiagram(
    "a",
    (diagram) => shown.push(diagram?.title),
    () => new Promise((resolve) => waiting.push(resolve)),
  );
  document.documentElement.setAttribute("data-climate", "instrument");
  await settle();
  waiting[1]?.(picture("dark"));
  waiting[0]?.(picture("light"));
  await settle();
  expect(shown).toEqual(["dark"]);
});

it.each([
  'flowchart LR\n  A["<img src=https://elsewhere.test/a.png>"]',
  'flowchart LR\n  A@{ img: "https://elsewhere.test/a.png" }',
  "flowchart LR\n  A\n  style A fill:url(https://elsewhere.test/a)",
  "flowchart LR\n  A[\"<b style='background:u\\72l(https://elsewhere.test/a)'>\"]",
])(
  "keeps the text of a diagram that brings something in: %s",
  async (source) => {
    const shown: (Diagram | null)[] = [];
    watchDiagram(source, (diagram) => shown.push(diagram));
    await settle();
    expect(shown).toEqual([null]);
  },
);
