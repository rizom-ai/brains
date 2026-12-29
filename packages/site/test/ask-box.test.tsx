/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AskBox, AskQuestions } from "../src";

describe("AskBox", () => {
  test("renders a disabled host the box script enables", () => {
    const html = renderToStaticMarkup(
      <AskBox
        prefix="ps"
        name="Stagehand"
        placeholder="Ask about paperstage"
      />,
    );
    expect(html).toContain('class="ps__ask"');
    expect(html).toContain('data-ask-box=""');
    expect(html).toContain('data-ask-styled=""');
    expect(html).toContain('data-ask-name="Stagehand"');
    expect(html).toContain('data-ask-placeholder="Ask about paperstage"');
    expect(html).toContain('data-ask-status=""');
    expect(html).toMatch(/<textarea[^>]*disabled/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*data-ask-send=""/);
  });

  test("leaves out a name and prompt it was not given", () => {
    const html = renderToStaticMarkup(<AskBox prefix="ps" />);
    expect(html).not.toContain("data-ask-name");
    expect(html).not.toContain("data-ask-placeholder");
  });
});

describe("AskQuestions", () => {
  test("renders each question as a button that fills the box", () => {
    const html = renderToStaticMarkup(
      <AskQuestions
        prefix="ps"
        questions={["What is a paperstage?", "Can I export a PDF?"]}
      />,
    );
    expect(html).toContain('aria-label="Questions to start from"');
    expect(html).toContain('data-ask-fill="What is a paperstage?"');
    expect(html).toContain('data-ask-fill="Can I export a PDF?"');
  });

  test("renders nothing without questions", () => {
    expect(
      renderToStaticMarkup(<AskQuestions prefix="ps" questions={[]} />),
    ).toBe("");
  });
});
