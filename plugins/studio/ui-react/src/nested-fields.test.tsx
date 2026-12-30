/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor } from "./api";
import { Field } from "./entity-fields";
import { StudioSystemFields } from "./studio-system-fields";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    KeyboardEvent: windowInstance.KeyboardEvent,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    HTMLSelectElement: windowInstance.HTMLSelectElement,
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

const thanks: FieldDescriptor = {
  name: "thanks",
  label: "Thanks",
  widget: "object",
  required: false,
  fields: [
    { name: "title", label: "Title", widget: "string" },
    { name: "body", label: "Body", widget: "text", required: false },
    {
      name: "showResults",
      label: "Show Results",
      widget: "boolean",
      required: false,
    },
  ],
};

const steps: FieldDescriptor = {
  name: "steps",
  label: "Steps",
  widget: "list",
  fields: [
    { name: "title", label: "Title", widget: "string", required: false },
    { name: "intro", label: "Intro", widget: "text", required: false },
  ],
};

/** Render one field, recording every value it hands back. */
async function render(
  descriptor: FieldDescriptor,
  value: unknown,
  readOnly = false,
): Promise<unknown[]> {
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <Field
        descriptor={descriptor}
        value={value}
        readOnly={readOnly}
        onChange={(next) => {
          changes.push(next);
        }}
      />,
    ),
  );
  return changes;
}

async function type(control: Element | null, text: string): Promise<void> {
  if (
    !(control instanceof HTMLInputElement) &&
    !(control instanceof HTMLTextAreaElement)
  )
    throw new Error("Not a text control");
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(control),
      "value",
    )?.set;
    setter?.call(control, text);
    control.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(button: Element | null | undefined): Promise<void> {
  if (!button) throw new Error("No button");
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function buttonNamed(name: string): Element | undefined {
  return [...document.querySelectorAll("button")].find(
    (button) =>
      button.getAttribute("aria-label") === name ||
      button.textContent.trim() === name,
  );
}

test("a group's fields are edited in place, each change handing back the whole group", async () => {
  const changes = await render(thanks, {
    title: "Thank you",
    showResults: true,
  });
  const title = document.querySelector<HTMLInputElement>(
    '[aria-label="Thanks"] input[type="text"]',
  );
  expect(title?.value).toBe("Thank you");
  await type(title, "Your brand");
  expect(changes.at(-1)).toEqual({ title: "Your brand", showResults: true });
});

test("clearing the last value of an optional group removes the group", async () => {
  const changes = await render(
    { ...thanks, fields: (thanks.fields ?? []).slice(0, 1) },
    { title: "Thank you" },
  );
  await type(document.querySelector('[aria-label="Thanks"] input'), "");
  expect(changes.at(-1)).toBe("");
});

test("an absent optional group asks for nothing, so the entry saves without it", async () => {
  // A form's report: absent unless written, its instructions needed once it is.
  const report: FieldDescriptor = {
    name: "report",
    label: "Report",
    widget: "object",
    required: false,
    fields: [{ name: "instructions", label: "Instructions", widget: "text" }],
  };
  await render(report, undefined);
  const instructions = (): HTMLTextAreaElement | null =>
    document.querySelector<HTMLTextAreaElement>(
      '[aria-label="Report"] textarea',
    );
  expect(instructions()?.required).toBe(false);
  expect(document.body.textContent).not.toContain("required");
  await render(report, { instructions: "Warm." });
  expect(instructions()?.required).toBe(true);
});

test("an optional group given only empty values asks for nothing, as an absent one", async () => {
  // A section's link that defaults to an empty label and address: no link.
  const action: FieldDescriptor = {
    name: "action",
    label: "Action",
    widget: "object",
    required: false,
    fields: [
      { name: "label", label: "Label", widget: "string" },
      { name: "href", label: "Href", widget: "string" },
    ],
  };
  const changes = await render(action, { label: "", href: "" });
  const inputs = (): HTMLInputElement[] => [
    ...document.querySelectorAll<HTMLInputElement>(
      '[aria-label="Action"] input',
    ),
  ];
  expect(inputs().map((input) => input.required)).toEqual([false, false]);
  await type(inputs()[0] ?? null, "Mail us");
  expect(changes.at(-1)).toEqual({ label: "Mail us", href: "" });
  const given = await render(action, { label: "Mail us", href: "" });
  expect(inputs().map((input) => input.required)).toEqual([true, true]);
  await type(inputs()[0] ?? null, "");
  expect(given.at(-1)).toBe("");
});

test("a list of groups adds, edits, moves and removes its items", async () => {
  let value: unknown = [{ title: "Identity" }, { title: "Audience" }];
  const changes = await render(steps, value);
  expect(document.body.textContent).toContain("Identity");
  expect(document.body.textContent).toContain("Audience");
  // Items start closed: an item opens from its title before its fields show.
  expect(
    document.querySelector('[aria-label="Steps"] input[type="text"]'),
  ).toBeNull();

  await click(buttonNamed("Add a step"));
  expect(changes.at(-1)).toEqual([
    { title: "Identity" },
    { title: "Audience" },
    {},
  ]);

  await click(buttonNamed("Move Audience up"));
  expect(changes.at(-1)).toEqual([
    { title: "Audience" },
    { title: "Identity" },
  ]);

  await click(buttonNamed("Remove Identity"));
  expect(changes.at(-1)).toEqual([{ title: "Audience" }]);

  await click(
    [...document.querySelectorAll("button[aria-expanded]")].find((button) =>
      button.textContent.includes("Identity"),
    ),
  );
  const [first] = document.querySelectorAll(
    '[aria-label="Steps"] input[type="text"]',
  );
  await type(first ?? null, "Who you are");
  value = changes.at(-1);
  expect(value).toEqual([{ title: "Who you are" }, { title: "Audience" }]);
});

test("a group, a list, or a value of unknown shape stays read-only where it must", async () => {
  await render(steps, [{ title: "Identity" }], true);
  expect(document.querySelector("input, textarea")).toBeNull();
  expect(document.body.textContent).toContain("Identity");

  await render(
    {
      name: "fields",
      label: "Fields",
      widget: "list",
      field: { name: "fields", label: "Fields", widget: "object" },
    },
    [{ kind: "choice", label: "Who are you?" }],
  );
  expect(document.querySelector("input, textarea")).toBeNull();
  expect(document.body.textContent).toContain("Who are you?");
});

test("in the full editor, a list's items open to their fields in its grid", async () => {
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <StudioSystemFields
        title="Form"
        readOnly={false}
        fields={[steps]}
        draft={{ steps: [{ title: "Identity" }] }}
        onChange={(_, value) => {
          changes.push(value);
        }}
      />,
    ),
  );
  expect(document.body.textContent).not.toContain("Read-only structured field");
  await click(
    [...document.querySelectorAll("button[aria-expanded]")].find((button) =>
      button.textContent.includes("Identity"),
    ),
  );
  const title = document.querySelector<HTMLInputElement>(
    '[aria-label="Steps"] [data-studio-system-grid] input[type="text"]',
  );
  expect(title?.value).toBe("Identity");
  await type(title, "Who you are");
  expect(changes.at(-1)).toEqual([{ title: "Who you are" }]);
  await click(buttonNamed("Add a step"));
  expect(changes.at(-1)).toEqual([{ title: "Identity" }, {}]);
});

test("an item titled by a paragraph shows one short line of it", async () => {
  await render(steps, [
    {
      intro:
        "Your brand personality analysis is almost ready! Leave your email and we will send you the full analysis.\nSecond line.",
    },
  ]);
  const toggle = document.querySelector("button[aria-expanded]");
  expect(toggle?.textContent).toContain(
    "Your brand personality analysis is almost ready! Leave your email and w…",
  );
  expect(toggle?.textContent).not.toContain("Second line");
});

const question: FieldDescriptor = {
  name: "question",
  label: "Question",
  widget: "variant",
  discriminator: "kind",
  variants: [
    {
      value: "text",
      label: "Text",
      fields: [
        { name: "id", label: "ID", widget: "string" },
        { name: "label", label: "Label", widget: "string" },
      ],
    },
    {
      value: "choice",
      label: "Choice",
      fields: [
        { name: "id", label: "ID", widget: "string" },
        { name: "label", label: "Label", widget: "string" },
        {
          name: "options",
          label: "Options",
          widget: "list",
          fields: [
            { name: "value", label: "Value", widget: "string" },
            { name: "label", label: "Label", widget: "string" },
          ],
        },
      ],
    },
  ],
};

async function choose(select: Element | null, value: string): Promise<void> {
  if (!(select instanceof HTMLSelectElement)) throw new Error("Not a select");
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

test("a value of several kinds shows its kind, then that kind's fields", async () => {
  const changes = await render(question, {
    kind: "text",
    id: "name",
    label: "Your name",
  });
  const kind = document.querySelector<HTMLSelectElement>(
    '[aria-label="Question"] select',
  );
  expect(kind?.value).toBe("text");
  expect(document.body.textContent).not.toContain("Options");
  const [, label] = document.querySelectorAll<HTMLInputElement>(
    '[aria-label="Question"] input[type="text"]',
  );
  expect(label?.value).toBe("Your name");
  await type(label ?? null, "Your full name");
  expect(changes.at(-1)).toEqual({
    kind: "text",
    id: "name",
    label: "Your full name",
  });
});

test("changing the kind keeps the fields the new kind shares, and drops the rest", async () => {
  const changes = await render(question, {
    kind: "choice",
    id: "q1",
    label: "Who are you?",
    options: [{ value: "a", label: "Seeking" }],
  });
  expect(document.body.textContent).toContain("Options");
  await choose(
    document.querySelector('[aria-label="Question"] select'),
    "text",
  );
  expect(changes.at(-1)).toEqual({
    kind: "text",
    id: "q1",
    label: "Who are you?",
  });
});

test("a list of items of several kinds adds an item of the first kind", async () => {
  const changes = await render(
    {
      name: "fields",
      label: "Fields",
      widget: "list",
      field: { ...question, name: "fields", label: "Fields" },
    },
    [{ kind: "choice", id: "q1", label: "Who are you?", options: [] }],
  );
  expect(document.body.textContent).toContain("Who are you?");
  await click(buttonNamed("Add a field"));
  expect(changes.at(-1)).toEqual([
    { kind: "choice", id: "q1", label: "Who are you?", options: [] },
    { kind: "text" },
  ]);
});

test("in the full editor, a question opens to its kind and that kind's fields", async () => {
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <StudioSystemFields
        title="Form"
        readOnly={false}
        fields={[
          {
            name: "fields",
            label: "Fields",
            widget: "list",
            field: { ...question, name: "fields", label: "Fields" },
          },
        ]}
        draft={{ fields: [{ kind: "text", id: "name", label: "Your name" }] }}
        onChange={(_, value) => {
          changes.push(value);
        }}
      />,
    ),
  );
  await click(
    [...document.querySelectorAll("button[aria-expanded]")].find((button) =>
      button.textContent.includes("Your name"),
    ),
  );
  const kind = document.querySelector<HTMLSelectElement>(
    '[aria-label="Fields"] select',
  );
  expect(kind?.value).toBe("text");
  await choose(kind, "choice");
  expect(changes.at(-1)).toEqual([
    { kind: "choice", id: "name", label: "Your name" },
  ]);
});

const optionLabels: FieldDescriptor = {
  name: "options",
  label: "Options",
  widget: "map",
  required: false,
  field: { name: "value", label: "Value", widget: "string" },
};

const translations: FieldDescriptor = {
  name: "translations",
  label: "Translations",
  widget: "map",
  required: false,
  field: {
    name: "value",
    label: "Value",
    widget: "object",
    fields: [
      { name: "title", label: "Title", widget: "string", required: false },
      {
        name: "fields",
        label: "Fields",
        widget: "map",
        required: false,
        field: {
          name: "value",
          label: "Value",
          widget: "object",
          fields: [
            {
              name: "label",
              label: "Label",
              widget: "string",
              required: false,
            },
          ],
        },
      },
    ],
  },
};

function toggleNamed(text: string): Element | undefined {
  return [...document.querySelectorAll("button[aria-expanded]")].find(
    (button) => button.textContent.includes(text),
  );
}

test("a map of text shows each key with its value on its row, edited in place", async () => {
  const changes = await render(optionLabels, { a: "探索", b: "玩耍" });
  // Nothing to open: a plain value is on its key's row.
  expect(document.querySelector("button[aria-expanded]")).toBeNull();
  const input = document.querySelector<HTMLInputElement>(
    '[aria-label="Options"] section input[type="text"]',
  );
  expect(input?.value).toBe("探索");
  await type(input, "好奇");
  expect(changes.at(-1)).toEqual({ a: "好奇", b: "玩耍" });
  await click(buttonNamed("Remove b"));
  expect(changes.at(-1)).toEqual({ a: "探索" });
});

test("a key added to a map holds no value until one is given", async () => {
  const changes = await render(optionLabels, { a: "探索" });
  const key = document.querySelector<HTMLInputElement>(
    '[aria-label="Options"] input[data-studio-map-key]',
  );
  await type(key, "c");
  await click(buttonNamed("Add key"));
  expect(changes).toEqual([]);
  const input = [
    ...document.querySelectorAll<HTMLInputElement>(
      '[aria-label="Options"] section input[type="text"]',
    ),
  ].at(-1);
  await type(input ?? null, "關懷");
  expect(changes.at(-1)).toEqual({ a: "探索", c: "關懷" });
});

test("a map of groups opens each key to its group, maps inside it too", async () => {
  const changes = await render(translations, {
    "zh-TW": { title: "品牌測驗", fields: { q1: { label: "你是誰？" } } },
  });
  await click(toggleNamed("zh-TW"));
  const title = document.querySelector<HTMLInputElement>(
    '[aria-label="Translations"] [aria-label="Title"] input',
  );
  expect(title?.value).toBe("品牌測驗");
  await click(toggleNamed("q1"));
  const label = document.querySelector<HTMLInputElement>(
    '[aria-label="Fields"] [aria-label="Label"] input',
  );
  await type(label, "你的品牌是誰？");
  expect(changes.at(-1)).toEqual({
    "zh-TW": { title: "品牌測驗", fields: { q1: { label: "你的品牌是誰？" } } },
  });
});

test("a map with a fixed set of keys shows every key, set or not", async () => {
  await render({ ...optionLabels, keys: ["seeking", "play"] }, { play: "Joy" });
  expect(
    document.querySelector(
      '[aria-label="Options"] section[aria-label="seeking"]',
    ),
  ).not.toBeNull();
  expect(
    document.querySelector<HTMLInputElement>(
      '[aria-label="Options"] section[aria-label="play"] input',
    )?.value,
  ).toBe("Joy");
  expect(
    document.querySelector('[aria-label="Options"] input[data-studio-map-key]'),
  ).toBeNull();
});

const distances: FieldDescriptor = {
  name: "distances",
  label: "Distances",
  widget: "grid",
  required: false,
  field: { name: "value", label: "Value", widget: "number" },
};

const fit: FieldDescriptor = {
  name: "fit",
  label: "Fit",
  widget: "grid",
  rows: ["seeking", "play"],
  columns: ["seeking", "play"],
  field: {
    name: "value",
    label: "Value",
    widget: "object",
    fields: [
      {
        name: "fit",
        label: "Fit",
        widget: "select",
        required: false,
        options: ["strong", "weak"],
      },
      { name: "line", label: "Line", widget: "string", required: false },
    ],
  },
};

function cell(name: string): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(
    `table input[aria-label="${name}"]`,
  );
}

function headers(scope: "col" | "row"): string[] {
  return [...document.querySelectorAll(`table th[scope="${scope}"]`)].map(
    (header) =>
      header.querySelector("[data-studio-grid-key]")?.textContent ?? "",
  );
}

test("a map of maps is a table: a row for each outer key, a column for each inner key", async () => {
  const changes = await render(distances, {
    amsterdam: { utrecht: 40, berlin: 650 },
    utrecht: { berlin: 610 },
  });
  expect(headers("col")).toEqual(["utrecht", "berlin"]);
  expect(headers("row")).toEqual(["amsterdam", "utrecht"]);
  expect(cell("amsterdam, berlin")?.value).toBe("650");
  expect(cell("utrecht, utrecht")?.value).toBe("");

  await type(cell("amsterdam, berlin"), "660");
  expect(changes.at(-1)).toEqual({
    amsterdam: { utrecht: 40, berlin: 660 },
    utrecht: { berlin: 610 },
  });
  await type(cell("utrecht, utrecht"), "0");
  expect(changes.at(-1)).toEqual({
    amsterdam: { utrecht: 40, berlin: 650 },
    utrecht: { berlin: 610, utrecht: 0 },
  });
});

test("an emptied cell removes its key, and an emptied row removes the row", async () => {
  const changes = await render(distances, {
    amsterdam: { utrecht: 40, berlin: 650 },
    utrecht: { berlin: 610 },
  });
  await type(cell("amsterdam, utrecht"), "");
  expect(changes.at(-1)).toEqual({
    amsterdam: { berlin: 650 },
    utrecht: { berlin: 610 },
  });
  await type(cell("utrecht, berlin"), "");
  expect(changes.at(-1)).toEqual({
    amsterdam: { utrecht: 40, berlin: 650 },
  });
});

test("rows and columns are added by name, hold nothing until a cell is filled, and are removed whole", async () => {
  const changes = await render(distances, {
    amsterdam: { utrecht: 40, berlin: 650 },
    utrecht: { berlin: 610 },
  });
  await type(
    document.querySelector('input[aria-label="New row in distances"]'),
    "paris",
  );
  await click(buttonNamed("Add row"));
  await type(
    document.querySelector('input[aria-label="New column in distances"]'),
    "rome",
  );
  await click(buttonNamed("Add column"));
  expect(changes).toEqual([]);
  expect(headers("row")).toEqual(["amsterdam", "utrecht", "paris"]);
  expect(headers("col")).toEqual(["utrecht", "berlin", "rome"]);

  await type(cell("paris, rome"), "1100");
  expect(changes.at(-1)).toEqual({
    amsterdam: { utrecht: 40, berlin: 650 },
    utrecht: { berlin: 610 },
    paris: { rome: 1100 },
  });

  await click(buttonNamed("Remove column berlin"));
  expect(changes.at(-1)).toEqual({ amsterdam: { utrecht: 40 } });
  await click(buttonNamed("Remove row amsterdam"));
  expect(changes.at(-1)).toEqual({ utrecht: { berlin: 610 } });
});

test("a cell with fields shows a short summary and opens its fields under the table", async () => {
  const changes = await render(fit, {
    seeking: {
      play: {
        fit: "strong",
        line: "Both love finding out what is around the next corner.",
      },
    },
  });
  // Fixed rows and columns: every pair shows, none is added or removed.
  expect(headers("row")).toEqual(["seeking", "play"]);
  expect(headers("col")).toEqual(["seeking", "play"]);
  expect(document.querySelector('input[aria-label^="New row"]')).toBeNull();
  expect(buttonNamed("Remove row seeking")).toBeUndefined();

  const filled = buttonNamed("Edit seeking, play");
  expect(filled?.textContent).toContain("strong");
  expect(buttonNamed("Edit play, seeking")?.textContent).toContain("—");
  // Nothing is open until a cell is chosen.
  expect(document.querySelector('[aria-label="Fit"] input')).toBeNull();

  await click(filled);
  expect(filled?.getAttribute("aria-expanded")).toBe("true");
  const editor = document.querySelector('[aria-label="seeking, play"]');
  const line = editor?.querySelector<HTMLInputElement>('input[type="text"]');
  expect(line?.value).toBe(
    "Both love finding out what is around the next corner.",
  );
  await type(line ?? null, "Curious together.");
  expect(changes.at(-1)).toEqual({
    seeking: { play: { fit: "strong", line: "Curious together." } },
  });

  await click(buttonNamed("Edit play, seeking"));
  await type(
    document.querySelector('[aria-label="play, seeking"] input[type="text"]'),
    "Opposites",
  );
  expect(changes.at(-1)).toEqual({
    seeking: {
      play: {
        fit: "strong",
        line: "Both love finding out what is around the next corner.",
      },
    },
    play: { seeking: { line: "Opposites" } },
  });
});

test("a cell whose fields are all cleared is removed", async () => {
  const changes = await render(fit, {
    seeking: { play: { line: "Curious together." } },
    play: { play: { fit: "weak" } },
  });
  await click(buttonNamed("Edit seeking, play"));
  await type(
    document.querySelector('[aria-label="seeking, play"] input[type="text"]'),
    "",
  );
  expect(changes.at(-1)).toEqual({ play: { play: { fit: "weak" } } });
});

test("in the full editor, a map of maps is a table whose cells are edited in place", async () => {
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <StudioSystemFields
        title="Form"
        readOnly={false}
        fields={[distances]}
        draft={{ distances: { amsterdam: { utrecht: 40 } } }}
        onChange={(_, value) => {
          changes.push(value);
        }}
      />,
    ),
  );
  expect(
    document.querySelector('[role="group"][aria-label="Distances"] table'),
  ).not.toBeNull();
  await type(cell("amsterdam, utrecht"), "42");
  expect(changes.at(-1)).toEqual({ amsterdam: { utrecht: 42 } });
});

test("a map of maps that may not be edited reads as content", async () => {
  await render(distances, { amsterdam: { utrecht: 40 } }, true);
  expect(document.querySelector("input, textarea, table")).toBeNull();
  expect(document.body.textContent).toContain("amsterdam");
  expect(document.body.textContent).toContain("40");
});

test("a key added to a map closes and opens like any other", async () => {
  await render(translations, {});
  await type(
    document.querySelector(
      '[aria-label="Translations"] input[data-studio-map-key]',
    ) ?? document.querySelector("input[data-studio-map-key]"),
    "zh-TW",
  );
  await click(buttonNamed("Add key"));
  expect(toggleNamed("zh-TW")?.getAttribute("aria-expanded")).toBe("true");
  await click(toggleNamed("zh-TW"));
  expect(toggleNamed("zh-TW")?.getAttribute("aria-expanded")).toBe("false");
  await click(toggleNamed("zh-TW"));
  expect(toggleNamed("zh-TW")?.getAttribute("aria-expanded")).toBe("true");
});
