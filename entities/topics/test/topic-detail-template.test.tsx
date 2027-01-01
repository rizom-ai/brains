import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { topicDocument } from "../src/lib/topic-document";
import { toTopicDetail } from "../src/lib/topic-presenter";
import { TopicDetailLayout } from "../src/templates/topic-detail";
import { createMockTopicEntity } from "./fixtures/topic-entities";

/** A topic's page, from the text the brain stored for it. */
function topicPage(text: string): string {
  const topic = createMockTopicEntity({
    content: topicDocument.createTopicBody({
      title: "Open city data",
      content: text,
    }),
  });
  return renderToStaticMarkup(<TopicDetailLayout {...toTopicDetail(topic)} />);
}

describe("topic page", () => {
  test("shows a topic's Markdown as the page elements it stands for", () => {
    const html = topicPage(
      [
        "Cities publish **live sensor data**.",
        "",
        "- first point",
        "- second point",
        "",
        "Read [the report](https://example.com/report).",
      ].join("\n"),
    );

    expect(html).toContain("<strong>live sensor data</strong>");
    expect(html).toContain("<li>first point</li>");
    expect(html).toContain('<a href="https://example.com/report">the report');
    expect(html).not.toContain("**");
  });

  test("runs nothing a topic's text carries", () => {
    const html = topicPage(
      [
        "Before <script>window.ran = true</script>",
        "",
        '<img src="x" onerror="window.ran = true">',
        "",
        "[a link](javascript:window.ran=true) after",
      ].join("\n"),
    );

    expect(html).toContain("Before");
    expect(html).toContain("after");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("window.ran = true");
  });
});
