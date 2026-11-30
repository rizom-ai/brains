/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import * as stylex from "@stylexjs/stylex";
import { BodyEditor } from "./body-editor";
import { StudioAppStatus } from "./app-view";
import { StudioPageHead, type StudioPageHeadModel } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";
import { StudioMarkdown } from "./studio-markdown";
import { libraryStyles as library } from "./studio-library.styles";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import { Field } from "./entity-fields";
import { Button, buttonClassName } from "@brains/app-ui-react";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
const css = await readStudioStylesheet();
for (const variant of ["default", "primary"] as const)
  for (const paper of [true, false])
    test(`disabled ${variant} controls use neutral tokens (${paper ? "paper" : "instrument"})`, async () => {
      const window = new Window();
      try {
        const doc = window.document;
        doc.head.innerHTML = `<style>:root{--console-accent:#b8410c;--console-accent-dim:#853009;--console-on-accent:white;--console-card-soft:${paper ? "#eee9dd" : "#282538"};--console-rule-strong:#666;--console-text-muted:${paper ? "#666" : "#bbb"}}${css}</style>`;
        doc.body.innerHTML = renderToStaticMarkup(
          <>
            <Button variant={variant}>Enabled</Button>
            <Button variant={variant} disabled>
              Unavailable
            </Button>
            <button className={buttonClassName(variant)} disabled>
              Native consumer
            </button>
            <span
              style={{
                backgroundColor: "var(--console-card-soft)",
                color: "var(--console-text-muted)",
              }}
            >
              Reference
            </span>
          </>,
        );
        const buttons = [...doc.querySelectorAll("button")];
        const reference = doc.querySelector("span");
        const enabled = buttons[0];
        if (buttons.length !== 3 || !enabled || !reference)
          throw Error("Missing control fixture");
        for (const button of buttons.slice(1)) {
          const style = window.getComputedStyle(button);
          expect(style.backgroundColor).toBe(
            window.getComputedStyle(reference).backgroundColor,
          );
          expect(style.color).toBe(window.getComputedStyle(reference).color);
          expect(style.opacity).toBe("1");
          expect(button.disabled).toBe(true);
        }
        expect(window.getComputedStyle(enabled).backgroundColor).not.toBe(
          window.getComputedStyle(reference).backgroundColor,
        );
      } finally {
        await window.happyDOM.close();
      }
    });

const headModel: StudioPageHeadModel = {
  title: "Shared heading",
  access: { kind: "session", label: "Signed in" },
  totals: [],
};
for (const width of [1440, 768, 390])
  test(`compiled Studio editor and library presentation at ${width}px`, async () => {
    const window = new Window({ width });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>:root{--console-display:Georgia;--console-ui:Arial;--console-mono:monospace;--console-touch:44px}${css}</style>`;
      doc.body.innerHTML = renderToStaticMarkup(
        <>
          <StudioAppStatus message="Exact boot message" />
          <main
            data-head-inset=""
            {...stylex.props(library.listing, headStyles.inset)}
          >
            <StudioPageHead model={headModel} />
            <StudioPageHead model={headModel} appearance="document" />
            <button {...stylex.props(library.row)} data-studio-record="">
              <span {...stylex.props(library.title)}>Full title α—/</span>
              <span {...stylex.props(library.updated)}>Exact timestamp</span>
            </button>
          </main>
          <fieldset {...stylex.props(layout.fields)}>
            <Field
              descriptor={{
                name: "weight",
                label: "Weight",
                widget: "number",
                required: false,
              }}
              value={0}
              onChange={() => {}}
            />
            <Field
              descriptor={{
                name: "raw",
                label: "Raw",
                widget: "object",
                required: false,
              }}
              value={{ zero: 0, off: false, empty: null }}
              onChange={() => {}}
            />
            <Field
              descriptor={{
                name: "tags",
                label: "Tags",
                widget: "list",
                field: { name: "tag", label: "Tag", widget: "string" },
              }}
              value={["Exact tag α"]}
              onChange={() => {}}
            />
          </fieldset>
          <BodyEditor
            value={
              "# Exact heading\n\nLiteral *emphasis* and `code`.\n\n```ts\nconst first = 1;\nconst second = 2;\n```"
            }
            mode="write"
            readOnly
            onChange={() => {}}
            onModeChange={() => {}}
          />
        </>,
      );
      expect(doc.body.querySelector("style")).toBeNull();
      for (const head of doc.querySelectorAll("[data-studio-page-head]")) {
        const title = head.querySelector("h1");
        if (!title) throw new Error("Page title must be a level-one heading");
        expect(window.getComputedStyle(title).fontSize).toBe(
          width <= 640 ? "26px" : "36px",
        );
        expect(window.getComputedStyle(title).fontWeight).toBe("600");
        // On a phone the top bar carries a page's title, so its head drops
        // the rule; the editor keeps its title, and its rule, in the page.
        const barred =
          width <= 640 && head.hasAttribute("data-studio-head-barred");
        expect(window.getComputedStyle(head).borderBottomWidth).toBe(
          barred ? "0px" : "2px",
        );
        expect(window.getComputedStyle(head).paddingBottom).toBe(
          barred ? "4px" : width <= 640 ? "16px" : "18px",
        );
      }
      const inset = doc.querySelector("[data-head-inset]");
      if (!inset) throw new Error("Missing shared inset");
      expect(window.getComputedStyle(inset).paddingTop).toBe(
        width <= 640 ? "24px" : "36px",
      );
      const fields = doc.querySelector("fieldset"),
        number = doc.querySelector("input[type=number]"),
        raw = doc.querySelector('[data-studio-field="structured"]'),
        tag = doc.querySelector("[data-studio-field=tags] input"),
        remove = doc.querySelector('button[aria-label="Remove Exact tag α"]');
      if (!fields || !number || !raw || !tag || !remove)
        throw Error("Missing field controls");
      expect(parseFloat(window.getComputedStyle(fields).borderTopWidth)).toBe(
        0,
      );
      expect(number.getAttribute("value")).toBe("0");
      // Read-only structure reads as content, keeping falsy values visible.
      expect(raw.querySelector("textarea")).toBeNull();
      expect(raw.textContent).toContain("zero0");
      expect(raw.textContent).toContain("offNo");
      expect(raw.textContent).toContain("emptyNot set");
      expect(raw.textContent).not.toContain("{");
      expect(parseFloat(window.getComputedStyle(tag).borderTopWidth)).toBe(0);
      expect(
        parseFloat(
          window.getComputedStyle(tag).getPropertyValue("padding-inline"),
        ),
      ).toBe(0);
      expect(window.getComputedStyle(tag).fontSize).toBe(
        width <= 640 ? "16px" : "12px",
      );
      expect(window.getComputedStyle(remove).width).toBe(
        width <= 640 ? "44px" : "20px",
      );
      const preview = doc.querySelector("[data-studio-preview]"),
        title = doc.querySelector("[data-studio-record] span");
      if (!preview || !title) throw Error("Missing native surfaces");
      for (const tab of doc.querySelectorAll('[role="tab"]')) {
        expect(
          doc.getElementById(tab.getAttribute("aria-controls") ?? ""),
        ).not.toBeNull();
      }
      expect(
        doc.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby"),
      ).toBe(doc.querySelector('[role="tab"][aria-selected="true"]')?.id);
      expect(preview.getAttribute("tabindex")).toBe("0");
      expect(title.textContent).toBe("Full title α—/");
      expect(window.getComputedStyle(title).fontSize).toBe(
        width <= 640 ? "17px" : "17.5px",
      );
      expect(window.getComputedStyle(title).overflowWrap).toBe("anywhere");
      const heading = preview.querySelector("h1"),
        code = preview.querySelector('[data-streamdown="inline-code"]'),
        codeBlock = preview.querySelector('[data-streamdown="code-block"]'),
        copy = preview.querySelector(
          '[data-streamdown="code-block-copy-button"]',
        );
      if (!heading || !code || !codeBlock || !copy)
        throw Error("Missing prose slots");
      expect(heading.textContent).toBe("Exact heading");
      expect(window.getComputedStyle(heading).fontSize).toBe(
        width <= 640 ? "27px" : "30px",
      );
      expect(window.getComputedStyle(preview).paddingLeft).toBe(
        width <= 640 ? "16px" : width <= 900 ? "24px" : "34px",
      );
      expect(code.textContent).toBe("code");
      expect(window.getComputedStyle(code).fontSize).toBe("12.5px");
      expect(window.getComputedStyle(codeBlock).display).toBe("flex");
      expect(window.getComputedStyle(copy).width).toBe(
        width <= 640 ? "44px" : "28px",
      );
    } finally {
      await window.happyDOM.close();
    }
  });
test("compiled prose retains safe links, fenced-code controls and ordered-list starts", () => {
  const html = renderToStaticMarkup(
    <StudioMarkdown presentation="document">
      {
        "3. Third\n4. Fourth\n\n[Exact link](https://example.com/path?q=a%2Fb)\n\n```ts\nconst zero = 0;\n```"
      }
    </StudioMarkdown>,
  );
  expect(html).toContain('start="3"');
  expect(html).toContain('data-streamdown="link"');
  expect(html).toContain('href="https://example.com/path?q=a%2Fb"');
  expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  expect(html).toMatch(/<a [^>]*>Exact link<\/a>/);
  expect(html).toContain('data-streamdown="code-block-actions"');
  expect(html).toContain('data-streamdown="code-block-copy-button"');
  expect(html).not.toContain('data-streamdown="code-block-download-button"');
  expect(html).toContain('data-language="ts"');
  expect(html.replace(/<[^>]*>/g, "")).toContain("const zero = 0;");
  expect(html).toContain('data-code-token="number"');
  expect(html).not.toContain('node="');
});
