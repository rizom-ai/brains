/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor } from "./api";
import { Field } from "./entity-fields";
import { StudioSystemFields } from "./studio-system-fields";
import { AtPath, TranslatableFields } from "./translation-mode";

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

const question: FieldDescriptor = {
  name: "fields",
  label: "Fields",
  widget: "variant",
  discriminator: "kind",
  variants: [
    {
      value: "text",
      label: "Text",
      fields: [
        { name: "id", label: "ID", widget: "string" },
        { name: "label", label: "Label", widget: "string", translatable: true },
      ],
    },
    {
      value: "choice",
      label: "Choice",
      fields: [
        { name: "id", label: "ID", widget: "string" },
        { name: "label", label: "Label", widget: "string", translatable: true },
        {
          name: "options",
          label: "Options",
          widget: "list",
          translationKey: "value",
          fields: [
            { name: "value", label: "Value", widget: "string" },
            {
              name: "label",
              label: "Label",
              widget: "string",
              translatable: true,
            },
            { name: "weight", label: "Weight", widget: "number" },
          ],
        },
      ],
    },
  ],
};

const fields: FieldDescriptor[] = [
  { name: "title", label: "Title", widget: "string", translatable: true },
  {
    name: "steps",
    label: "Steps",
    widget: "list",
    translationKey: "id",
    fields: [
      { name: "id", label: "ID", widget: "string" },
      {
        name: "title",
        label: "Title",
        widget: "string",
        required: false,
        translatable: true,
      },
      {
        name: "intro",
        label: "Intro",
        widget: "text",
        required: false,
        translatable: true,
      },
      {
        name: "fields",
        label: "Fields",
        widget: "list",
        translationKey: "id",
        field: question,
      },
    ],
  },
  {
    name: "notify",
    label: "Notify",
    widget: "object",
    required: false,
    fields: [
      {
        name: "enabled",
        label: "Enabled",
        widget: "boolean",
        required: false,
      },
    ],
  },
  {
    name: "lines",
    label: "Lines",
    widget: "grid",
    required: false,
    field: {
      name: "value",
      label: "Value",
      widget: "text",
      translatable: true,
    },
  },
];

const steps = [
  {
    id: "one",
    title: "Who you are",
    fields: [
      {
        kind: "choice",
        id: "q1",
        label: "Pick one",
        options: [
          { value: "a", label: "Curiosity", weight: 2 },
          { value: "b", label: "Joy", weight: 2 },
        ],
      },
    ],
  },
];

const draft: Record<string, unknown> = {
  title: "Brand test",
  notify: { enabled: true },
  steps,
  lines: { care: { play: "Rest first." } },
};

const versions: Record<string, Record<string, unknown>> = {
  "zh-TW": {
    title: "品牌測驗",
    steps: [{ id: "one", fields: [{ id: "q1", label: "選一個" }] }],
  },
};

type Host = "full" | "panel";
type Change = [string, unknown];

/** Render a type's fields as an editor host does, recording each change to
 * the entry and to its versions. */
async function render(
  host: Host,
  value: Record<string, unknown> = draft,
  options: {
    versions?: Record<string, Record<string, unknown>>;
    errors?: Array<{ language: string; message: string }>;
  } = {},
): Promise<Change[]> {
  const changes: Change[] = [];
  const onChange = (descriptor: FieldDescriptor, raw: unknown): void => {
    changes.push([descriptor.name, raw]);
  };
  await act(async () =>
    root.render(
      <TranslatableFields
        fields={fields}
        draft={value}
        versions={options.versions ?? versions}
        errors={options.errors}
        onVersionChange={(language, texts) =>
          changes.push([`version:${language}`, texts])
        }
      >
        {() =>
          host === "full" ? (
            <StudioSystemFields
              title="Form"
              readOnly={false}
              fields={fields}
              draft={value}
              onChange={onChange}
            />
          ) : (
            <div>
              {fields.map((descriptor) => (
                <AtPath key={descriptor.name} segment={descriptor.name}>
                  <Field
                    descriptor={descriptor}
                    value={value[descriptor.name]}
                    onChange={(raw) => onChange(descriptor, raw)}
                  />
                </AtPath>
              ))}
            </div>
          )
        }
      </TranslatableFields>,
    ),
  );
  return changes;
}

async function click(button: Element | null | undefined): Promise<void> {
  if (!button) throw new Error("No button");
  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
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

function buttonNamed(name: string): Element | undefined {
  return [...document.querySelectorAll("button")].find(
    (button) =>
      button.getAttribute("aria-label") === name ||
      button.textContent.trim() === name,
  );
}

function toggleNamed(text: string): Element | undefined {
  return [...document.querySelectorAll("button[aria-expanded]")].find(
    (button) => button.textContent.includes(text),
  );
}

/** The translation of a text, found by the original shown above it. */
function translationOf(
  original: string,
): HTMLInputElement | HTMLTextAreaElement | null {
  const shown = [...document.querySelectorAll("[data-studio-original]")].find(
    (node) => node.textContent === original,
  );
  const control = shown?.id
    ? document.querySelector(`[aria-describedby~="${shown.id}"]`)
    : null;
  return control instanceof HTMLInputElement ||
    control instanceof HTMLTextAreaElement
    ? control
    : null;
}

for (const host of ["full", "panel"] as const) {
  test(`${host}: an entry with texts to translate has a switch over its versions`, async () => {
    await render(host);
    const original = buttonNamed("Original");
    expect(original?.getAttribute("aria-pressed")).toBe("true");
    expect(
      document
        .querySelector('button[lang="zh-TW"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("false");
    // In the original language, the fields are edited as ever.
    expect(document.body.textContent).toContain("Notify");
  });

  test(`${host}: in a language, each text shows its original over its translation, and nothing else shows`, async () => {
    await render(host);
    await click(document.querySelector('button[lang="zh-TW"]'));
    expect(translationOf("Brand test")?.value).toBe("品牌測驗");
    expect(document.body.textContent).toContain(
      "4 of 6 texts not yet translated",
    );
    // Switches, ids, numbers and kinds are not translated.
    expect(document.body.textContent).not.toContain("Notify");
    expect(document.querySelector('[role="switch"], select')).toBeNull();
    // Nor is the structure changed: no adding, moving or removing.
    expect(buttonNamed("Add a step")).toBeUndefined();

    await click(toggleNamed("Who you are"));
    expect(translationOf("Who you are")?.value).toBe("");
    await click(toggleNamed("Pick one"));
    expect(translationOf("Pick one")?.value).toBe("選一個");
    expect(document.body.textContent).not.toContain("Weight");
    await click(toggleNamed("Curiosity"));
    expect(translationOf("Curiosity")?.value).toBe("");
    // A table's texts are translated cell by cell.
    expect(translationOf("Rest first.")?.value).toBe("");
  });

  test(`${host}: a translation typed is written into its language's version, by key`, async () => {
    const changes = await render(host);
    await click(document.querySelector('button[lang="zh-TW"]'));
    await click(toggleNamed("Who you are"));
    await type(translationOf("Who you are"), "你是誰");
    expect(changes.at(-1)).toEqual([
      "version:zh-TW",
      {
        title: "品牌測驗",
        steps: [
          {
            id: "one",
            fields: [{ id: "q1", label: "選一個" }],
            title: "你是誰",
          },
        ],
      },
    ]);
    await click(toggleNamed("Pick one"));
    await click(toggleNamed("Joy"));
    await type(translationOf("Joy"), "玩耍");
    expect(changes.at(-1)).toEqual([
      "version:zh-TW",
      {
        title: "品牌測驗",
        steps: [
          {
            id: "one",
            fields: [
              {
                id: "q1",
                label: "選一個",
                options: [{ value: "b", label: "玩耍" }],
              },
            ],
          },
        ],
      },
    ]);
    await type(translationOf("Rest first."), "先休息。");
    expect(changes.at(-1)?.[1]).toMatchObject({
      lines: { care: { play: "先休息。" } },
    });
  });
}

test("clearing a language's last text leaves its version empty, and the language chosen", async () => {
  const changes = await render("full", draft, {
    versions: { "zh-TW": { title: "品牌測驗" } },
  });
  await click(document.querySelector('button[lang="zh-TW"]'));
  await type(translationOf("Brand test"), "");
  expect(changes.at(-1)).toEqual(["version:zh-TW", {}]);
  expect(
    document
      .querySelector('button[lang="zh-TW"]')
      ?.getAttribute("aria-pressed"),
  ).toBe("true");
});

test("a language added starts with nothing translated, and holds nothing until a text is", async () => {
  const changes = await render("full");
  await click(buttonNamed("Add language"));
  await type(document.querySelector('input[aria-label="Language tag"]'), "fr");
  await click(buttonNamed("Add"));
  expect(changes).toEqual([]);
  expect(
    document.querySelector('button[lang="fr"]')?.getAttribute("aria-pressed"),
  ).toBe("true");
  expect(document.body.textContent).toContain(
    "6 of 6 texts not yet translated",
  );
  await type(translationOf("Brand test"), "Test de marque");
  expect(changes.at(-1)).toEqual(["version:fr", { title: "Test de marque" }]);
});

test("a tag that names no language is refused", async () => {
  await render("full");
  await click(buttonNamed("Add language"));
  await type(
    document.querySelector('input[aria-label="Language tag"]'),
    "not a language",
  );
  await click(buttonNamed("Add"));
  expect(document.body.textContent).toContain("not a language tag");
});

test("a version a save refused is named under the switch, with why", async () => {
  await render("full", draft, {
    errors: [{ language: "zh-TW", message: "steps.one.title: Too long" }],
  });
  const status = document.querySelector(
    '[data-studio-language-switch] [role="alert"]',
  );
  expect(status?.textContent).toContain("中文");
  expect(status?.textContent).toContain("steps.one.title: Too long");
});

test("an entry that cannot have versions yet has no switch", async () => {
  await act(async () =>
    root.render(
      <TranslatableFields
        fields={fields}
        draft={draft}
        versions={undefined}
        onVersionChange={() => undefined}
      >
        {() => null}
      </TranslatableFields>,
    ),
  );
  expect(document.querySelector("[data-studio-language-switch]")).toBeNull();
});

test("a text with nothing written in its own language leaves no empty place in the full editor", async () => {
  await render("full", { ...draft, title: undefined });
  await click(document.querySelector('button[lang="zh-TW"]'));
  expect(
    document.querySelectorAll("[data-studio-system-grid] > :empty").length,
  ).toBe(0);
});

test("a step added in the original gets a key a version can match", async () => {
  const changes = await render("panel");
  await click(buttonNamed("Add a step"));
  expect(changes.at(-1)).toEqual(["steps", [...steps, { id: "step-2" }]]);
});

test("a text the entry leaves empty shows while its version translates it, to edit or clear", async () => {
  const changes = await render("panel", { ...draft, title: undefined });
  await click(document.querySelector('button[lang="zh-TW"]'));
  const control = translationOf("(none)");
  expect(control?.value).toBe("品牌測驗");
  // It is not one the entry has to translate.
  expect(document.body.textContent).toContain("5 texts not yet translated");
  await type(control, "");
  expect(changes.at(-1)).toEqual([
    "version:zh-TW",
    { steps: [{ id: "one", fields: [{ id: "q1", label: "選一個" }] }] },
  ]);
});

test("Escape takes back the language that was typed, and what was said of it", async () => {
  await render("panel");
  await click(buttonNamed("Add language"));
  const tag = (): HTMLInputElement | null =>
    document.querySelector('input[aria-label="Language tag"]');
  await type(tag(), "not a language");
  await click(buttonNamed("Add"));
  expect(document.body.textContent).toContain("not a language tag");
  await act(async () =>
    tag()?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  expect(tag()).toBeNull();
  expect(document.body.textContent).not.toContain("not a language tag");
  await click(buttonNamed("Add language"));
  expect(tag()?.value).toBe("");
});
