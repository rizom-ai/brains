/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { CSS_COMPONENTS } from "./operator-view-host";
import {
  OperatorViewRenderer,
  operatorViewStylexCSS,
} from "@brains/operator-view-react";
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";

const data: RuntimeStudioWorkspaceData = {
  view: {
    blocks: [
      {
        type: "action",
        actionId: "create",
        label: "Create record",
        input: {
          enabled: true,
          total: 0,
          role: "admin",
          token: "DO-NOT-PREFILL",
        },
        form: {
          fields: [
            {
              name: "name",
              label: "Exact name",
              control: "text",
              required: true,
            },
            {
              name: "url",
              label: "URL",
              control: "url",
              required: false,
              hint: "Where it lives on the web.",
            },
            {
              name: "details",
              label: "Details",
              control: "textarea",
              required: false,
            },
            { name: "due", label: "Due", control: "date", required: false },
            {
              name: "total",
              label: "Total",
              control: "number",
              required: false,
            },
            {
              name: "enabled",
              label: "Enabled",
              control: "checkbox",
              required: false,
            },
            {
              name: "role",
              label: "Role",
              control: "select",
              required: true,
              options: [
                { value: "reader", label: "Reader" },
                { value: "admin", label: "Administrator" },
              ],
            },
            {
              name: "token",
              label: "Token",
              control: "text",
              secret: true,
              required: true,
            },
          ],
        },
      },
    ],
  },
};

test("a host can restore text, prose, dates and choices, never secrets or unrelated controls", () => {
  const requested: string[] = [];
  const html = renderToStaticMarkup(
    <OperatorViewRenderer
      data={data}
      onAction={async () => ({})}
      onOpenEntity={() => {}}
      components={{
        ...CSS_COMPONENTS,
        textDraft: (action, name) => {
          requested.push(`${action.actionId}:${name}`);
          const values: Record<string, string> = {
            name: "Unfinished record",
            details: "Longer text",
            due: "2027-01-15",
            role: "reader",
          };
          return { value: values[name] ?? "", change: (): void => {} };
        },
      }}
    />,
  );
  expect(requested).toEqual([
    "create:name",
    "create:details",
    "create:due",
    "create:role",
  ]);
  expect(html).toContain(">Longer text</textarea>");
  expect(html).toContain('value="2027-01-15"');
  expect(html).toContain('<option value="reader" selected="">');
  expect(html).toContain('value="Unfinished record"');
  expect(html).not.toContain("DO-NOT-PREFILL");
});

test("compiled native form fields preserve validation, defaults and secret suppression", async () => {
  const html = renderToStaticMarkup(
    <OperatorViewRenderer
      data={data}
      onAction={async () => ({})}
      onOpenEntity={() => {}}
    />,
  );
  expect(html).not.toContain("DO-NOT-PREFILL");
  for (const width of [1440, 390]) {
    const window = new Window({ width });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>:root{--console-ui:Barlow;--console-mono:monospace}${operatorViewStylexCSS}</style>`;
      doc.body.innerHTML = html;
      const form = doc.querySelector("form"),
        submit = form?.querySelector('button[type="submit"]');
      if (!form || !submit) throw Error("Missing native form");
      expect(window.getComputedStyle(form).display).toBe("grid");
      expect(
        window.getComputedStyle(form).gridTemplateColumns.replace(/\s/g, ""),
      ).toBe(width === 390 ? "minmax(0,1fr)" : "repeat(2,minmax(0,1fr))");
      expect(window.getComputedStyle(submit).alignSelf).toBe("end");
      expect(window.getComputedStyle(submit).justifySelf).toBe("start");
      const name = doc.querySelector('input[name="name"]'),
        url = doc.querySelector('input[name="url"]'),
        total = doc.querySelector('input[name="total"]'),
        enabled = doc.querySelector('input[name="enabled"]'),
        role = doc.querySelector('select[name="role"]'),
        token = doc.querySelector('input[name="token"]');
      if (!name || !url || !total || !enabled || !role || !token)
        throw Error("Missing form fields");
      for (const field of [name, url, total, role, token]) {
        expect(window.getComputedStyle(field).minHeight).toBe(
          width === 390 ? "44px" : "38px",
        );
        expect(window.getComputedStyle(field).fontFamily).toBe("Barlow");
        // Under 16px a phone zooms in on focus.
        expect(window.getComputedStyle(field).fontSize).toBe(
          width === 390 ? "16px" : "12px",
        );
        expect(field.closest("label")).not.toBeNull();
      }
      expect(name.hasAttribute("required")).toBe(true);
      expect(role.hasAttribute("required")).toBe(true);
      expect(total.getAttribute("value")).toBe("0");
      expect(url.getAttribute("type")).toBe("url");
      expect(enabled.hasAttribute("checked")).toBe(true);
      expect(window.getComputedStyle(enabled).minHeight).toBe("auto");
      const label = enabled.closest("label");
      if (!label) throw Error("Missing checkbox label");
      expect(Number.parseFloat(window.getComputedStyle(label).minHeight)).toBe(
        width === 390 ? 44 : 0,
      );
      expect(
        role.querySelector('option[value="admin"]')?.hasAttribute("selected"),
      ).toBe(true);
      expect(token.getAttribute("type")).toBe("password");
      expect(token.getAttribute("value")).toBe("");
      expect(token.getAttribute("autocomplete")).toBe("new-password");
      // Longer text gets room to write: a textarea across the whole form row.
      const details = doc.querySelector('textarea[name="details"]');
      if (!details) throw Error("Missing details textarea");
      expect(details.closest("label")?.textContent).toContain("Details");
      expect(
        window.getComputedStyle(details.closest("label") ?? details).gridColumn,
      ).toBe("1 / -1");
    } finally {
      await window.happyDOM.close();
    }
  }
  expect(operatorViewStylexCSS).not.toContain("[data-action-form]");
});

test("a field's hint is shown under it and describes its control", () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.body.innerHTML = renderToStaticMarkup(
      <OperatorViewRenderer
        data={data}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
      />,
    );
    const url = doc.querySelector('input[name="url"]');
    const hintId = url?.getAttribute("aria-describedby") ?? "";
    expect(hintId).not.toBe("");
    expect(doc.getElementById(hintId)?.textContent).toBe(
      "Where it lives on the web.",
    );
    expect(
      doc.querySelector('input[name="name"]')?.getAttribute("aria-describedby"),
    ).toBeNull();
  } finally {
    window.close();
  }
});
