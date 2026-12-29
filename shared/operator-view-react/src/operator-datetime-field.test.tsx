/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import { actionFormInput, ActionFormFields } from "./operator-action-form";

const schedule: RuntimeOperatorActionControl = {
  actionId: "schedule",
  label: "Schedule",
  input: { id: "post-1" },
  form: {
    fields: [
      { name: "at", label: "Publish at", control: "datetime", required: true },
    ],
  },
};

test("a moment is picked in the browser's own time and sent as an instant", () => {
  const html = renderToStaticMarkup(<ActionFormFields action={schedule} />);
  expect(html).toContain('type="datetime-local"');
  const data = new FormData();
  data.set("at", "2026-12-10T09:00");
  expect(actionFormInput(schedule, data)).toEqual({
    id: "post-1",
    at: new Date("2026-12-10T09:00").toISOString(),
  });
});
