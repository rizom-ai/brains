/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { OperatorActionButton } from "./operator-view-actions";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let sent: RuntimeOperatorActionControl[];
let answer: () => Promise<unknown>;

const purge = {
  actionId: "purge",
  label: "Purge exports",
  input: { scope: "all" },
};
const show = (action: RuntimeOperatorActionControl): Promise<void> =>
  act(async () =>
    root.render(
      <OperatorActionButton
        action={action}
        onAction={(invocation) => {
          sent.push(invocation);
          return answer();
        }}
      />,
    ),
  );
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
};
const press = (label: string): Promise<void> =>
  act(async () => button(label).click());
const text = (): string => document.body.textContent;

beforeEach(() => {
  sent = [];
  answer = async (): Promise<unknown> => ({});
  windowInstance = new Window({ url: "https://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    HTMLInputElement: windowInstance.HTMLInputElement,
    MutationObserver: windowInstance.MutationObserver,
    NodeFilter: windowInstance.NodeFilter,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

test("two presses in one moment do it once", async () => {
  const work = Promise.withResolvers<unknown>();
  answer = (): Promise<unknown> => work.promise;
  await show(purge);
  await act(async () => {
    const trigger = button("Purge exports");
    trigger.click();
    trigger.click();
  });
  expect(sent).toHaveLength(1);
  expect(button("Working…").disabled).toBe(true);
  await act(async () => work.resolve({}));
  expect(text()).toContain("Completed.");
  await press("Purge exports");
  expect(sent).toHaveLength(2);
});

test("how it last ended stays readable while it is asked again, and after a no", async () => {
  await show({
    ...purge,
    confirmation: { kind: "static", message: "Purge every export?" },
  });
  await press("Purge exports");
  await press("Confirm action");
  expect(text()).toContain("Completed.");

  await press("Purge exports");
  expect(text()).toContain("Purge every export?");
  expect(text()).toContain("Completed.");
  await press("Cancel");
  expect(text()).not.toContain("Purge every export?");
  expect(text()).toContain("Completed.");
  expect(sent).toHaveLength(1);
});

test("the question stays until what was agreed to is done", async () => {
  await show({
    ...purge,
    confirmation: { kind: "static", message: "Purge every export?" },
  });
  const work = Promise.withResolvers<unknown>();
  answer = (): Promise<unknown> => work.promise;
  await press("Purge exports");
  await press("Confirm action");
  expect(text()).toContain("Purge every export?");
  await act(async () => work.reject(new Error("The disk is full.")));
  expect(text()).not.toContain("Purge every export?");
  expect(text()).toContain("The disk is full.");
});

test("says why it could not ask, and asks when pressed again", async () => {
  answer = async (): Promise<unknown> => ({ unexpected: true });
  await show({ ...purge, confirmation: { kind: "prepared" } });
  await press("Purge exports");
  expect(document.querySelector("small")?.textContent).toBeTruthy();
  answer = async (): Promise<unknown> => ({
    kind: "prepared-confirmation",
    token: "one",
    summary: "Purge 12 exports.",
    expiresAt: "2026-12-30T00:00:00.000Z",
  });
  await press("Purge exports");
  expect(document.querySelector("small")).toBeNull();
  expect(text()).toContain("Purge 12 exports.");
  await press("Confirm action");
  expect(sent.at(-1)?.invocation).toEqual({ mode: "execute", token: "one" });
});
