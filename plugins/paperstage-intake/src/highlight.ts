/**
 * The outline's highlighting: a mirror behind the textarea shows the same
 * text, colored by what each line does. The textarea stays the input; its
 * own text is transparent once the mirror is painted.
 *
 * `highlight(value)` returns the mirror's HTML. Every piece of the visitor's
 * text is escaped; the only markup is the highlighter's own spans. A line
 * that starts a screen is a block, so it can carry a rule above it; its line
 * break sits inside it, so the mirror's text is exactly the outline's.
 */
export const HIGHLIGHT_LOGIC: string = String.raw`
const HL_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const hlEsc = (s) => s.replace(/[&<>"]/g, (c) => HL_ESCAPES[c]);
const hlSpan = (kind, s) => (s === "" ? "" : '<span class="hl-' + kind + '">' + hlEsc(s) + "</span>");
const HL_FENCE = /^ {0,3}(\x60{3,}|~{3,})/;
const HL_TOKEN = /^(\s+)|^([^\s=:"']+)(?:(=)("[^"]*"?|'[^']*'?))?|^([\s\S])/;
const HL_NAME = /^<!--(\s*)(\.[A-Za-z][\w-]*)(\s*:?)/;
// A directive's attributes: names, values in quotes, bare switches.
function hlAttrs(body) {
  let out = "";
  let rest = body;
  while (rest !== "") {
    const m = HL_TOKEN.exec(rest);
    if (m[1] !== undefined) out += m[1];
    else if (m[2] !== undefined) out += hlSpan("key", m[2]) + (m[3] ? hlSpan("punct", m[3]) + hlSpan("value", m[4]) : "");
    else out += hlSpan("punct", m[5]);
    rest = rest.slice(m[0].length);
  }
  return out;
}
// One line's words: comments and directives, which may run on to later
// lines, and inline code, whose contents are text.
function hlInline(line, st) {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (st.comment !== null) {
      const close = line.indexOf("-->", i);
      const end = close < 0 ? line.length : close;
      const body = line.slice(i, end);
      out += st.comment === "directive" ? hlAttrs(body) : hlSpan("comment", body);
      if (close < 0) return out;
      out += hlSpan("comment", "-->");
      st.comment = null;
      i = close + 3;
      continue;
    }
    const open = line.indexOf("<!--", i);
    const tick = line.indexOf("\x60", i);
    if (tick >= 0 && (open < 0 || tick < open)) {
      const run = /^\x60+/.exec(line.slice(tick))[0];
      const close = line.indexOf(run, tick + run.length);
      const stop = close < 0 ? tick + run.length : close + run.length;
      out += hlEsc(line.slice(i, stop));
      i = stop;
      continue;
    }
    if (open < 0) return out + hlEsc(line.slice(i));
    out += hlEsc(line.slice(i, open));
    const name = HL_NAME.exec(line.slice(open));
    if (name) {
      out += hlSpan("comment", "<!--" + name[1]) + hlSpan("directive", name[2]) + hlSpan("punct", name[3]);
      st.comment = "directive";
      i = open + name[0].length;
    } else {
      out += hlSpan("comment", "<!--");
      st.comment = "plain";
      i = open + 4;
    }
  }
  return out;
}
const hlHeading = (kind, marks, line, nl) =>
  '<span class="hl-' + kind + '">' + hlSpan("mark", line.slice(0, marks)) + hlEsc(line.slice(marks) + nl) + "</span>";
function highlight(value) {
  const lines = value.split("\n");
  const front = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const st = { comment: null };
  let fence = null;
  let quote = false;
  let note = false;
  let blankAbove = true;
  let out = "";
  lines.forEach((line, n) => {
    const nl = n < lines.length - 1 ? "\n" : "";
    const quoted = fence === null && st.comment === null && n > front && /^ {0,3}>/.test(line);
    if (quoted && !quote) note = /^ {0,3}>\s*note:/i.test(line);
    quote = quoted;
    if (n <= front) out += hlSpan("front", line) + nl;
    else if (fence !== null) {
      const close = HL_FENCE.exec(line);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length && line.slice(close[0].length).trim() === "") fence = null;
      out += hlEsc(line + nl);
    } else if (st.comment !== null) out += hlInline(line, st) + nl;
    else if (HL_FENCE.test(line)) {
      fence = HL_FENCE.exec(line)[1];
      out += hlEsc(line + nl);
    } else if (/^##(\s|$)/.test(line)) out += hlHeading("screen", 2, line, nl);
    else if (blankAbove && /^ {0,3}-{3,}\s*$/.test(line)) out += '<span class="hl-break">' + hlEsc(line + nl) + "</span>";
    else if (/^#(\s|$)/.test(line)) out += hlHeading("title", 1, line, nl);
    else if (/^###(\s|$)/.test(line)) out += hlHeading("detail", 3, line, nl);
    else if (quoted && note) out += hlSpan("note", line) + nl;
    else out += hlInline(line, st) + nl;
    blankAbove = line.trim() === "";
  });
  // A last empty line still has a height, as it does in the textarea.
  return out + " ";
}
`;

/**
 * Binds the mirror to the outline: painted once a frame after input, and
 * every time the outline plays (which every programmatic edit does),
 * scrolled with it. Painting in the input event itself would lay a long
 * outline out on every keystroke; while the stage directions are hidden the
 * words' own mirror is the one shown, and this one waits.
 */
export const HIGHLIGHT_SCRIPT: string = `
  const mirror = form.querySelector("[data-mirror]");
  let paintFrame = 0;
  const paint = () => {
    if (paintFrame) cancelAnimationFrame(paintFrame);
    paintFrame = 0;
    if (!mirror || wordsOn) return;
    mirror.innerHTML = highlight(text.value);
    mirror.scrollTop = text.scrollTop;
  };
  const paintSoon = () => {
    if (!paintFrame) paintFrame = requestAnimationFrame(paint);
  };
  if (mirror) {
    text.addEventListener("input", paintSoon);
    text.addEventListener("scroll", () => {
      mirror.scrollTop = text.scrollTop;
    });
    paint();
    mirror.parentElement.classList.add("is-painted");
  }
`;

/**
 * The mirror and the textarea share one cell, font, padding and wrapping, so
 * each character stands where the textarea draws its caret. Colors come from
 * the theme, so they read on light and dark alike.
 */
export const HIGHLIGHT_CSS = `
.ps-editor__code { position: relative; flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.ps-editor__code > textarea, .ps-editor__mirror { grid-area: 1 / 1; min-height: 0; margin: 0; border: 0;
  white-space: pre-wrap; overflow-wrap: break-word; word-break: normal; scrollbar-gutter: stable; }
.ps-editor__mirror { overflow: hidden; pointer-events: none; color: var(--color-text, #18132a); }
.ps-editor__code.is-painted > textarea { position: relative; color: transparent; caret-color: var(--color-text, #18132a); }
.ps-editor__code.is-painted > textarea::selection { color: transparent;
  background: color-mix(in srgb, var(--color-accent, #b8410c) 28%, transparent); }
.ps-editor__mirror .hl-screen, .ps-editor__mirror .hl-break { display: block; color: var(--color-accent, #b8410c);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--color-accent, #b8410c) 40%, transparent);
  background: color-mix(in srgb, var(--color-accent, #b8410c) 7%, transparent); }
.ps-editor__mirror .hl-title { color: var(--color-text, #18132a); text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--color-accent, #b8410c) 55%, transparent); text-underline-offset: 0.25em; }
.ps-editor__mirror .hl-detail { color: color-mix(in srgb, var(--color-accent, #b8410c) 70%, var(--color-text, #18132a)); }
.ps-editor__mirror .hl-mark { opacity: 0.6; }
.ps-editor__mirror .hl-front { color: var(--color-text-muted, #443c54); opacity: 0.75; }
.ps-editor__mirror .hl-comment, .ps-editor__mirror .hl-punct { color: var(--color-text-muted, #443c54); opacity: 0.6; }
.ps-editor__mirror .hl-directive { color: color-mix(in srgb, var(--color-accent, #b8410c) 75%, var(--color-text-muted, #443c54)); }
.ps-editor__mirror .hl-key { color: var(--color-text-muted, #443c54); }
.ps-editor__mirror .hl-value { color: color-mix(in srgb, var(--color-text, #18132a) 80%, var(--color-text-muted, #443c54)); }
.ps-editor__mirror .hl-note { color: var(--color-status-info-text, #31527c); }
`;
