/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { z } from "@brains/utils/zod";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { StudioApi } from "./api";
import { FormEditor } from "./form-editor";
import { StudioApiProvider } from "./studio-api-context";
import { TranslatableFields } from "./translation-mode";
import { untilShown } from "../../test/fixtures/settled";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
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

/** The form's fields as Studio describes them: its texts marked to
 * translate, its lists keyed as language versions match their items. */
const fields: FieldDescriptor[] = [
  { name: "title", label: "Title", widget: "string", translatable: true },
  {
    name: "steps",
    label: "Steps",
    widget: "list",
    translationKey: "id",
    fields: [
      { name: "id", label: "ID", widget: "string" },
      { name: "title", label: "Title", widget: "string", translatable: true },
      {
        name: "fields",
        label: "Fields",
        widget: "list",
        translationKey: "id",
        field: {
          name: "fields",
          label: "Fields",
          widget: "variant",
          discriminator: "kind",
          variants: [
            {
              value: "choice",
              label: "Choice",
              fields: [
                { name: "id", label: "ID", widget: "string" },
                {
                  name: "label",
                  label: "Label",
                  widget: "string",
                  translatable: true,
                },
                { name: "required", label: "Required", widget: "boolean" },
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
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  },
  {
    name: "scoring",
    label: "Scoring",
    widget: "object",
    fields: [
      {
        name: "dimensions",
        label: "Dimensions",
        widget: "list",
        translationKey: "id",
        fields: [
          { name: "id", label: "ID", widget: "string" },
          {
            name: "title",
            label: "Title",
            widget: "string",
            translatable: true,
          },
          { name: "tieBreaker", label: "Tie Breaker", widget: "string" },
          {
            name: "outcomes",
            label: "Outcomes",
            widget: "list",
            translationKey: "id",
            fields: [
              { name: "id", label: "ID", widget: "string" },
              {
                name: "title",
                label: "Title",
                widget: "string",
                translatable: true,
              },
              {
                name: "body",
                label: "Body",
                widget: "text",
                translatable: true,
              },
            ],
          },
        ],
      },
      {
        name: "readings",
        label: "Readings",
        widget: "list",
        translationKey: "id",
        field: {
          name: "readings",
          label: "Readings",
          widget: "variant",
          discriminator: "kind",
          variants: [
            {
              value: "lookup",
              label: "Lookup",
              fields: [
                { name: "id", label: "ID", widget: "string" },
                {
                  name: "title",
                  label: "Title",
                  widget: "string",
                  translatable: true,
                },
                {
                  name: "bands",
                  label: "Bands",
                  widget: "list",
                  translationKey: "id",
                  fields: [
                    { name: "id", label: "ID", widget: "string" },
                    {
                      name: "title",
                      label: "Title",
                      widget: "string",
                      translatable: true,
                    },
                    { name: "min", label: "Min", widget: "number" },
                  ],
                },
                {
                  name: "lines",
                  label: "Lines",
                  widget: "grid",
                  field: {
                    name: "value",
                    label: "Value",
                    widget: "string",
                    translatable: true,
                  },
                },
              ],
            },
          ],
        },
      },
      { name: "tables", label: "Tables", widget: "list", fields: [] },
    ],
  },
  { name: "report", label: "Report", widget: "object", fields: [] },
];

const types = (prefix: string): { id: string; title: string }[] =>
  ["seeking", "care"].map((id) => ({ id, title: `${prefix} ${id}` }));

const draft = {
  title: "Brand test",
  steps: [
    {
      id: "step-1",
      title: "Who is your brand?",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Q1. One feeling",
          options: [
            {
              value: "a",
              label: "Curiosity",
              scores: [
                { dimension: "identity", outcome: "seeking", weight: 2 },
              ],
            },
          ],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      { id: "identity", title: "Brand type", outcomes: types("Brand") },
      { id: "audience", title: "Audience", outcomes: types("Guest") },
    ],
    tables: [
      {
        id: "loop",
        title: "Loop",
        cells: {
          seeking: { seeking: 0, care: 2 },
          care: { seeking: 2, care: 0 },
        },
      },
    ],
    readings: [
      {
        kind: "lookup",
        id: "fit",
        title: "Fit",
        rows: "identity",
        columns: "audience",
        table: "loop",
        bands: [
          { id: "hard", title: "Hard", min: 2 },
          { id: "best", title: "Best", min: 0 },
        ],
        lines: { seeking: { seeking: "Same map.", care: "Calm them first." } },
      },
    ],
  },
};

async function render(
  onChange: (descriptor: FieldDescriptor, value: unknown) => void = () => {},
  issues?: ValidationIssue[],
): Promise<void> {
  await act(async () =>
    root.render(
      <FormEditor
        fields={fields}
        draft={draft}
        readOnly={false}
        issues={issues}
        onChange={onChange}
      />,
    ),
  );
}

function partButton(name: string): HTMLButtonElement {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>("nav button"),
  ].find(
    (candidate) =>
      candidate.textContent
        .replace(/^\d+/, "")
        .replace(/\d+ to translate$/, "") === name,
  );
  if (!button) throw new Error(`No part ${name}`);
  return button;
}

async function open(name: string): Promise<void> {
  await act(async () => partButton(name).click());
}

function type(
  control: HTMLInputElement | HTMLTextAreaElement,
  text: string,
): void {
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(control),
    "value",
  )?.set;
  setter?.call(control, text);
  control.dispatchEvent(new Event("input", { bubbles: true }));
}

test("lays the form out in the parts of its test", async () => {
  await render();
  expect(
    [...document.querySelectorAll("nav button")].map((button) =>
      button.textContent.replace(/^\d+/, ""),
    ),
  ).toEqual([
    "Start",
    "Types",
    "Questions",
    "Results",
    "Comparisons",
    "Lines",
    "End",
    "Report",
  ]);
});

test("shows shared types side by side, each part with its own name", async () => {
  await render();
  await open("Types");
  const rows = [...document.querySelectorAll("tbody tr")].map((row) => [
    row.querySelector("th")?.textContent,
    ...[...row.querySelectorAll("input")].map((input) => input.value),
  ]);
  expect(rows).toEqual([
    ["Seeking", "Brand seeking", "Guest seeking"],
    ["Care", "Brand care", "Guest care"],
  ]);
});

test("renames a type in its part by writing the form's scoring", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Types");
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Audience: Care"]',
  );
  if (!input) throw new Error("No cell");
  await act(async () => type(input, "The Guest"));
  const last = changes.at(-1);
  expect(last?.name).toBe("scoring");
  expect(last?.value).toMatchObject({
    dimensions: [
      { outcomes: [{ title: "Brand seeking" }, { title: "Brand care" }] },
      {
        outcomes: [
          { title: "Guest seeking" },
          { id: "care", title: "The Guest" },
        ],
      },
    ],
  });
});

test("reads a row's lines in full, each with the rating its table gives", async () => {
  await render();
  await open("Lines");
  const lines = [
    ...document.querySelectorAll<HTMLTextAreaElement>(
      "[data-form-editor-part] textarea",
    ),
  ];
  expect(lines.map((line) => line.value)).toEqual([
    "Same map.",
    "Calm them first.",
  ]);
  expect(document.body.textContent).toContain("Guest careCare · 2Hard");
});

test("names where a refused save went wrong, and goes there", async () => {
  await render(undefined, [
    {
      path: ["scoring", "dimensions", 1, "outcomes", 0, "title"],
      message: "Required",
    },
  ]);
  const issue = [...document.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Required"),
  );
  expect(issue?.textContent).toBe(
    "Types › Audience › Guest seeking › title: Required",
  );
  await act(async () => issue?.click());
  expect(partButton("Types").getAttribute("aria-current")).toBe("true");
});

test("leaves what is wrong with the file name to its own box", async () => {
  await render(undefined, [
    { path: ["segment"], message: "Name the form with lowercase letters." },
  ]);
  expect(document.body.textContent).not.toContain("Name the form");
});

test("shows what each answer counts for, by name", async () => {
  await render();
  await open("Questions");
  const point = document.querySelector("[data-form-point]");
  const select = point?.querySelector("select");
  expect(select?.selectedOptions[0]?.textContent).toBe(
    "Brand type: Brand seeking",
  );
  expect(point?.textContent).toContain("+2");
});

test("changes an answer's points right on the answer", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Questions");
  const more = document.querySelector<HTMLButtonElement>(
    '[data-form-point] button[aria-label="More points"]',
  );
  await act(async () => more?.click());
  expect(changes.at(-1)).toMatchObject({
    name: "steps",
    value: [
      {
        fields: [
          {
            options: [
              {
                value: "a",
                scores: [
                  { dimension: "identity", outcome: "seeking", weight: 3 },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
});

test("adds an answer with the next free letter", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Questions");
  const add = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Add an answer",
  );
  await act(async () => add?.click());
  expect(changes.at(-1)).toMatchObject({
    value: [
      {
        fields: [
          {
            options: [{ value: "a" }, { value: "b", label: "", scores: [] }],
          },
        ],
      },
    ],
  });
});

test("writes a comparison out with the form's own parts and tables", async () => {
  await render();
  await open("Comparisons");
  const comparison = document.querySelector("[data-form-comparison='fit']");
  const chosen = [
    ...(comparison?.querySelectorAll<HTMLSelectElement>("select") ?? []),
  ].map((select) => select.selectedOptions[0]?.textContent);
  expect(chosen).toEqual(["Brand type", "Audience", "Loop"]);
});

test("edits a table of distances once per pair, both ways at once", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Comparisons");
  const table = document.querySelector("[data-form-table='loop']");
  const cells = [
    ...(table?.querySelectorAll<HTMLInputElement>("td input") ?? []),
  ];
  // Two types: one pair.
  expect(cells.map((cell) => cell.getAttribute("aria-label"))).toEqual([
    "Brand seeking to Guest care",
  ]);
  const [cell] = cells;
  if (!cell) throw new Error("No cell");
  await act(async () => type(cell, "3"));
  expect(changes.at(-1)).toMatchObject({
    name: "scoring",
    value: {
      tables: [
        {
          id: "loop",
          cells: {
            seeking: { seeking: 0, care: 3 },
            care: { seeking: 3, care: 0 },
          },
        },
      ],
    },
  });
});

test("names what removing a type takes with it, and removes it on confirmation", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Types");
  const remove = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Remove Brand seeking"]',
  );
  await act(async () => remove?.click());
  expect(document.body.textContent).toContain(
    'Remove Brand seeking from Brand type, Audience, with the points of 1 answer, its row and column in the table "loop", its lines in "Fit"?',
  );
  expect(changes).toEqual([]);
  const confirm = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Remove",
  );
  await act(async () => confirm?.click());
  expect(changes.map((change) => change.name)).toEqual(["scoring", "steps"]);
  expect(changes[0]?.value).toMatchObject({
    tables: [{ cells: { care: { care: 0 } } }],
  });
});

test("tries the test against the form as it is, and shows what a visitor gets", async () => {
  const sent: unknown[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_url, init): Promise<Response> => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          status: "scored",
          scores: [
            { dimension: "identity", outcome: "seeking", points: 2 },
            { dimension: "identity", outcome: "care", points: 0 },
          ],
          results: [
            { dimension: "identity", outcome: "seeking" },
            { dimension: "audience", outcome: "care" },
          ],
          readings: [
            {
              kind: "lookup",
              reading: "fit",
              row: "seeking",
              column: "care",
              value: 2,
              band: "hard",
              line: "Calm them first.",
            },
          ],
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <FormEditor
          fields={fields}
          draft={draft}
          readOnly={false}
          issues={undefined}
          onChange={() => {}}
        />
      </StudioApiProvider>,
    ),
  );
  const tryIt = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Try it",
  );
  await act(async () => tryIt?.click());
  const answer = document.querySelector<HTMLSelectElement>(
    "[data-form-trial] select",
  );
  if (!answer) throw new Error("No answer");
  await act(async () => {
    answer.value = "a";
    answer.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await untilShown(
    () => document.querySelector("[data-form-trial-outcome]") !== null,
    "the outcome of the trial",
  );
  expect(sent).toEqual([{ form: draft, answers: { q1: "a" } }]);
  const outcome =
    document.querySelector("[data-form-trial-outcome]")?.textContent ?? "";
  expect(outcome).toContain("Brand typeBrand seeking");
  expect(outcome).toContain("AudienceGuest care");
  expect(outcome).toContain("FitHard · 2Calm them first.");
});

async function renderTranslating(
  onVersionChange: (language: string, texts: Record<string, unknown>) => void,
  version: Record<string, unknown> = {},
): Promise<void> {
  await act(async () =>
    root.render(
      <TranslatableFields
        fields={fields}
        draft={draft}
        versions={{ "zh-TW": version }}
        onVersionChange={onVersionChange}
      >
        {() => (
          <FormEditor
            fields={fields}
            draft={draft}
            readOnly={false}
            issues={undefined}
            onChange={() => {}}
          />
        )}
      </TranslatableFields>,
    ),
  );
  const language = document.querySelector<HTMLButtonElement>(
    'button[lang="zh-TW"]',
  );
  await act(async () => language?.click());
}

test("writes a page text's translation under the text's own name", async () => {
  const versions: Record<string, unknown>[] = [];
  await renderTranslating((_language, texts) => versions.push(texts));
  const title = document.querySelector<HTMLInputElement>(
    '[data-studio-field="translation"] input',
  );
  if (!title) throw new Error("No translation");
  await act(async () => type(title, "品牌測驗"));
  expect(versions.at(-1)).toEqual({ title: "品牌測驗" });
});

test("writes a line's translation beside its original", async () => {
  const versions: Record<string, unknown>[] = [];
  await renderTranslating((_language, texts) => versions.push(texts));
  await open("Lines");
  const original = document.querySelector("[data-studio-original]");
  expect(original?.textContent).toBe("Same map.");
  const line = document.querySelector<HTMLTextAreaElement>(
    '[data-studio-field="translation"] textarea',
  );
  if (!line) throw new Error("No line");
  await act(async () => type(line, "同一張地圖。"));
  expect(versions.at(-1)).toEqual({
    scoring: {
      readings: [
        { id: "fit", lines: { seeking: { seeking: "同一張地圖。" } } },
      ],
    },
  });
});

test("counts what each part has left to translate", async () => {
  await renderTranslating(() => {}, {
    title: "品牌測驗",
    scoring: {
      readings: [
        { id: "fit", lines: { seeking: { seeking: "同一張地圖。" } } },
      ],
    },
  });
  const counts = Object.fromEntries(
    [...document.querySelectorAll("nav button")].map((button) => [
      button.textContent.replace(/^\d+/, "").replace(/\d+ to translate$/, ""),
      button.querySelector("[data-form-untranslated]")?.textContent,
    ]),
  );
  expect(counts).toEqual({
    Start: undefined,
    Types: "6 to translate",
    Questions: "3 to translate",
    Results: undefined,
    Comparisons: "3 to translate",
    Lines: "1 to translate",
    End: undefined,
    Report: undefined,
  });
});

async function bringIn(text: string, sheet = "points"): Promise<void> {
  const input = document.querySelector<HTMLInputElement>(
    `[data-form-sheet="${sheet}"] input[type="file"]`,
  );
  if (!input) throw new Error("No file input");
  const file = new File([text], "points.csv", { type: "text/csv" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await untilShown(
    () =>
      document.querySelector("[data-form-review]") !== null ||
      document.body.textContent.includes("does not fit the form"),
    "the sheet to be read",
  );
}

test("brings in a filled-in points sheet, shows each change, and applies them", async () => {
  const changes: { name: string; value: unknown }[] = [];
  await render((descriptor, value) =>
    changes.push({ name: descriptor.name, value }),
  );
  await open("Questions");
  await bringIn(
    [
      "key,Question,Answer,Brand type: Brand seeking [identity/seeking],Brand type: Brand care [identity/care],Audience: Guest seeking [audience/seeking],Audience: Guest care [audience/care]",
      "q1/a,Q1. One feeling,Curiosity,3,,,1",
    ].join("\n"),
  );
  const review = document.querySelector("[data-form-review]");
  expect(review?.textContent).toContain(
    "Q1. One feeling · CuriosityBrand type: Brand seeking: 2 → 3",
  );
  expect(review?.textContent).toContain("Audience: Guest care: 0 → 1");
  expect(changes).toEqual([]);
  const apply = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Apply 2 changes",
  );
  await act(async () => apply?.click());
  expect(changes.at(-1)).toMatchObject({
    name: "steps",
    value: [
      {
        fields: [
          {
            options: [
              {
                scores: [
                  { dimension: "identity", outcome: "seeking", weight: 3 },
                  { dimension: "audience", outcome: "care", weight: 1 },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
});

test("refuses a sheet that does not fit, taking nothing from it", async () => {
  const changes: unknown[] = [];
  await render(() => changes.push(1));
  await open("Questions");
  await bringIn("Name,Score\nSam,3");
  expect(document.body.textContent).toContain(
    "points.csv does not fit the form, so nothing was taken from it:",
  );
  expect(document.querySelector("[data-form-review]")).toBeNull();
  expect(changes).toEqual([]);
});

test("brings in a sheet of lines into the language being written", async () => {
  const versions: Record<string, unknown>[] = [];
  await renderTranslating((_language, texts) => versions.push(texts));
  await open("Lines");
  await bringIn(
    [
      "key,Brand type,Guest seeking [seeking],Guest care [care]",
      "seeking,Brand seeking,同一張地圖。,",
      "care,Brand care,,",
    ].join("\n"),
    "lines-fit",
  );
  expect(document.querySelector("[data-form-review]")?.textContent).toContain(
    "Brand seekingGuest seeking: (none) → 同一張地圖。",
  );
  const apply = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Apply 1 change",
  );
  await act(async () => apply?.click());
  expect(versions.at(-1)).toEqual({
    scoring: {
      readings: [
        { id: "fit", lines: { seeking: { seeking: "同一張地圖。" } } },
      ],
    },
  });
});

test("puts a sheet away when another language is written, so its texts go nowhere else", async () => {
  const versions: unknown[] = [];
  await renderTranslating((language, texts) => versions.push(language, texts), {
    title: "品牌測驗",
  });
  await open("Lines");
  await bringIn(
    [
      "key,Brand type,Guest seeking [seeking],Guest care [care]",
      "seeking,Brand seeking,同一張地圖。,",
      "care,Brand care,,",
    ].join("\n"),
    "lines-fit",
  );
  expect(document.querySelector("[data-form-review]")).not.toBeNull();
  const original = [
    ...document.querySelectorAll<HTMLButtonElement>(
      "[data-studio-language-switch] button",
    ),
  ].find((button) => button.textContent === "Original");
  await act(async () => original?.click());
  expect(document.querySelector("[data-form-review]")).toBeNull();
  expect(versions).toEqual([]);
});

test("puts a sheet away when another comparison is read", async () => {
  const [fit] = draft.scoring.readings;
  const second = { ...fit, id: "clash", title: "Clash" };
  await act(async () =>
    root.render(
      <FormEditor
        fields={fields}
        draft={{
          ...draft,
          scoring: { ...draft.scoring, readings: [fit, second] },
        }}
        readOnly={false}
        issues={undefined}
        onChange={() => {}}
      />,
    ),
  );
  await open("Lines");
  await bringIn(
    [
      "key,Brand type,Guest seeking [seeking],Guest care [care]",
      "seeking,Brand seeking,Lost together.,Calm them first.",
      "care,Brand care,,",
    ].join("\n"),
    "lines-fit",
  );
  expect(document.querySelector("[data-form-review]")).not.toBeNull();
  const clash = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Clash",
  );
  await act(async () => clash?.click());
  expect(
    document.querySelector('[data-form-sheet="lines-clash"]'),
  ).toBeTruthy();
  expect(document.querySelector("[data-form-review]")).toBeNull();
});

test("reads an owner's own file into the result texts, shows what it could not place, and applies only the changes kept", async () => {
  const sent: { url: string; body: unknown }[] = [];
  const changes: { name: string; value: unknown }[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (url, init): Promise<Response> => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(
        JSON.stringify({
          placed: [
            { row: "identity/seeking", column: "text", value: "Maps first." },
            { row: "identity/care", column: "text", value: "Rest first." },
          ],
          notPlaced: [{ text: "Notes for Becca", why: "Not a result text." }],
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <FormEditor
          fields={fields}
          draft={draft}
          readOnly={false}
          issues={undefined}
          onChange={(descriptor, value) =>
            changes.push({ name: descriptor.name, value })
          }
        />
      </StudioApiProvider>,
    ),
  );
  await open("Results");
  const input = document.querySelector<HTMLInputElement>(
    '[data-form-sheet="result-texts"] input[data-form-own-file]',
  );
  if (!input) throw new Error("No own-file input");
  const file = new File(["Type,Text\nSeeker,Maps first."], "Results Map.csv", {
    type: "text/csv",
  });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await untilShown(
    () => document.querySelector("[data-form-review]") !== null,
    "the brain to read the file",
  );
  expect(sent[0]?.url).toBe("/studio/api/form-file");
  expect(sent[0]?.body).toMatchObject({
    file: { name: "Results Map.csv", text: "Type,Text\nSeeker,Maps first." },
    table: { noun: "result texts", cell: "text" },
  });
  const review = document.querySelector("[data-form-review]");
  expect(review?.textContent).toContain(
    "Read by the brain from Results Map.csv",
  );
  expect(review?.textContent).toContain("Brand type · Brand care");
  expect(review?.textContent).toContain("Rest first.");
  expect(review?.textContent).toContain("Not placed");
  expect(review?.textContent).toContain("Notes for Becca");
  expect(review?.textContent).toContain("Not a result text.");
  const keep = review?.querySelectorAll<HTMLInputElement>(
    'input[type="checkbox"]',
  );
  expect(keep?.length).toBe(2);
  await act(async () => keep?.[0]?.click());
  const apply = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === "Apply 1 change",
  );
  await act(async () => apply?.click());
  expect(changes.at(-1)?.name).toBe("scoring");
  const [seeking, care] =
    z
      .object({
        dimensions: z.array(
          z.object({
            outcomes: z.array(
              z.object({ id: z.string(), body: z.string().optional() }),
            ),
          }),
        ),
      })
      .parse(changes.at(-1)?.value).dimensions[0]?.outcomes ?? [];
  expect(care).toEqual({ id: "care", body: "Rest first." });
  expect(seeking).toEqual({ id: "seeking" });
});
