/**
 * A deck's slides as a paperstage's outline: the first slide is the curtain, and
 * every other slide a screen, its first heading the screen's `##` heading.
 * Deeper headings inside a slide become plain bold lines, so a slide stays one
 * screen; reveal.js slide directives are dropped, column breaks become a
 * second anchor. Nothing is invented: the words are the deck's.
 */

const SLIDE_DIRECTIVE = /<!--\s*\.slide:[\s\S]*?-->\s*/g;
const COLUMN_BREAK = /<!--\s*\.break\s*-->/;

/** Split a deck body at lines holding only `---`, outside code fences. */
export function deckSlides(body: string): string[] {
  const slides: string[] = [];
  let current: string[] = [];
  let fenced = false;
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    if (!fenced && /^---\s*$/.test(line)) {
      slides.push(current.join("\n"));
      current = [];
    } else {
      current.push(line);
    }
  }
  slides.push(current.join("\n"));
  return slides
    .map((slide) => slide.replace(SLIDE_DIRECTIVE, "").trim())
    .filter(Boolean);
}

/** One slide's first heading, and the rest of it. */
function splitHeading(slide: string): { heading?: string; rest: string } {
  const match = /^(#{1,6})\s+(.+)$/m.exec(slide);
  if (!match?.[2]) return { rest: slide };
  return {
    heading: match[2].trim(),
    rest: (
      slide.slice(0, match.index) + slide.slice(match.index + match[0].length)
    ).trim(),
  };
}

/** Headings inside a screen's text would start new screens: make them bold lines. */
function flattenHeadings(text: string): string {
  let fenced = false;
  return text
    .split("\n")
    .map((line) => {
      if (line.startsWith("```")) fenced = !fenced;
      const heading = fenced ? null : /^#{1,6}\s+(.+)$/.exec(line);
      return heading?.[1] ? `**${heading[1].trim()}**` : line;
    })
    .join("\n");
}

/** Two columns become text at the left and the right anchors. */
function columns(text: string): string {
  const parts = text.split(COLUMN_BREAK);
  if (parts.length < 2) return text;
  const [left = "", ...right] = parts;
  return `<!-- .place: left -->\n\n${left.trim()}\n\n<!-- .place: right -->\n\n${right.join("\n\n").trim()}`;
}

/** The paperstage outline for a deck's body (its markdown without frontmatter). */
export function deckToPaperstage(body: string, title?: string): string {
  const slides = deckSlides(body);
  if (slides.length === 0) return title ? `# ${title}\n` : "";
  const [first = "", ...rest] = slides;
  const curtain = splitHeading(first);
  const curtainTitle = curtain.heading ?? title ?? "Untitled";
  const out = [`# ${curtainTitle}`];
  if (curtain.rest) out.push(flattenHeadings(curtain.rest));

  rest.forEach((slide, index) => {
    const { heading, rest: text } = splitHeading(slide);
    out.push(`## ${heading ?? `Screen ${index + 1}`}`);
    if (text) out.push(columns(flattenHeadings(text)));
  });
  return `${out.join("\n\n")}\n`;
}
