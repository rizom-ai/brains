/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import { actionFormInput, ActionFormFields } from "./operator-action-form";

const plan: RuntimeOperatorActionControl = {
  actionId: "create",
  label: "New card",
  input: {},
  form: {
    fields: [
      { name: "dueDate", label: "Due", control: "date", required: false },
    ],
  },
};

test("a day is picked as a calendar date and sent as one, with no time", () => {
  const html = renderToStaticMarkup(<ActionFormFields action={plan} />);
  expect(html).toContain('type="date"');
  const data = new FormData();
  data.set("dueDate", "2026-12-18");
  expect(actionFormInput(plan, data)).toEqual({ dueDate: "2026-12-18" });
});
