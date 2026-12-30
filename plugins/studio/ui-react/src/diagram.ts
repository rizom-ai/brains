import { onClimateChange } from "./studio-climate";

/** A diagram as a picture: its own address, its size and what it is called.
 * Below `least` its letters are too small to read: it moves sideways then. */
export interface Diagram {
  src: string;
  width: number;
  height: number;
  least: number;
  title: string;
}

/** Whether a fenced block, by the language it names, is a diagram. */
export function isDiagram(language: string): boolean {
  return language.toLowerCase() === "mermaid";
}

/**
 * What would bring something in from elsewhere while a diagram is measured.
 * Such a diagram stays its text: what a reader opens never calls out. The
 * last is a letter written as a style escape, which would hide any of them.
 */
const FROM_ELSEWHERE =
  /<\s*(?:img|image|picture|iframe|object|embed|video|audio|source|input|svg|link)\b|\bimg["']?\s*:|url\s*\(|@import|\\0{0,4}[4-7][0-9a-f]/i;

/** What a label may hold: formatted words, with no style and no address. */
const LABELS = {
  ALLOWED_TAGS: [
    "b",
    "strong",
    "i",
    "em",
    "u",
    "s",
    "code",
    "sub",
    "sup",
    "small",
    "br",
    "p",
    "span",
  ],
  ALLOWED_ATTR: [],
};

/** Letters both the page that measures and the picture that shows can draw. */
const LETTERS = "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif";

/** Studio's own colors as they are now, in a notation Mermaid can read. */
function colors(): Record<string, string> {
  const probe = document.createElement("span");
  probe.hidden = true;
  document.body.append(probe);
  const read = (token: string): string | undefined => {
    probe.style.color = `var(${token})`;
    const color = getComputedStyle(probe).color;
    return /^rgba?\(/.test(color) ? color : undefined;
  };
  const wanted = {
    background: "--console-card",
    primaryColor: "--console-card-soft",
    primaryTextColor: "--console-text",
    primaryBorderColor: "--console-text-muted",
    lineColor: "--console-text-dim",
    textColor: "--console-text",
    edgeLabelBackground: "--console-card",
  };
  const found = Object.entries(wanted).flatMap(([name, token]) => {
    const color = read(token);
    return color ? [[name, color] as const] : [];
  });
  probe.remove();
  return Object.fromEntries(found);
}

const isDark = (): boolean =>
  document.documentElement.getAttribute("data-climate") === "instrument";

/** Mermaid writes at 16px: this keeps letters near 10px. */
const SMALLEST_SCALE = 0.62;

let drawings = 0;

async function draw(source: string): Promise<Diagram> {
  if (FROM_ELSEWHERE.test(source))
    throw new Error("A diagram cannot bring in anything from elsewhere");
  // Mermaid is large: it loads with the first diagram, never with Studio.
  const { default: mermaid } = await import("./mermaid-library");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    dompurifyConfig: LABELS,
    // A diagram's own settings may not loosen these.
    secure: [
      "secure",
      "securityLevel",
      "startOnLoad",
      "maxTextSize",
      "maxEdges",
      "suppressErrorRendering",
      "dompurifyConfig",
      "themeCSS",
      "fontFamily",
    ],
    fontFamily: LETTERS,
    // Boxes nearer each other leave more of the column to the letters.
    flowchart: { nodeSpacing: 26, rankSpacing: 22, padding: 10 },
    theme: "base",
    themeVariables: {
      darkMode: isDark(),
      fontFamily: LETTERS,
      ...colors(),
    },
  });
  drawings += 1;
  const { svg } = await mermaid.render(`studio-diagram-${drawings}`, source);
  // As a picture it runs nothing, loads nothing and keeps its styles to itself.
  const drawn = new DOMParser()
    .parseFromString(svg, "text/html")
    .querySelector("svg");
  const [, , width = 0, height = 0] = (drawn?.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .map(Number);
  if (!drawn || !(width > 0) || !(height > 0))
    throw new Error("The diagram came out empty");
  drawn.setAttribute("width", String(width));
  drawn.setAttribute("height", String(height));
  const title = drawn.querySelector("title")?.textContent.trim() ?? "";
  const xml = new XMLSerializer().serializeToString(drawn);
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`,
    width: Math.ceil(width),
    height: Math.ceil(height),
    least: Math.ceil(width * SMALLEST_SCALE),
    title: title === "" ? "Diagram" : title,
  };
}

const MOST_KEPT = 40;
const kept = new Map<string, Promise<Diagram>>();

/** Each diagram is drawn once per color scheme, however often it is shown. */
export function drawDiagram(source: string): Promise<Diagram> {
  const key = `${isDark() ? "dark" : "light"}\n${source}`;
  const known = kept.get(key);
  if (known) return known;
  const drawing = draw(source);
  kept.set(key, drawing);
  drawing.catch(() => kept.delete(key));
  const [oldest] = kept.keys();
  if (kept.size > MOST_KEPT && oldest !== undefined) kept.delete(oldest);
  return drawing;
}

/**
 * Shows a diagram, and shows it again in the other colors when the climate
 * changes. Gives null for one that cannot be drawn: its text is shown then.
 */
export function watchDiagram(
  source: string,
  show: (diagram: Diagram | null) => void,
  drawing: (source: string) => Promise<Diagram> = drawDiagram,
): () => void {
  let turn = 0;
  const redraw = (): void => {
    turn += 1;
    const mine = turn;
    drawing(source).then(
      (diagram) => mine === turn && show(diagram),
      () => mine === turn && show(null),
    );
  };
  redraw();
  const stop = onClimateChange(redraw);
  return () => {
    turn = -1;
    stop();
  };
}
