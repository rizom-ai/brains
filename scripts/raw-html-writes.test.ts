import { describe, expect, test } from "bun:test";
import { READ_AND_SAFE, rawHtmlWrites } from "./raw-html-writes";
import { productionSources } from "./unasked-state-machines";

const writesOf = (source: string): string[] =>
  rawHtmlWrites([{ file: "page.tsx", source }]).map((write) =>
    write.replace("page.tsx: ", ""),
  );

describe("raw HTML written into a page", () => {
  test.each([
    [
      "an entry's text",
      "<div dangerouslySetInnerHTML={{ __html: content }} />",
      "content",
    ],
    [
      "text added to cleaned Markdown",
      "<p dangerouslySetInnerHTML={{ __html: markdownToHtml(body) + note }} />",
      "markdownToHtml(body) + note",
    ],
    [
      "cleaned Markdown changed afterwards",
      "const toHtml = useMarkdownToHtml();\nconst html = decode(toHtml(body));\n<p dangerouslySetInnerHTML={{ __html: html }} />",
      "html",
    ],
    [
      "a value in markup",
      "<style dangerouslySetInnerHTML={{ __html: `<b>${title}</b>` }} />",
      "`<b>${title}</b>`",
    ],
    [
      "an object made elsewhere",
      "<div dangerouslySetInnerHTML={props.markup} />",
      "props.markup",
    ],
    [
      "text handed to the prose component",
      '<ProseContent className="mb-8" html={post.body} />',
      "post.body",
    ],
    ["a frame's page", "<iframe srcDoc={page} />", "page"],
    ["a browser script's text", "box.innerHTML = answer.text;", "answer.text"],
    [
      "a browser script's insertion",
      'list.insertAdjacentHTML("beforeend", row);',
      '"beforeend", row',
    ],
  ])("names %s", (_what, source, written) => {
    expect(writesOf(source)).toEqual([written]);
  });

  test.each([
    [
      "cleaned Markdown",
      "<div dangerouslySetInnerHTML={{ __html: markdownToHtml(section.body) }} />",
    ],
    [
      "Markdown cleaned with the page's pictures and links",
      "const toHtml = useMarkdownToHtml();\n<div dangerouslySetInnerHTML={{ __html: toHtml(slide.markdown) }} />",
    ],
    [
      "cleaned Markdown under a name",
      "const toHtml = useMarkdownToHtml();\nconst html = toHtml(body);\n<div dangerouslySetInnerHTML={{ __html: html }} />",
    ],
    [
      "fixed styles",
      "const CSS = `\n.card { color: red; }\n`;\n<style dangerouslySetInnerHTML={{ __html: CSS }} />",
    ],
    ["an emptied box", 'box.innerHTML = "";'],
    ["a comparison", "if (box.innerHTML === shown) return;"],
  ])("passes %s", (_what, source) => {
    expect(writesOf(source)).toEqual([]);
  });
});

test("stored text reaches no page of the repository as raw HTML", async () => {
  const files = await productionSources(
    `${import.meta.dir}/..`,
    "ts,tsx,boot.js",
  );

  // Another write than these is either cleaned, or read and then added to
  // the list with why it is safe.
  expect([...new Set(rawHtmlWrites(files))].sort()).toEqual(
    Object.keys(READ_AND_SAFE).sort(),
  );
});
