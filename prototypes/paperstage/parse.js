// Paperstage parser: markdown outline -> paperstage model.
// Never throws on content. Anything it does not understand is ignored and
// reported as a warning, so a hand-written file always shows.

export const ROLES = ["claim", "context", "counter"];
export const SCREEN_MOVES = [
  "open",
  "slide-left",
  "slide-right",
  "lift",
  "turn",
  "fold",
  "stay",
];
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
];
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
];
export const SIZES = ["xs", "s", "m", "l", "xl", "full"];
/** How deep a layer stands: behind, among or in front of the others. */
export const DEPTHS = ["back", "middle", "front"];
/** Where the stage looks: down into the ground, level, or up into the sky. */
export const VIEWS = ["down", "level", "up"];
/** The edges a layer slides in from and out to. */
export const SIDES = ["left", "right", "top", "bottom"];

/** The edge a layer at an anchor slides from: its own side; centred layers rise. */
export function sideOf(place) {
  if (place.endsWith("left")) return "left";
  if (place.endsWith("right")) return "right";
  if (place === "top") return "top";
  return "bottom";
}

const DIRECTIVE = /<!--\s*\.([\w-]+)(?::\s*([\s\S]*?))?\s*-->/g;
// A value ends at its own quote, so an apostrophe may stand in double quotes.
const QUOTED = /([\w-]+)=(?:"([^"]*)"|'([^']*)')/g;

/** Parse `key="value" bare` into { key: value, bare: "true", _words: [...] }. */
export function parseAttributes(text = "") {
  const attributes = {};
  for (const [, key, double, single] of text.matchAll(QUOTED))
    attributes[key] = double ?? single;
  const words = text.replace(QUOTED, " ").trim().split(/\s+/).filter(Boolean);
  for (const word of words) attributes[word] = "true";
  attributes._words = words;
  return attributes;
}

export function slugify(text) {
  return (
    text
      .toLowerCase()
      .replace(/<[^>]+>|[*_`[\]]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "screen"
  );
}

function splitFrontmatter(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return { meta: {}, body: source };
  const meta = {};
  for (const line of match[1].split("\n")) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { meta, body: source.slice(match[0].length) };
}

/** Split body lines into curtain + `##` screens with `###` details, skipping code fences. */
function outline(body) {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const curtain = { title: "", lines: [] };
  const screens = [];
  let current = curtain;
  let parent = null;
  let fenced = false;
  const recalls = [];

  lines.forEach((line, index) => {
    if (line.startsWith("```")) fenced = !fenced;
    const recall = fenced
      ? null
      : /<!--\s*\.recall:\s*([^\s>]+)\s*-->/.exec(line);
    if (recall)
      recalls.push({
        name: recall[1],
        line: index + 1,
        after: screens.length - 1,
      });
    const heading = fenced ? null : /^(#{2,3})\s+(.*)$/.exec(line);
    if (heading && heading[1] === "##") {
      parent = {
        title: heading[2].trim(),
        lines: [],
        details: [],
        line: index + 1,
      };
      screens.push(parent);
      current = parent;
    } else if (heading && heading[1] === "###" && parent) {
      current = { title: heading[2].trim(), lines: [], line: index + 1 };
      parent.details.push(current);
    } else {
      current.lines.push(line);
    }
  });

  return { curtain, screens, recalls };
}

function extractNotes(text) {
  const notes = [];
  const lines = text.split("\n");
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^>\s*note:/i.test(lines[i])) {
      const note = [lines[i].replace(/^>\s*note:\s*/i, "")];
      while (i + 1 < lines.length && lines[i + 1].startsWith(">")) {
        note.push(lines[++i].replace(/^>\s?/, ""));
      }
      notes.push(note.join("\n").trim());
    } else {
      kept.push(lines[i]);
    }
  }
  return { text: kept.join("\n"), notes };
}

const pick = (value, allowed, fallback, warnings, what) => {
  if (value === undefined) return fallback;
  if (allowed.includes(value)) return value;
  warnings.push(
    `Unknown ${what} "${value}", using ${fallback ? `"${fallback}"` : "the default"}.`,
  );
  return fallback;
};

const beatOf = (value, warnings) => {
  if (value === undefined) return 0;
  const n = Number(value);
  if (Number.isInteger(n) && n >= 0) return n;
  warnings.push(`Beat "${value}" is not a whole number, using 0.`);
  return 0;
};

/** Split one face of a screen into ordered parts: text blocks and actors. */
function parseFace(text, context) {
  const { warnings, counter } = context;
  const parts = [];
  const removes = [];
  let settings = {
    place: "center",
    beat: 0,
    enter: undefined,
    leave: undefined,
    exit: undefined,
    from: undefined,
    keep: false,
    id: undefined,
  };
  let cursor = 0;

  const flush = (until) => {
    const markdown = text.slice(cursor, until).trim();
    if (markdown.replace(/<!--[\s\S]*?-->/g, "").trim()) {
      parts.push({
        kind: "block",
        order: counter.next++,
        markdown,
        ...settings,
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
      const target = attrs._words[0];
      if (target)
        removes.push({ name: target, beat: beatOf(attrs.beat, warnings) });
      else warnings.push("A remove without a layer name was ignored.");
      continue;
    }
    if (name === "thread") {
      // <!-- .thread: from="notes" to="team" --> draws a line between two
      // named layers; it is a layer itself, with beats, keep and an id.
      flush(match.index);
      cursor = match.index + whole.length;
      const attrs = parseAttributes(attrText);
      if (!attrs.from || !attrs.to) {
        warnings.push("A thread needs from and to; it was ignored.");
        continue;
      }
      parts.push({
        kind: "thread",
        order: counter.next++,
        id: attrs.id,
        ends: [attrs.from, attrs.to],
        // A straight thread is a line of light (a constellation); others sag like roots.
        straight: attrs.straight === "true",
        place: "center",
        beat: beatOf(attrs.beat, warnings),
        leave:
          attrs.leave === undefined ? undefined : beatOf(attrs.leave, warnings),
        keep: attrs.keep === "true",
      });
      continue;
    }
    if (name !== "place" && name !== "actor") continue;
    flush(match.index);
    cursor = match.index + whole.length;
    const attrs = parseAttributes(attrText);
    const from = pick(attrs.from, SIDES, undefined, warnings, "side");
    const keep = attrs.keep === "true";
    const place = pick(
      attrs.place ?? attrs._words.find((w) => ANCHORS.includes(w)),
      ANCHORS,
      "center",
      warnings,
      "place",
    );
    const beat = beatOf(attrs.beat, warnings);
    const leave =
      attrs.leave === undefined ? undefined : beatOf(attrs.leave, warnings);
    const enter = pick(attrs.enter, PART_MOVES, undefined, warnings, "move");
    const depth = pick(attrs.depth, DEPTHS, undefined, warnings, "depth");
    const exit = pick(attrs.exit, PART_MOVES, undefined, warnings, "move");

    if (name === "place") {
      settings = {
        place,
        beat,
        enter,
        leave,
        exit,
        from,
        keep,
        depth,
        id: attrs.id,
      };
    } else if (!attrs.src) {
      warnings.push("An actor without src was ignored.");
    } else {
      parts.push({
        kind: "actor",
        order: counter.next++,
        id: attrs.id,
        on: attrs.on,
        src: attrs.src,
        alt: attrs.alt ?? "",
        size: pick(attrs.size, SIZES, "m", warnings, "size"),
        pivot: pick(attrs.pivot, ANCHORS, undefined, warnings, "pivot"),
        place,
        beat,
        enter,
        leave,
        exit,
        from,
        keep,
        depth,
      });
    }
  }
  flush(text.length);

  const beats = Math.max(
    0,
    ...parts.map((p) => Math.max(p.beat, p.leave ?? 0)),
    ...removes.map((r) => r.beat),
  );
  return { parts, beats, removes };
}

function parseScreen(title, lines, context, isDetail = false) {
  const warnings = context.warnings;
  let text = lines.join("\n");
  let attrs = {};
  for (const match of text.matchAll(DIRECTIVE)) {
    if (match[1] === "screen") {
      attrs = { ...attrs, ...parseAttributes(match[2]) };
    }
  }

  const notesResult = extractNotes(text);
  text = notesResult.text;

  const [front, ...rest] = text.split(/<!--\s*\.back\s*-->/);
  const role = pick(attrs.role, ROLES, "claim", warnings, "role");
  const defaultMove = role === "context" ? "fold" : "open";
  const move = pick(attrs.move, SCREEN_MOVES, defaultMove, warnings, "move");
  const heading =
    attrs.heading === "hidden"
      ? "hidden"
      : pick(attrs.heading, ANCHORS, "center", warnings, "heading place");
  const counter = { next: 0 };

  const screen = {
    id: attrs.id ? slugify(attrs.id) : title ? slugify(title) : "curtain",
    title,
    label: title.replace(/[*_`]/g, "").trim(),
    role,
    move,
    heading,
    clear: attrs.clear === "true",
    // A view holds until a later screen names another.
    view: pick(attrs.view, VIEWS, undefined, warnings, "view"),
    notes: notesResult.notes,
    faces: [],
    details: [],
  };

  if (rest.length && role === "counter") {
    screen.faces.push(parseFace(front, { warnings, counter }));
    screen.faces.push(parseFace(rest.join("\n"), { warnings, counter }));
  } else {
    if (rest.length) {
      warnings.push(
        `"${title}" has a back side but is not a counter; its back is shown after the front.`,
      );
    }
    screen.faces.push(
      parseFace([front, ...rest].join("\n\n"), { warnings, counter }),
    );
  }
  if (role === "counter" && !rest.length) {
    warnings.push(
      `Counter "${title}" has no <!-- .back -->; it does not turn.`,
    );
  }

  // The heading names the whole screen: on a counter it stays through the turn.
  if (title && heading !== "hidden") {
    screen.faces[0].parts.unshift({
      kind: "block",
      heading: true,
      order: -1,
      markdown: `${isDetail ? "###" : "##"} ${title}`,
      place: heading,
      beat: 0,
    });
  }

  return screen;
}

export function parsePaperstage(source) {
  const warnings = [];
  const { meta, body } = splitFrontmatter(source);
  const { curtain, screens, recalls } = outline(body);
  const context = { warnings };

  const curtainScreen = parseScreen("", curtain.lines, context);
  const main = screens.map((s) => {
    const screen = parseScreen(s.title, s.lines, context);
    screen.details = s.details.map((d) =>
      parseScreen(d.title, d.lines, context, true),
    );
    return screen;
  });

  // Unique ids so links stay unambiguous; details are named under their parent.
  const seen = new Map([["curtain", 1]]);
  for (const screen of main) {
    const count = seen.get(screen.id) ?? 0;
    seen.set(screen.id, count + 1);
    if (count) screen.id = `${screen.id}-${count + 1}`;
    for (const detail of screen.details)
      detail.id = `${screen.id}--${detail.id}`;
  }

  const hasCurtain = curtainScreen.faces[0].parts.length > 0;
  const all = hasCurtain ? [curtainScreen, ...main] : main;
  const offset = hasCurtain ? 1 : 0;

  // The path: every screen once, in order, with recalls after the screen they follow.
  const path = [];
  const recallsAfter = (index) => {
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

  const firstHeading = /^#\s+(.*)$/m.exec(curtain.lines.join("\n"));
  return {
    meta: {
      ...meta,
      title: meta.title ?? firstHeading?.[1] ?? main[0]?.title ?? "Paperstage",
    },
    screens: all,
    path,
    warnings,
  };
}
