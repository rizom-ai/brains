import { describe, expect, it } from "bun:test";
import { readPaperstage } from "paperstage";
import { EMBED_PATH, embedAddresses, embeddableMarkdown } from "../src";

describe("where a paperstage is embedded from", () => {
  it("names the frame and the markdown under one path", () => {
    expect(EMBED_PATH).toBe("/embed");
    expect(embedAddresses("own-the-brain")).toEqual({
      frame: "/embed/own-the-brain",
      source: "/embed/own-the-brain.md",
    });
  });
});

const BODY = `# Own the brain

Opening.

## The trade

<!-- .actor: src="landscape-pines" alt="Pines" place="left" keep id="pines" -->
<!-- .actor: src="https://tracker.example/pixel.png" alt="A stranger" -->
<!-- .actor: src='drawn-abc' place="right" -->

Words.

\`\`\`md
<!-- .actor: src="landscape-pines" -->
\`\`\`
`;

describe("a paperstage's markdown for another site", () => {
  const markdown = embeddableMarkdown({
    title: 'Own "the" brain',
    stage: "riso",
    author: "Jan",
    content: BODY,
    images: {
      "landscape-pines": "/paperstage/cutouts/riso/landscape-pines.svg",
      "drawn-abc": "https://cdn.example/drawn-abc.webp",
    },
    origin: "https://paperstage.tech",
  });

  it("states its title, stage and author, as the library reads them", () => {
    const { metadata } = readPaperstage(markdown);
    expect(metadata.title).toBe('Own "the" brain');
    expect(metadata.stage).toBe("riso");
    expect(metadata.author).toBe("Jan");
  });

  it("names each picture by its whole address", () => {
    expect(markdown).toContain(
      '<!-- .actor: src="https://paperstage.tech/paperstage/cutouts/riso/landscape-pines.svg" alt="Pines" place="left" keep id="pines" -->',
    );
    expect(markdown).toContain(
      `<!-- .actor: src="https://cdn.example/drawn-abc.webp" place="right" -->`,
    );
  });

  it("leaves out a picture the site does not serve, as its own pages do", () => {
    expect(markdown).not.toContain("tracker.example");
  });

  it("leaves code as it is written", () => {
    expect(markdown).toContain(
      '```md\n<!-- .actor: src="landscape-pines" -->\n```',
    );
  });
});
