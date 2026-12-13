import { parseAttributes, readPaperstage } from "paperstage";

/**
 * Where a published or unlisted paperstage is put on another site from:
 * `/embed/<slug or key>` plays it alone, for an iframe, and
 * `/embed/<slug or key>.md` is its markdown, for the library's embed script.
 */
export const EMBED_PATH = "/embed";

/** The frame and the markdown a paperstage is embedded from, by its slug or key. */
export function embedAddresses(name: string): {
  frame: string;
  source: string;
} {
  return {
    frame: `${EMBED_PATH}/${name}`,
    source: `${EMBED_PATH}/${name}.md`,
  };
}

/** A frontmatter value the library reads back as written. */
function field(value: string): string {
  const line = value.replace(/\s+/g, " ").trim();
  if (!/^["']/.test(line) && !/["']$/.test(line)) return line;
  return line.includes("'") ? `"${line}"` : `'${line}'`;
}

const ACTOR = /<!--\s*\.actor:([\s\S]*?)-->/g;
const SRC = /\bsrc=(["'])(.*?)\1/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** A fence ends at a bare run of its own mark, at least as long. */
const closes = (
  fence: string,
  mark: string | undefined,
  line: string,
): boolean =>
  mark !== undefined &&
  mark[0] === fence[0] &&
  mark.length >= fence.length &&
  line.trim() === mark;

/**
 * An outline's actors outside code, each named by the whole address of the
 * picture it shows; one the site serves no picture for is left out, as the
 * site's own pages leave it out.
 */
function withWholeImages(
  body: string,
  images: Readonly<Record<string, string>>,
  origin: string,
): string {
  const rewrite = (text: string): string =>
    text.replace(ACTOR, (directive, attributes: string) => {
      const src = parseAttributes(attributes)["src"];
      const url = src !== undefined ? images[src] : undefined;
      if (url === undefined) return "";
      const whole = new URL(url, origin).href;
      return directive.replace(SRC, `src="${whole.replace(/"/g, "%22")}"`);
    });
  // Code shows directives as text: only what lies outside fences is read.
  const chunks: { code: boolean; lines: string[] }[] = [];
  let fence: string | null = null;
  for (const line of body.split("\n")) {
    const mark = FENCE.exec(line)?.[1];
    const code = fence !== null || mark !== undefined;
    if (fence === null) fence = mark ?? null;
    else if (closes(fence, mark, line)) fence = null;
    const last = chunks[chunks.length - 1];
    if (last?.code === code) last.lines.push(line);
    else chunks.push({ code, lines: [line] });
  }
  return chunks
    .map(({ code, lines }) =>
      code ? lines.join("\n") : rewrite(lines.join("\n")),
    )
    .join("\n");
}

/**
 * A paperstage as a file another site can play: its title, stage, paper and
 * author as frontmatter, and its outline with every picture at its whole
 * address on `origin`.
 */
export function embeddableMarkdown(options: {
  title: string;
  stage?: string | null | undefined;
  paper?: string | null | undefined;
  author?: string | null | undefined;
  content: string;
  /** The pictures the site serves for it, by image id. */
  images: Readonly<Record<string, string>>;
  origin: string;
}): string {
  const { title, stage, paper, author } = options;
  const frontmatter = [
    "---",
    `title: ${field(title)}`,
    ...(stage ? [`stage: ${stage}`] : []),
    ...(paper ? [`paper: ${paper}`] : []),
    ...(author ? [`author: ${field(author)}`] : []),
    "---",
    "",
    "",
  ];
  return `${frontmatter.join("\n")}${withWholeImages(readPaperstage(options.content).body.trim(), options.images, options.origin)}\n`;
}
