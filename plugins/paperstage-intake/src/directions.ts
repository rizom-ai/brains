/**
 * Stage directions hidden: the outline as words alone. A textarea cannot
 * fold lines away, so the words show in a second field of their own; the
 * outline's field keeps the whole markdown, and every change made in the
 * words is written into it with the stage directions kept where they are.
 *
 * A stage direction is a line that is a directive (`<!-- .actor … -->`,
 * `<!-- .screen … -->`, `<!-- .back -->`, which may run on over lines) or a
 * note (`> note:` and the quoted lines after it), and the frontmatter. Each run of them is hidden
 * with the blank lines after it, so the words read as they would without.
 * Plain browser JavaScript, run after OUTLINE_LOGIC (it uses `diff`), so the
 * tests run it as the page does.
 */
export const DIRECTIONS_LOGIC: string = String.raw`
// The hidden stretches of the outline, in order: each from the start of an
// direction's line to the start of the next line with words on it.
function stageChunks(text) {
  const lines = text.split("\n");
  const starts = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.length + 1;
  }
  const front = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  // The frontmatter, what the talk is called and how it is dressed, is set
  // by the editor's own controls: hidden with the stage directions.
  const hidden = lines.map((_, n) => n <= front);
  let fenced = false;
  for (let n = front + 1; n < lines.length; n += 1) {
    const line = lines[n];
    if (/^ {0,3}(\x60{3,}|~{3,})/.test(line)) fenced = !fenced;
    if (fenced || /^ {0,3}(\x60{3,}|~{3,})/.test(line)) continue;
    if (/^ {0,3}>\s*note:/i.test(line)) {
      hidden[n] = true;
      while (n + 1 < lines.length && lines[n + 1].startsWith(">")) hidden[++n] = true;
      continue;
    }
    if (!/^\s*<!--\s*\.[A-Za-z][\w-]*/.test(line)) continue;
    // One not closed before the next one opens is words still being typed.
    const opens = (k) => k > n && /^\s*<!--/.test(lines[k]);
    let last = n;
    while (last < lines.length && !opens(last) && !lines[last].includes("-->")) last += 1;
    if (last >= lines.length || opens(last)) continue;
    if (lines[last].slice(lines[last].indexOf("-->") + 3).trim() !== "") continue;
    for (let k = n; k <= last; k += 1) hidden[k] = true;
    n = last;
  }
  const chunks = [];
  for (let n = 0; n < lines.length; n += 1) {
    if (!hidden[n]) continue;
    let end = n;
    while (end + 1 < lines.length && (hidden[end + 1] || lines[end + 1] === "")) end += 1;
    const stop = end + 1 < lines.length ? starts[end + 1] : text.length;
    chunks.push({ start: starts[n], end: stop });
    n = end;
  }
  return chunks;
}
// Hidden unless this browser chose to see them.
function directionsHidden(stored) {
  return stored !== "shown";
}
// The words: the outline without its hidden stretches.
function wordsOf(text) {
  let out = "";
  let at = 0;
  for (const chunk of stageChunks(text)) {
    out += text.slice(at, chunk.start);
    at = chunk.end;
  }
  return out + text.slice(at);
}
// A place in the outline, in the words: inside a hidden stretch, where it was.
function toWords(text, at) {
  let hidden = 0;
  for (const chunk of stageChunks(text)) {
    if (chunk.start >= at) break;
    hidden += Math.min(at, chunk.end) - chunk.start;
  }
  return at - hidden;
}
// A place in the words, in the outline: past any hidden stretch it stands
// before, so what is typed there goes with the words after it.
function toFull(text, p) {
  let hidden = 0;
  for (const chunk of stageChunks(text)) {
    if (chunk.start - hidden > p) break;
    hidden += chunk.end - chunk.start;
  }
  return p + hidden;
}
// The outline once the words read "after", the caret at "caret" in them:
// the change is made to the words alone, and every hidden stretch kept
// whole, on lines of its own. Typed where words meet a hidden stretch, a
// new line goes before it, anything else after it. Words typed into an
// direction of their own become one, and hide.
function editWords(text, after, caret) {
  const before = wordsOf(text);
  if (before === after) return text;
  let tail = 0;
  const most = Math.min(before.length, after.length, after.length - caret);
  while (tail < most && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  let start = 0;
  const room = Math.min(before.length, after.length) - tail;
  while (start < room && before[start] === after[start]) start += 1;
  const end = before.length - tail;
  const typed = after.slice(start, after.length - tail);
  let out = "";
  let p = 0;
  let at = 0;
  let put = false;
  const placed = [];
  const visible = (from, to) => {
    for (let i = from; i < to; i += 1, p += 1) {
      if (!put && p === start) {
        out += typed;
        put = true;
      }
      if (p < start || p >= end) out += text[i];
    }
  };
  for (const chunk of stageChunks(text)) {
    visible(at, chunk.start);
    if (!put && p === start && typed.startsWith("\n")) {
      out += typed;
      put = true;
    }
    // Hidden stretches with no words left between them move as one, any
    // new lines left between them going before, so the words keep them.
    const joined = placed[placed.length - 1];
    const between = joined ? out.slice(joined.end) : "x";
    if (/^\n*$/.test(between)) {
      out = out.slice(0, joined.start) + between + out.slice(joined.start, joined.end);
      joined.start += between.length;
      joined.end = out.length + chunk.end - chunk.start;
    } else placed.push({ start: out.length, end: out.length + chunk.end - chunk.start });
    out += text.slice(chunk.start, chunk.end);
    at = chunk.end;
  }
  visible(at, text.length);
  if (!put) out += typed;
  // Each hidden stretch on lines of its own, from the last: one the words
  // now run on into stands before their line; one they now run on from
  // ends in a blank line, as does a note a quoted line now follows, so that
  // line is not taken into the note.
  const apart = (stretch, next) => {
    const whole = stretch.endsWith("\n") || next === "" ? stretch : stretch + "\n\n";
    const last = whole.slice(whole.lastIndexOf("\n", whole.length - 2) + 1);
    return next.startsWith(">") && last.startsWith(">") ? whole + "\n" : whole;
  };
  for (const chunk of placed.reverse()) {
    const stretch = out.slice(chunk.start, chunk.end);
    const after = out.slice(chunk.end);
    if (chunk.start > 0 && out[chunk.start - 1] !== "\n") {
      const line = out.lastIndexOf("\n", chunk.start - 1) + 1;
      const words = out.slice(line, chunk.start) + after;
      out = out.slice(0, line) + apart(stretch, words) + words;
    } else {
      // A blank line of the words' own straight after it would read as
      // its own: it goes before it.
      const lead = stretch.endsWith("\n") ? /^\n*/.exec(after)[0] : "";
      const rest = after.slice(lead.length);
      out = out.slice(0, chunk.start) + lead + apart(stretch, rest) + rest;
    }
  }
  return out;
}
`;

/** The words' own field and mirror, beside the outline's; shown while the stage directions are hidden. */
export function wordsPane(): string {
  return `<pre class="ps-editor__mirror" data-words-mirror aria-hidden="true"></pre><textarea class="ps-editor__words" data-words spellcheck="true" aria-label="Your words, the stage directions hidden"></textarea>`;
}

/** The button that hides and shows them, in the strip above the outline. */
export function directionsToggle(): string {
  return `<button type="button" class="ps-where__toggle" data-directions-toggle aria-pressed="false">Hide stage directions</button>`;
}

export const DIRECTIONS_CSS = `
.ps-editor__code > [data-words], .ps-editor__code > [data-words-mirror] { display: none; }
.ps-editor__code.is-words > [data-words], .ps-editor__code.is-words > [data-words-mirror] { display: block; }
.ps-editor__code.is-words > textarea[name="markdown"], .ps-editor__code.is-words > [data-mirror] { visibility: hidden; }
`;

/**
 * The script that hides and shows them inside the editor's own, after the
 * modes: it keeps the two fields as one outline, and the choice per browser.
 */
export const DIRECTIONS_SCRIPT: string = String.raw`
  const DIRECTIONS = "paperstage-stage-directions";
  const codeBox = form.querySelector(".ps-editor__code");
  const directionsButton = form.querySelector("[data-directions-toggle]");
  // Painted once a frame, as the outline's own mirror is.
  let wordsFrame = 0;
  const paintWords = () => {
    if (wordsFrame) cancelAnimationFrame(wordsFrame);
    wordsFrame = 0;
    if (!wordsMirror || !wordsOn) return;
    wordsMirror.innerHTML = highlight(wordsField.value);
    wordsMirror.scrollTop = wordsField.scrollTop;
  };
  // The words as the outline has them, the caret where the writer is.
  const syncWords = () => {
    if (!wordsOn) return;
    const shown = wordsOf(text.value);
    if (wordsField.value !== shown) {
      const top = wordsField.scrollTop;
      wordsField.value = shown;
      wordsField.selectionStart = wordsField.selectionEnd = toWords(text.value, caretKept);
      wordsField.scrollTop = top;
    }
    if (!wordsFrame) wordsFrame = requestAnimationFrame(paintWords);
  };
  const showWords = (on) => {
    const was = wordsOn;
    const focused = typingIn();
    wordsOn = Boolean(on && wordsField && codeBox);
    codeBox?.classList.toggle("is-words", wordsOn);
    if (directionsButton) {
      directionsButton.textContent = wordsOn ? "Show stage directions" : "Hide stage directions";
      directionsButton.setAttribute("aria-pressed", String(wordsOn));
    }
    if (was === wordsOn) return;
    if (wordsOn) {
      wordsField.value = "";
      syncWords();
    } else paint();
    if (focused) (wordsOn ? wordsField : text).focus({ preventScroll: true });
    placeCaret(caretKept);
    requestAnimationFrame(() => reveal(caretKept));
  };
  if (wordsField) {
    wordsField.addEventListener("input", () => {
      text.value = editWords(text.value, wordsField.value, wordsField.selectionStart);
      caretKept = toFull(text.value, wordsField.selectionStart);
      text.dispatchEvent(new Event("input"));
      syncWords();
    });
    wordsField.addEventListener("scroll", () => {
      if (wordsMirror) wordsMirror.scrollTop = wordsField.scrollTop;
      placeHit();
    });
    wordsField.addEventListener("focus", clearHit);
    wordsField.addEventListener("focus", () => setTimeout(typing, 300));
    wordsField.addEventListener("blur", typing);
  }
  afterPlay.push(syncWords);
  directionsButton?.addEventListener("click", () => {
    showWords(!wordsOn);
    try {
      localStorage.setItem(DIRECTIONS, wordsOn ? "hidden" : "shown");
    } catch {}
  });
  // A form sent with no outline shows the outline's own field to fill.
  form.addEventListener("invalid", () => showWords(false), true);
  // Hidden, unless this browser chose to see them.
  let chosen = null;
  try {
    chosen = localStorage.getItem(DIRECTIONS);
  } catch {}
  showWords(directionsHidden(chosen));
`;
