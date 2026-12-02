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
import type { TranslationDeclaration } from "./translation-paths";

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
            { name: "weight", label: "Weight", widget: "number" },
          ],
        },
      ],
    },
  ],
};

const fields: FieldDescriptor[] = [
  { name: "title", label: "Title", widget: "string" },
  {
    name: "steps",
    label: "Steps",
    widget: "list",
    fields: [
      { name: "title", label: "Title", widget: "string", required: false },
      { name: "intro", label: "Intro", widget: "text", required: false },
      { name: "fields", label: "Fields", widget: "list", field: question },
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
    name: "translations",
    label: "Translations",
    widget: "map",
    required: false,
    field: { name: "value", label: "Value", widget: "object", fields: [] },
  },
];

const declaration: TranslationDeclaration = {
  field: "translations",
  paths: {
    title: "title",
    "steps[].title": "steps.$1.title",
    "steps[].intro": "steps.$1.intro",
    "steps[*].fields[id].label": "fields.$1.label",
    "steps[*].fields[id].options[value].label": "fields.$1.options.$2",
  },
};

const draft = {
  title: "Brand test",
  notify: { enabled: true },
  steps: [
    {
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
  ],
  translations: {
    "zh-TW": { title: "品牌測驗", fields: { q1: { label: "選一個" } } },
  },
};

type Host = "full" | "panel";

/** Render a type's fields as an editor host does, recording each change. */
async function render(
  host: Host,
  value: Record<string, unknown> = draft,
): Promise<Array<[string, unknown]>> {
  const changes: Array<[string, unknown]> = [];
  const onChange = (descriptor: FieldDescriptor, raw: unknown): void => {
    changes.push([descriptor.name, raw]);
  };
  await act(async () =>
    root.render(
      <TranslatableFields
        declaration={declaration}
        fields={fields}
        draft={value}
        onChange={onChange}
      >
        {(shown) =>
          host === "full" ? (
            <StudioSystemFields
              title="Form"
              readOnly={false}
              fields={shown}
              draft={value}
              onChange={onChange}
            />
          ) : (
            <div>
              {shown.map((descriptor) => (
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
  test(`${host}: a type with translations has a language switch instead of a Translations section`, async () => {
    await render(host);
    const original = buttonNamed("Original");
    expect(original?.getAttribute("aria-pressed")).toBe("true");
    expect(
      document
        .querySelector('button[lang="zh-TW"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("false");
    expect(document.querySelector('[aria-label="Translations"]')).toBeNull();
    // In the original language, the fields are edited as ever.
    expect(document.body.textContent).toContain("Notify");
  });

  test(`${host}: in a language, each text shows its original over its translation, and nothing else shows`, async () => {
    await render(host);
    await click(document.querySelector('button[lang="zh-TW"]'));
    expect(translationOf("Brand test")?.value).toBe("品牌測驗");
    expect(document.body.textContent).toContain(
      "3 of 5 texts not yet translated",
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
  });

  test(`${host}: a translation typed is kept in the translations block, in its shape`, async () => {
    const changes = await render(host);
    await click(document.querySelector('button[lang="zh-TW"]'));
    await click(toggleNamed("Who you are"));
    await type(translationOf("Who you are"), "你是誰");
    expect(changes.at(-1)).toEqual([
      "translations",
      {
        "zh-TW": {
          title: "品牌測驗",
          fields: { q1: { label: "選一個" } },
          steps: [{ title: "你是誰" }],
        },
      },
    ]);
    await click(toggleNamed("Pick one"));
    await click(toggleNamed("Joy"));
    await type(translationOf("Joy"), "玩耍");
    expect(changes.at(-1)).toEqual([
      "translations",
      {
        "zh-TW": {
          title: "品牌測驗",
          fields: { q1: { label: "選一個", options: { b: "玩耍" } } },
        },
      },
    ]);
  });
}

test("clearing a language's last text removes the language", async () => {
  const changes = await render("full", {
    ...draft,
    translations: { "zh-TW": { title: "品牌測驗" } },
  });
  await click(document.querySelector('button[lang="zh-TW"]'));
  await type(translationOf("Brand test"), "");
  expect(changes.at(-1)).toEqual(["translations", ""]);
  // The language stays chosen while its texts are written again.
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
    "5 of 5 texts not yet translated",
  );
  await type(translationOf("Brand test"), "Test de marque");
  expect(changes.at(-1)).toEqual([
    "translations",
    { ...draft.translations, fr: { title: "Test de marque" } },
  ]);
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

test("a save refused for a translation says which language and text, above the fields", async () => {
  await act(async () =>
    root.render(
      <TranslatableFields
        declaration={declaration}
        fields={fields}
        draft={draft}
        issues={[
          {
            path: ["translations", "zh-TW", "fields", "q1", "label"],
            message: "Too long",
          },
          { path: ["title"], message: "Required" },
        ]}
        onChange={() => undefined}
      >
        {() => null}
      </TranslatableFields>,
    ),
  );
  const status = document.querySelector(
    '[data-studio-language-switch] [role="alert"]',
  );
  expect(status?.textContent).toContain("中文");
  expect(status?.textContent).toContain("fields.q1.label: Too long");
  expect(status?.textContent).not.toContain("Required");
});

test("a text with nothing written in its own language leaves no empty place in the full editor", async () => {
  await render("full", { ...draft, title: undefined });
  await click(document.querySelector('button[lang="zh-TW"]'));
  expect(
    document.querySelectorAll("[data-studio-system-grid] > :empty").length,
  ).toBe(0);
});
