import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConversationContext } from "./studio-chat-context-panel";

const render = (
  props: Partial<Parameters<typeof ConversationContext>[0]>,
): string =>
  renderToStaticMarkup(
    createElement(ConversationContext, {
      cards: [],
      progress: [],
      uploads: [],
      onOpenEntry: () => {},
      ...props,
    }),
  );

describe("a conversation's sources and attachments", () => {
  it("names the entry it is about and opens it, without the ids behind it", () => {
    const html = render({
      linked: { title: "Field notes", href: "/studio/posts/field-notes" },
    });
    expect(html).toContain("Field notes");
    expect(html).toContain('href="/studio/posts/field-notes"');
    expect(html).toContain("Open entry");
    expect(html).not.toContain("studio-entry");
    expect(html).not.toContain("posts:field-notes");
  });

  it("lists the files sent in the conversation, so it never says there are none", () => {
    const html = render({
      linked: { title: "Field notes" },
      uploads: [{ filename: "interview.md" }],
    });
    expect(html).toContain("interview.md");
    expect(html).not.toContain("No sources or attachments");
  });

  it("says there are none only when there are none", () => {
    expect(render({})).toContain(
      "No sources or attachments in this conversation yet.",
    );
  });
});
