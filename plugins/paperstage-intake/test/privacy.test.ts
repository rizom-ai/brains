import { describe, expect, it } from "bun:test";
import { formDefinitionSchema, renderForm } from "@brains/forms";
import { CLAIM_COPY, CLAIM_FORM } from "../src/claim";
import { renderEditor } from "../src/editor";
import { minePage } from "../src/page";
import { PRIVACY_PATH } from "../src/paper";
import { PASTE_FORM } from "../src";

const LINK = `<a href="${PRIVACY_PATH}">How we handle your email</a>`;

describe("the privacy page, in the small print under every email form", () => {
  it("is the site's /privacy", () => {
    expect(PRIVACY_PATH).toBe("/privacy");
  });

  it("is under the claim form", () => {
    const html = renderForm(formDefinitionSchema.parse(CLAIM_FORM.definition), {
      token: "t",
      copy: CLAIM_COPY,
    });
    expect(html).toContain(`<p class="form__fine">${LINK}</p>`);
  });

  it("is under the sign-in on My paperstages", () => {
    const html = minePage({
      themeCSS: "",
      mine: undefined,
      query: new URLSearchParams(""),
    });
    expect(html).toContain(LINK);
  });

  it("is under the drawing sheet's email", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t", draft: { markdown: "# A talk\n" } },
    );
    const access = /data-draw-access[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
    expect(access).toContain(LINK);
  });
});
