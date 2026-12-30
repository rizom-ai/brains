/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { RecordSharing } from "./record-sharing";
import { StudioApiProvider } from "./studio-api-context";

const BOARD = { grantId: "gg", name: "Board", members: ["Anna"] };
const PANEL = {
  confirmation: "k".repeat(64),
  contentHash: "hash",
  additional: true,
  label: "Note",
  file: false,
  title: "Budget",
  visibility: "restricted",
  candidates: [],
  readers: [],
  groups: [],
  groupReaders: [BOARD],
};
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let sent: string[];
let answer: ReturnType<typeof Promise.withResolvers<Response>>;
let written: number;

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (_input, init): Promise<Response> => {
    sent.push(String(init?.body));
    answer = Promise.withResolvers<Response>();
    return answer.promise;
  },
});
const removal = (): HTMLButtonElement | null =>
  document.querySelector('[aria-label="Remove access for Board"]');
const named = (label: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
const press = (button: HTMLButtonElement | null | undefined): Promise<void> =>
  act(async () => {
    if (!button) throw new Error(`Not there: ${document.body.textContent}`);
    button.click();
  });
const reply = (body: object, status = 200): Promise<void> =>
  act(async () => {
    answer.resolve(Response.json(body, { status }));
    await Bun.sleep(1);
  });

beforeEach(async () => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    NodeFilter: windowInstance.NodeFilter,
    HTMLInputElement: windowInstance.HTMLInputElement,
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  sent = [];
  written = 0;
  const page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <RecordSharing
          entity={{
            id: "id",
            entityType: "note",
            contentHash: "hash",
            updated: "",
            frontmatter: { visibility: "restricted" },
          }}
          dirty={false}
          onChange={() => undefined}
          onWritten={() => {
            written += 1;
          }}
        />
      </StudioApiProvider>,
    ),
  );
  await press(named("Share"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  // A dialog gives the focus back a moment later.
  await act(async () => void (await Bun.sleep(1)));
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

it("offers only the same request again until it is answered", async () => {
  expect(document.body.textContent).toContain("Checking access…");
  expect(named("Share")?.disabled).toBe(true);
  await reply(PANEL);
  await press(removal());
  await reply({ error: "Sharing is unavailable. Try again." }, 503);
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "Sharing is unavailable. Try again.",
  );
  expect(removal()).toBeNull();
  await press(named("Try again"));
  expect(sent[2]).toBe(sent[1] ?? "none");
  // While it is sent again the panel, which may be out of date, stays away.
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(named("Try again")?.disabled).toBe(true);
  expect(removal()).toBeNull();
  await reply({ ...PANEL, contentHash: "hash-2", groupReaders: [] });
  expect(named("Try again")).toBeUndefined();
  expect(document.body.textContent).toContain("Board no longer reads this.");
});

it("tells of a new version that is written after it was closed", async () => {
  await reply(PANEL);
  await press(removal());
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(written).toBe(0);
  await reply({ ...PANEL, contentHash: "hash-2", groupReaders: [] });
  expect(written).toBe(1);
});
