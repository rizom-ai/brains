/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site from "../src";
import {
  askCSS,
  askDataSource,
  AskSection,
  type AskData,
  type SourceContext,
} from "../src/ask";

/** A brain's data sources as a site's source reads them: by id, null when absent. */
function context(answers: Record<string, unknown>): SourceContext {
  return {
    dataSources: {
      fetch: async (id: string): Promise<unknown> => answers[id] ?? null,
    },
  };
}

const COPY = {
  title: "Ask Stagehand",
  introduction: "Ask about writing, staging or presenting a paperstage.",
  topics: ["What is a paperstage?", "Can I save one as a PDF?"],
  faqHeading: "Asked before",
};
const FAQS = {
  faqs: [{ id: "a", question: "Q?", answer: "A.", asked: 1, sources: [] }],
};

describe("the Ask page", () => {
  test("stands at /about in the menu, apart from the brain's chat at /ask: the box with its words, then the published FAQs", () => {
    const route = site.routes.find((candidate) => candidate.id === "about");
    expect(route).toMatchObject({
      path: "/about",
      navigation: { show: true, slot: "primary", label: "About" },
      sections: [
        { id: "intro", template: "paperstage-site:intro" },
        { id: "ask", template: "paperstage-site:ask" },
        { id: "asked", template: "faq:faq-section", dataQuery: {} },
      ],
    });
    expect(site.dataSources?.map((source) => source.id)).toEqual(["ask"]);
  });

  test("reads the brain's Ask copy, and heads the FAQs only when there are some", async () => {
    const both = context({
      "@brains/ask-content:content": COPY,
      "@brains/faq:entities": FAQS,
    });
    expect(await askDataSource.fetch({}, {}, both)).toEqual({
      title: "Ask Stagehand",
      introduction: "Ask about writing, staging or presenting a paperstage.",
      questions: ["What is a paperstage?", "Can I save one as a PDF?"],
      faqHeading: "Asked before",
    });
    const noFaqs = context({ "@brains/ask-content:content": COPY });
    expect(await askDataSource.fetch({}, {}, noFaqs)).toMatchObject({
      faqHeading: null,
    });
  });

  test("says nothing of its own where the brain keeps no Ask copy", async () => {
    expect(await askDataSource.fetch({}, {}, context({}))).toEqual({
      title: null,
      introduction: null,
      questions: [],
      faqHeading: null,
    });
  });

  test("shows the box, the questions to start from and the FAQ heading", () => {
    const data: AskData = {
      title: "Ask Stagehand",
      introduction: "Ask about writing.",
      questions: ["What is a paperstage?"],
      faqHeading: "Asked before",
    };
    const html = render(<AskSection {...data} />);
    expect(html).toContain("<h1");
    expect(html).toContain("Ask Stagehand");
    expect(html).toContain("Ask about writing.");
    expect(html).toContain('data-ask-box=""');
    expect(html).toContain('data-ask-fill="What is a paperstage?"');
    expect(html).toContain('src="/ask/assets/box.js"');
    expect(html).toContain("Asked before");
  });

  test("leaves out what the brain has not written", () => {
    const html = render(
      <AskSection
        title={null}
        introduction={null}
        questions={[]}
        faqHeading={null}
      />,
    );
    expect(html).toContain('data-ask-box=""');
    expect(html).not.toContain("data-ask-fill");
    expect(html).not.toContain("<h2");
  });
});

describe("the Ask box on a touch screen", () => {
  test("its send button and its questions take a finger: 44px", () => {
    expect(askCSS).toContain(
      "@media (pointer: coarse) { .ps-ask__send { width: 2.75rem; height: 2.75rem; } .ps-ask__questions button { min-height: 2.75rem; } }",
    );
  });
});
