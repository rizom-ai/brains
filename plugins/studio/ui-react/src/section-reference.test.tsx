/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor } from "./api";
import { PageTextsStatus, SectionReferenceValue } from "./section-reference";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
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

const reference = {
  language: "en",
  values: {
    headline: "Write to us",
    points: [{ label: "Mail" }, { label: "Phone" }],
    note: "",
  },
};

async function show(descriptor: FieldDescriptor): Promise<void> {
  await act(async () =>
    root.render(
      <SectionReferenceValue descriptor={descriptor} reference={reference} />,
    ),
  );
}

test("a text shows the default language's words, named by their language", async () => {
  await show({ name: "headline", label: "Headline", widget: "string" });
  expect(document.body.textContent).toBe("English Write to us");
});

test("a list shows the default language's items, a line each", async () => {
  await show({
    name: "points",
    label: "Points",
    widget: "list",
    fields: [{ name: "label", label: "Label", widget: "string" }],
  });
  expect(document.body.textContent).toBe("English MailPhone");
  expect(document.querySelectorAll("br")).toHaveLength(1);
  expect(document.querySelector("input, textarea, button")).toBeNull();
});

test("a field the default language leaves empty shows nothing", async () => {
  await show({ name: "note", label: "Note", widget: "string" });
  expect(document.body.textContent).toBe("");
  await show({ name: "missing", label: "Missing", widget: "string" });
  expect(document.body.textContent).toBe("");
});

test("a page in another language says which sections still have no text", async () => {
  await act(async () =>
    root.render(
      <PageTextsStatus
        pageTexts={{ language: "zh-TW", total: 7, missing: ["epilogue"] }}
      />,
    ),
  );
  expect(document.body.textContent).toContain(
    "1 of 7 sections have no text yet (epilogue)",
  );
  await act(async () =>
    root.render(
      <PageTextsStatus
        pageTexts={{ language: "zh-TW", total: 7, missing: [] }}
      />,
    ),
  );
  expect(document.body.textContent).toContain("all 7 sections have their text");
});
