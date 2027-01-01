import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Field } from "./entity-fields";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    MouseEvent: windowInstance.MouseEvent,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

const examples = {
  name: "examples",
  label: "Examples",
  widget: "list",
  field: { name: "examples", label: "Examples", widget: "text" },
};

test("a list of sentences is written one sentence to a box, not as tags", async () => {
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <Field
        descriptor={examples}
        value={["Find me a talk on maps.", "Plan a reading list."]}
        onChange={(value) => changes.push(value)}
      />,
    ),
  );
  const boxes = [...document.querySelectorAll("textarea")];
  expect(boxes.map((box) => box.value)).toEqual([
    "Find me a talk on maps.",
    "Plan a reading list.",
  ]);
  expect(document.querySelector('[data-studio-field="tags"]')).toBeNull();
  const add = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Add an example",
  );
  await act(async () => add?.click());
  expect(changes.at(-1)).toEqual([
    "Find me a talk on maps.",
    "Plan a reading list.",
    "",
  ]);
  const remove = [...document.querySelectorAll("button")].find(
    (button) => button.getAttribute("aria-label") === "Remove example 1",
  );
  await act(async () => remove?.click());
  expect(changes.at(-1)).toEqual(["Plan a reading list."]);
});

test("a choice shows what is stored, also where it is no longer a choice", async () => {
  await act(async () =>
    root.render(
      <Field
        descriptor={{
          name: "value",
          label: "Value",
          widget: "select",
          options: ["Harbor", "Pier"],
        }}
        value="Old quay"
        onChange={() => {}}
      />,
    ),
  );
  const select = document.querySelector("select");
  expect(select?.value).toBe("Old quay");
  expect([...(select?.options ?? [])].map((option) => option.value)).toEqual([
    "",
    "Old quay",
    "Harbor",
    "Pier",
  ]);
});

test("a field says what it is for, as its schema describes it", async () => {
  await act(async () =>
    root.render(
      <Field
        descriptor={{
          name: "tagline",
          label: "Tagline",
          widget: "string",
          description: "One line under the name on the card.",
        }}
        value=""
        onChange={() => {}}
      />,
    ),
  );
  expect(document.body.textContent).toContain(
    "One line under the name on the card.",
  );
});
