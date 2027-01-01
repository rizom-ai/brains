import { describe, expect, it } from "bun:test";
import { createMockShell } from "@brains/plugins/test";
import { writerMarkdown } from "./fixtures";
import { installGuides } from "./guide-plugins";

/** A guide file as the registered guide type reads it. */
async function read(
  markdown: string,
): Promise<{ metadata?: unknown; content?: string }> {
  const shell = createMockShell();
  await installGuides(shell);
  return shell.getEntityRegistry().getAdapter("guide").fromMarkdown(markdown);
}

describe("the guide type's markdown", () => {
  it("carries every frontmatter field into metadata, and reads its body", async () => {
    const parsed = await read(writerMarkdown);

    expect(parsed.metadata).toEqual({
      title: "Moving in as a writer",
      slug: "writer",
      order: 10,
      persona: "The writer",
      for: "You have years of essays and a folder of drafts.",
      recipe: "professional",
      brings: null,
      section: null,
      summary: null,
      material: [
        {
          from: "Drafts and fragments",
          where: "Google Docs, Word, a notes app",
          becomes: "note",
          how: "Download as Markdown, bring the files in",
        },
      ],
    });
    expect(parsed.content).toStartWith("## Bring your drafts in");
  });

  it("starts a new guide from the headings its body keeps fields under", async () => {
    const shell = createMockShell();
    await installGuides(shell);
    const body = shell
      .getEntityRegistry()
      .getAdapter("guide")
      .getBodyTemplate();
    const header =
      "---\ntitle: Moving in\nslug: moving-in\norder: 1\npersona: The writer\n---\n\n";

    expect((await read(header + body)).metadata).toMatchObject({
      for: "",
      material: [],
    });
    const written = body.replace("## For\n", "## For\n\nYou write.\n");
    const parsed = await read(
      `${header}${written}\n## Bring it in\n\nStart.\n`,
    );
    expect(parsed.metadata).toMatchObject({ for: "You write.", material: [] });
    expect(parsed.content?.trim()).toBe("## Bring it in\n\nStart.");
    // Without them it is no guide.
    await expect(read(header)).rejects.toThrow();
  });

  it("rejects markdown whose frontmatter is not a guide", async () => {
    await expect(
      read(writerMarkdown.replace("order: 10", "")),
    ).rejects.toThrow();
  });
});
