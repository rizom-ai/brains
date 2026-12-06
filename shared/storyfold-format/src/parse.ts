/**
 * The storyfold parser: a markdown outline becomes screens, details, faces and
 * parts, and the path through them. It never throws on content: anything it
 * does not understand is ignored and reported as a warning, so a hand-written
 * file always shows.
 */

export const ROLES = ["claim", "context", "counter"] as const;
export const SCREEN_MOVES = [
  "open",
  "slide-left",
  "slide-right",
  "lift",
  "turn",
  "fold",
  "stay",
] as const;
export const PART_MOVES = [
  "none",
  "fade",
  "drop",
  "pop",
  "slide-left",
  "slide-right",
  "rise",
  "hinge",
  "stomp",
  "wobble",
  "grow",
  "peel",
  "squash",
  "raise",
  "turn",
] as const;
export const ANCHORS = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export const SIZES = ["xs", "s", "m", "l", "xl", "full"] as const;
/** The edges a layer slides in from and out to. */
export const SIDES = ["left", "right", "top", "bottom"] as const;
export type Side = (typeof SIDES)[number];
/** How deep a layer stands: behind, among or in front of the others. */
export const DEPTHS = ["back", "middle", "front"] as const;
export type Depth = (typeof DEPTHS)[number];
/** Where the stage looks: down into the ground, level, or up into the sky. */
export const VIEWS = ["down", "level", "up"] as const;
export type View = (typeof VIEWS)[number];

/** The edge a layer at an anchor slides from: its own side; centred layers rise. */
export function sideOf(place: Anchor): Side {
  if (place.endsWith("left")) return "left";
  if (place.endsWith("right")) return "right";
  if (place === "top") return "top";
  return "bottom";
}

/** An actor's `src` that names an image entity, as opposed to a path or URL. */
export const IMAGE_ID: RegExp = /^[a-z0-9][a-z0-9_-]*$/i;

export type Role = (typeof ROLES)[number];
export type ScreenMove = (typeof SCREEN_MOVES)[number];
export type PartMove = (typeof PART_MOVES)[number];
export type Anchor = (typeof ANCHORS)[number];
export type Size = (typeof SIZES)[number];

interface PartTiming {
  place: Anchor;
  beat: number;
  enter?: PartMove;
  leave?: number;
  exit?: PartMove;
  /** The edge it slides from, when not its anchor's. */
  from?: Side;
  /** It stays on stage when its screen moves on, until removed or cleared. */
  keep?: boolean;
  /** Its plane: it stands behind every layer of a nearer one. */
  depth?: Depth;
}

export interface BlockPart extends PartTiming {
  kind: "block";
  order: number;
  markdown: string;
  heading?: boolean;
  /** Its name, for a later `.remove`. */
  id?: string;
}

export interface ActorPart extends PartTiming {
  kind: "actor";
  order: number;
  src: string;
  alt: string;
  size: Size;
  id?: string;
  on?: string;
  pivot?: Anchor;
}

/** A line drawn between two named layers, itself a layer. */
export interface ThreadPart {
  kind: "thread";
  order: number;
  place: Anchor;
  beat: number;
  leave?: number;
  keep?: boolean;
  id?: string;
  /** The names of the two layers it joins. */
  ends: [string, string];
  /** A line of light (a constellation); otherwise it sags like a root. */
  straight?: boolean;
}

export type Part = BlockPart | ActorPart | ThreadPart;

/** A cue that takes a named layer off, on a beat of this face. */
export interface Removal {
  name: string;
  beat: number;
}

export interface Face {
  parts: Part[];
  beats: number;
  removes: Removal[];
}

export interface Screen {
  id: string;
  title: string;
  label: string;
  role: Role;
  move: ScreenMove;
  heading: Anchor | "hidden";
  clear: boolean;
  /** Where the stage looks from this screen on, until another names one. */
  view?: View;
  notes: string[];
  faces: Face[];
  details: Screen[];
}

export interface PathEntry {
  screen: number;
  recall?: true;
}

export interface StoryfoldModel {
  screens: Screen[];
  path: PathEntry[];
  warnings: string[];
}

type Attributes = Record<string, string> & { readonly words: string[] };

const DIRECTIVE = /<!--\s*\.([\w-]+)(?::\s*([\s\S]*?))?\s*-->/g;
// A value ends at its own quote, so an apostrophe may stand in double quotes.
const QUOTED = /([\w-]+)=(?:"([^"]*)"|'([^']*)')/g;
const COMMENT = /<!--[\s\S]*?-->/g;
const RECALL = /<!--\s*\.recall:\s*([^\s>]+)\s*-->/;

/** Parse `key="value" bare` into its values, bare words set to "true". */
export function parseAttributes(text = ""): Attributes {
  const values: Record<string, string> = {};
  for (const [, key, double, single] of text.matchAll(QUOTED)) {
    const value = double ?? single;
    if (key !== undefined && value !== undefined) values[key] = value;
  }
  const words = text.replace(QUOTED, " ").trim().split(/\s+/).filter(Boolean);
  for (const word of words) values[word] = "true";
  return Object.assign(values, { words });
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/<[^>]+>|[*_`[\]]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "screen"
  );
}

/** A heading's text as a label: emphasis markers dropped. */
export function plainLabel(title: string): string {
  return title.replace(/[*_`]/g, "").trim();
}

function isOneOf<T extends string>(
  allowed: readonly T[],
  value: string,
): value is T {
  return allowed.some((entry) => entry === value);
}

function pick<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
  warnings: string[],
  what: string,
): T {
  if (value === undefined) return fallback;
  if (isOneOf(allowed, value)) return value;
  warnings.push(`Unknown ${what} "${value}", using "${fallback}".`);
  return fallback;
}

function pickOptional<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  warnings: string[],
  what: string,
): T | undefined {
  if (value === undefined) return undefined;
  if (isOneOf(allowed, value)) return value;
  warnings.push(`Unknown ${what} "${value}", using the default.`);
  return undefined;
}

function beatOf(value: string | undefined, warnings: string[]): number {
  if (value === undefined) return 0;
  const n = Number(value);
  if (Number.isInteger(n) && n >= 0) return n;
  warnings.push(`Beat "${value}" is not a whole number, using 0.`);
  return 0;
}

interface OutlineSection {
  title: string;
  lines: string[];
}
interface OutlineScreen extends OutlineSection {
  details: OutlineSection[];
}
interface Recall {
  name: string;
  line: number;
  after: number;
}

/** Split body lines into curtain + `##` screens with `###` details, skipping code fences. */
function outline(body: string): {
  curtain: OutlineSection;
  screens: OutlineScreen[];
  recalls: Recall[];
} {
  const curtain: OutlineSection = { title: "", lines: [] };
  const screens: OutlineScreen[] = [];
  const recalls: Recall[] = [];
  let current: OutlineSection = curtain;
  let parent: OutlineScreen | null = null;
  let fenced = false;

  body
    .replace(/\r\n/g, "\n")
    .split("\n")
    .forEach((line, index) => {
      if (line.startsWith("```")) fenced = !fenced;
      const recall = fenced ? null : RECALL.exec(line);
      if (recall?.[1]) {
        recalls.push({
          name: recall[1],
          line: index + 1,
          after: screens.length - 1,
        });
      }
      const heading = fenced ? null : /^(#{2,3})\s+(.*)$/.exec(line);
      const title = heading?.[2]?.trim() ?? "";
      if (heading?.[1] === "##") {
        parent = { title, lines: [], details: [] };
        screens.push(parent);
        current = parent;
      } else if (heading?.[1] === "###" && parent) {
        current = { title, lines: [] };
        parent.details.push(current);
      } else {
        current.lines.push(line);
      }
    });

  return { curtain, screens, recalls };
}

function extractNotes(text: string): { text: string; notes: string[] } {
  const notes: string[] = [];
  const lines = text.split("\n");
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^>\s*note:/i.test(line)) {
      const note = [line.replace(/^>\s*note:\s*/i, "")];
      while ((lines[i + 1] ?? "").startsWith(">")) {
        i++;
        note.push((lines[i] ?? "").replace(/^>\s?/, ""));
      }
      notes.push(note.join("\n").trim());
    } else {
      kept.push(line);
    }
  }
  return { text: kept.join("\n"), notes };
}

interface PartSettings {
  place: Anchor;
  beat: number;
  enter: PartMove | undefined;
  leave: number | undefined;
  exit: PartMove | undefined;
  from: Side | undefined;
  keep: boolean;
  depth: Depth | undefined;
  id: string | undefined;
}

function timing(settings: PartSettings): PartTiming {
  return {
    place: settings.place,
    beat: settings.beat,
    ...(settings.enter !== undefined && { enter: settings.enter }),
    ...(settings.leave !== undefined && { leave: settings.leave }),
    ...(settings.exit !== undefined && { exit: settings.exit }),
    ...(settings.from !== undefined && { from: settings.from }),
    ...(settings.keep && { keep: true }),
    ...(settings.depth !== undefined && { depth: settings.depth }),
  };
}

/** Split one face of a screen into ordered parts: text blocks and actors. */
function parseFace(
  text: string,
  warnings: string[],
  counter: { next: number },
): Face {
  const parts: Part[] = [];
  const removes: Removal[] = [];
  let settings: PartSettings = {
    place: "center",
    beat: 0,
    enter: undefined,
    leave: undefined,
    exit: undefined,
    from: undefined,
    keep: false,
    depth: undefined,
    id: undefined,
  };
  let cursor = 0;

  const flush = (until: number): void => {
    const markdown = text.slice(cursor, until).replace(COMMENT, "").trim();
    if (markdown) {
      parts.push({
        kind: "block",
        order: counter.next++,
        markdown,
        ...(settings.id !== undefined && { id: settings.id }),
        ...timing(settings),
      });
    }
  };

  for (const match of text.matchAll(DIRECTIVE)) {
    const [whole, name, attrText] = match;
    if (name === "remove") {
      // <!-- .remove: name beat="1" --> takes a named layer off.
      flush(match.index);
      cursor = match.index + whole.length;
      const attrs = parseAttributes(attrText);
      const target = attrs.words[0];
      if (target)
        removes.push({ name: target, beat: beatOf(attrs["beat"], warnings) });
      else warnings.push("A remove without a layer name was ignored.");
      continue;
    }
    if (name === "thread") {
      // <!-- .thread: from="notes" to="team" --> draws a line between two
      // named layers; it is a layer itself, with beats, keep and an id.
      flush(match.index);
      cursor = match.index + whole.length;
      const attrs = parseAttributes(attrText);
      const from = attrs["from"];
      const to = attrs["to"];
      if (!from || !to) {
        warnings.push("A thread needs from and to; it was ignored.");
        continue;
      }
      parts.push({
        kind: "thread",
        order: counter.next++,
        place: "center",
        beat: beatOf(attrs["beat"], warnings),
        ends: [from, to],
        ...(attrs["leave"] !== undefined && {
          leave: beatOf(attrs["leave"], warnings),
        }),
        ...(attrs["keep"] === "true" && { keep: true }),
        ...(attrs["straight"] === "true" && { straight: true }),
        ...(attrs["id"] !== undefined && { id: attrs["id"] }),
      });
      continue;
    }
    if (name !== "place" && name !== "actor") continue;
    flush(match.index);
    cursor = match.index + whole.length;
    const attrs = parseAttributes(attrText);
    const next: PartSettings = {
      place: pick(
        attrs["place"] ?? attrs.words.find((w) => isOneOf(ANCHORS, w)),
        ANCHORS,
        "center",
        warnings,
        "place",
      ),
      beat: beatOf(attrs["beat"], warnings),
      enter: pickOptional(attrs["enter"], PART_MOVES, warnings, "move"),
      leave:
        attrs["leave"] === undefined
          ? undefined
          : beatOf(attrs["leave"], warnings),
      exit: pickOptional(attrs["exit"], PART_MOVES, warnings, "move"),
      from: pickOptional(attrs["from"], SIDES, warnings, "side"),
      keep: attrs["keep"] === "true",
      depth: pickOptional(attrs["depth"], DEPTHS, warnings, "depth"),
      id: attrs["id"],
    };

    if (name === "place") {
      settings = next;
      continue;
    }
    const src = attrs["src"];
    if (!src) {
      warnings.push("An actor without src was ignored.");
      continue;
    }
    const pivot = pickOptional(attrs["pivot"], ANCHORS, warnings, "pivot");
    parts.push({
      kind: "actor",
      order: counter.next++,
      src,
      alt: attrs["alt"] ?? "",
      size: pick(attrs["size"], SIZES, "m", warnings, "size"),
      ...(attrs["id"] !== undefined && { id: attrs["id"] }),
      ...(attrs["on"] !== undefined && { on: attrs["on"] }),
      ...(pivot !== undefined && { pivot }),
      ...timing(next),
    });
  }
  flush(text.length);

  const beats = Math.max(
    0,
    ...parts.map((part) => Math.max(part.beat, part.leave ?? 0)),
    ...removes.map((removal) => removal.beat),
  );
  return { parts, beats, removes };
}

function parseScreen(
  title: string,
  lines: string[],
  warnings: string[],
  isDetail = false,
): Screen {
  let attrs: Record<string, string> = {};
  const source = lines.join("\n");
  for (const match of source.matchAll(DIRECTIVE)) {
    if (match[1] === "screen") {
      attrs = { ...attrs, ...parseAttributes(match[2]) };
    }
  }

  const { text, notes } = extractNotes(source);
  const [front = "", ...rest] = text.split(/<!--\s*\.back\s*-->/);
  const role = pick(attrs["role"], ROLES, "claim", warnings, "role");
  const move = pick(
    attrs["move"],
    SCREEN_MOVES,
    role === "context" ? "fold" : "open",
    warnings,
    "move",
  );
  const heading =
    attrs["heading"] === "hidden"
      ? "hidden"
      : pick(attrs["heading"], ANCHORS, "center", warnings, "heading place");
  const counter = { next: 0 };
  const faces: Face[] = [];

  if (rest.length && role === "counter") {
    faces.push(parseFace(front, warnings, counter));
    faces.push(parseFace(rest.join("\n"), warnings, counter));
  } else {
    if (rest.length) {
      warnings.push(
        `"${title}" has a back side but is not a counter; its back is shown after the front.`,
      );
    }
    faces.push(parseFace([front, ...rest].join("\n\n"), warnings, counter));
  }
  if (role === "counter" && !rest.length) {
    warnings.push(
      `Counter "${title}" has no <!-- .back -->; it does not turn.`,
    );
  }

  const first = faces[0];
  if (first && title && heading !== "hidden") {
    first.parts.unshift({
      kind: "block",
      heading: true,
      order: -1,
      markdown: `${isDetail ? "###" : "##"} ${title}`,
      place: heading,
      beat: 0,
    });
  }

  const view = pickOptional(attrs["view"], VIEWS, warnings, "view");
  const named = attrs["id"];
  return {
    id: named ? slugify(named) : title ? slugify(title) : "curtain",
    title,
    label: plainLabel(title),
    role,
    move,
    heading,
    clear: attrs["clear"] === "true",
    ...(view !== undefined && { view }),
    notes,
    faces,
    details: [],
  };
}

/** Parse a storyfold's body (no frontmatter) into its screens and path. */
export function parseStoryfold(body: string): StoryfoldModel {
  const warnings: string[] = [];
  const { curtain, screens, recalls } = outline(body);

  const curtainScreen = parseScreen("", curtain.lines, warnings);
  const main = screens.map((section) => {
    const screen = parseScreen(section.title, section.lines, warnings);
    screen.details = section.details.map((detail) =>
      parseScreen(detail.title, detail.lines, warnings, true),
    );
    return screen;
  });

  // Unique ids so links stay unambiguous; details are named under their parent.
  const seen = new Map<string, number>([["curtain", 1]]);
  for (const screen of main) {
    const count = seen.get(screen.id) ?? 0;
    seen.set(screen.id, count + 1);
    if (count) screen.id = `${screen.id}-${count + 1}`;
    for (const detail of screen.details) {
      detail.id = `${screen.id}--${detail.id}`;
    }
  }

  const hasCurtain = (curtainScreen.faces[0]?.parts.length ?? 0) > 0;
  const all = hasCurtain ? [curtainScreen, ...main] : main;
  const offset = hasCurtain ? 1 : 0;

  // The path: every screen once, in order, with recalls after the screen they follow.
  const path: PathEntry[] = [];
  const recallsAfter = (index: number): void => {
    for (const recall of recalls.filter((r) => r.after === index)) {
      const target = all.findIndex((s) => s.id === slugify(recall.name));
      if (target === -1) {
        warnings.push(
          `Line ${recall.line}: recall "${recall.name}" names no screen; skipped.`,
        );
      } else if (path.length) {
        path.push({ screen: target, recall: true });
      }
    }
  };
  if (hasCurtain) path.push({ screen: 0 });
  recallsAfter(-1);
  main.forEach((_, i) => {
    path.push({ screen: i + offset });
    recallsAfter(i);
  });

  // A thread or removal must name a layer somewhere in the storyfold.
  const faces = all.flatMap((screen) =>
    [screen, ...screen.details].flatMap((s) => s.faces),
  );
  const names = new Set(
    faces.flatMap((face) => face.parts.flatMap((part) => part.id ?? [])),
  );
  for (const face of faces) {
    for (const part of face.parts) {
      if (part.kind !== "thread") continue;
      const [from, to] = part.ends;
      for (const end of [from, to].filter((name) => !names.has(name))) {
        warnings.push(
          `Thread "${from}" to "${to}": "${end}" names no layer; it will not show.`,
        );
      }
    }
    for (const removal of face.removes.filter((r) => !names.has(r.name))) {
      warnings.push(
        `Remove "${removal.name}" names no layer; it does nothing.`,
      );
    }
  }

  return { screens: all, path, warnings };
}

/** The first `#` heading in a body, if any: a title for a file that states none. */
export function firstHeading(body: string): string | undefined {
  return /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
}
