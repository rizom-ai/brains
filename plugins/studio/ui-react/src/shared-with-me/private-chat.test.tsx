/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SharedChatView } from "../../../src/shared-chat";
import { StudioApi } from "../api";
import { StudioApiProvider } from "../studio-api-context";
import { PrivateChat } from "./private-chat";

const OPEN: SharedChatView = {
  userId: "alice",
  revision: "one",
  records: [
    {
      grantId: "forecast",
      entityType: "note",
      label: "Note",
      format: "text",
      title: "Planning",
      updated: "2026-01-01T00:00:00Z",
    },
  ],
  turns: [
    {
      id: "turn",
      question: "What changed?",
      text: "The forecast moved",
      format: "answer",
      titles: ["Planning"],
    },
  ],
};
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let answers: ReturnType<typeof Promise.withResolvers<Response>>[];

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (): Promise<Response> => {
    const answer = Promise.withResolvers<Response>();
    answers.push(answer);
    return answer.promise;
  },
});
const reply = (nth: number, body: object, status = 200): Promise<void> =>
  act(async () => {
    answers[nth]?.resolve(Response.json(body, { status }));
    await Bun.sleep(1);
  });
const button = (label: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
const clear = (): Promise<void> =>
  act(async () => button("Clear conversation")?.click());
const said = (role: "alert" | "status"): string | undefined =>
  document.querySelector(`[role="${role}"]`)?.textContent;

beforeEach(async () => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLInputElement: windowInstance.HTMLInputElement,
  });
  answers = [];
  const page = document.createElement("div");
  page.setAttribute("data-studio-root", "");
  page.setAttribute("data-studio-principal-id", "alice");
  document.body.append(page);
  root = createRoot(page);
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <PrivateChat close={() => undefined} />
      </StudioApiProvider>,
    ),
  );
  expect(said("status")).toBe("Loading private chat…");
  await reply(0, OPEN);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

it("does one thing at a time, and says so until it is answered", async () => {
  await clear();
  expect(said("status")).toBe("Working…");
  expect(button("Clear conversation")?.disabled).toBe(true);
  await reply(1, { error: "Not now." }, 503);
  expect(said("alert")).toBe("Not now.");
  expect(said("status")).toBeUndefined();
  expect(document.body.textContent).toContain("The forecast moved");
  await clear();
  expect(said("alert")).toBeUndefined();
  await reply(2, { ...OPEN, revision: "two", turns: [] });
  expect(said("status")).toBeUndefined();
  expect(document.body.textContent).not.toContain("The forecast moved");
});

it("drops an answer that comes after access ended", async () => {
  await clear();
  // The transcript is still checked while the answer is pending.
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await reply(2, { error: "Forbidden" }, 403);
  expect(said("alert")).toContain("your access changed");
  await reply(1, OPEN);
  expect(said("alert")).toContain("your access changed");
  expect(document.body.textContent).not.toContain("The forecast moved");
});

it("does not say that a question is kept once the page was away", async () => {
  await clear();
  await reply(1, { error: "Bad" }, 400);
  expect(said("alert")).toContain("Your question is kept.");
  await act(async () => {
    window.dispatchEvent(new Event("pagehide"));
  });
  expect(said("alert")).toBeUndefined();
  expect(said("status")).toBe("Loading private chat…");
});
