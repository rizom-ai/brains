/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { Field } from "./entity-fields";
import { FieldIssueSource, type FieldIssueOrigin } from "./field-issue-source";
import { HeadingTitle } from "./heading-title";
import { StudioSystemFields } from "./studio-system-fields";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLElement: windowInstance.HTMLElement,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

const field = (
  name: string,
  more: Partial<FieldDescriptor> = {},
): FieldDescriptor => ({ name, label: name, widget: "string", ...more });
const system = [
  field("values", { widget: "list", fields: [field("name")] }),
  field("voice", { widget: "object", fields: [field("summary")] }),
];

/** Every kind of field that can hold an issue, above one being written. */
function render(source: FieldIssueOrigin, issues: ValidationIssue[]): void {
  root.render(
    <form>
      <FieldIssueSource value={source}>
        <HeadingTitle
          descriptor={field("title")}
          value=""
          placeholder="Untitled"
          issues={issues}
          onChange={() => {}}
        />
        <Field
          descriptor={field("goal")}
          value=""
          issues={issues}
          onChange={() => {}}
        />
        <StudioSystemFields
          fields={system}
          draft={{ values: [], voice: {} }}
          title=""
          readOnly={false}
          issues={issues}
          onChange={() => {}}
        />
      </FieldIssueSource>
      <input aria-label="being written" />
    </form>,
  );
}

const required = (...path: string[]): ValidationIssue => ({
  path,
  message: "Required",
});

describe("the first field with an issue", () => {
  const places = ["title", "goal", "values", "voice"];

  it.each(places)(
    "leaves the writing where it is when a check finds %s missing",
    async (name) => {
      await act(async () => render("check", []));
      const writing = document.querySelector<HTMLInputElement>(
        '[aria-label="being written"]',
      );
      writing?.focus();

      // Each answer of the check is a new list, as each key typed asks again.
      await act(async () => render("check", [required(name)]));
      await act(async () => render("check", [required(name)]));

      expect(document.querySelector("form")?.textContent).toContain("Required");
      expect(document.activeElement).toBe(writing);
    },
  );

  it.each(places)(
    "takes focus when a save is refused over %s",
    async (name) => {
      await act(async () => render("check", [required(name)]));
      document
        .querySelector<HTMLInputElement>('[aria-label="being written"]')
        ?.focus();

      await act(async () => render("save", [required(name)]));

      expect(
        document
          .querySelector("[data-studio-invalid-field]")
          ?.contains(document.activeElement),
      ).toBe(true);
    },
  );
});
