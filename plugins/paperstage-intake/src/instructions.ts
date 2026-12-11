/**
 * Stage instructions hidden: the outline as words alone. A textarea cannot
 * fold lines away, so the words show in a second field of their own; the
 * outline's field keeps the whole markdown, and every change made in the
 * words is written into it with the stage instructions kept where they are.
 *
 * A stage instruction is a line that is a directive (`<!-- .actor … -->`,
 * `<!-- .screen … -->`, `<!-- .back -->`, which may run on over lines) or a
 * note (`> note:` and the quoted lines after it). Each run of them is hidden
 * with the blank lines after it, so the words read as they would without.
 * Plain browser JavaScript, run after OUTLINE_LOGIC (it uses `diff`), so the
 * tests run it as the page does.
 */
export const INSTRUCTIONS_LOGIC: string = String.raw`
// The hidden stretches of the outline, in order: each from the start of an
// instruction's line to the start of the next line with words on it.
function stageChunks(text) {
  const lines = text.split("\n");
  const starts = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.length + 1;
  }
  const front = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const hidden = lines.map(() => false);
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
    let last = n;
    while (last < lines.length && !lines[last].includes("-->")) last += 1;
    if (last >= lines.length) continue;
    if (lines[last].slice(lines[last].indexOf("-->") + 3).trim() !== "") continue;
    for (let k = n; k <= last; k += 1) hidden[k] = true;
    n = last;
  }
  const chunks = [];
  for (let n = 0; n < lines.length; n += 1) {
    if (!hidden[n]) continue;
    let end = n;
    while (end + 1 < lines.length && (hidden[end + 1] || lines[end + 1].trim() === "")) end += 1;
    const stop = end + 1 < lines.length ? starts[end + 1] : text.length;
    chunks.push({ start: starts[n], end: stop });
    n = end;
  }
  return chunks;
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
// instruction of their own become one, and hide.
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
    placed.push({ start: out.length, end: out.length + chunk.end - chunk.start });
    out += text.slice(chunk.start, chunk.end);
    at = chunk.end;
  }
  visible(at, text.length);
  if (!put) out += typed;
  // Each hidden stretch on lines of its own, from the last: one the words
  // now run on into stands before their line; one they now run on from
  // ends in a blank line.
  for (const chunk of placed.reverse()) {
    if (chunk.end < out.length && out[chunk.end - 1] !== "\n") {
      out = out.slice(0, chunk.end) + "\n\n" + out.slice(chunk.end);
      chunk.end += 2;
    }
    if (chunk.start > 0 && out[chunk.start - 1] !== "\n") {
      const line = out.lastIndexOf("\n", chunk.start - 1) + 1;
      const moved = out.slice(chunk.start, chunk.end);
      const ends = moved.endsWith("\n") ? moved : moved + "\n\n";
      out = out.slice(0, line) + ends + out.slice(line, chunk.start) + out.slice(chunk.end);
    }
  }
  return out;
}
`;

/** The words' own field and mirror, beside the outline's; shown while the stage instructions are hidden. */
export function wordsPane(): string {
  return `<pre class="ps-editor__mirror" data-words-mirror aria-hidden="true"></pre><textarea class="ps-editor__words" data-words spellcheck="true" aria-label="Your words, the stage instructions hidden"></textarea>`;
}

/** The button that hides and shows them, in the strip above the outline. */
export function instructionsToggle(): string {
  return `<button type="button" class="ps-where__toggle" data-instructions-toggle aria-pressed="false">Hide stage instructions</button>`;
}

export const INSTRUCTIONS_CSS = `
.ps-editor__code > [data-words], .ps-editor__code > [data-words-mirror] { display: none; }
.ps-editor__code.is-words > [data-words], .ps-editor__code.is-words > [data-words-mirror] { display: block; }
.ps-editor__code.is-words > textarea[name="markdown"], .ps-editor__code.is-words > [data-mirror] { visibility: hidden; }
`;

/**
 * The script that hides and shows them inside the editor's own, after the
 * modes: it keeps the two fields as one outline, and the choice per browser.
 */
export const INSTRUCTIONS_SCRIPT: string = String.raw`
  const INSTRUCTIONS = "paperstage-stage-instructions";
  const codeBox = form.querySelector(".ps-editor__code");
  const instructionsButton = form.querySelector("[data-instructions-toggle]");
  const paintWords = () => {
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
    paintWords();
  };
  const showWords = (on) => {
    const was = wordsOn;
    const focused = typingIn();
    wordsOn = Boolean(on && wordsField && codeBox);
    codeBox?.classList.toggle("is-words", wordsOn);
    if (instructionsButton) {
      instructionsButton.textContent = wordsOn ? "Show stage instructions" : "Hide stage instructions";
      instructionsButton.setAttribute("aria-pressed", String(wordsOn));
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
  instructionsButton?.addEventListener("click", () => {
    showWords(!wordsOn);
    try {
      localStorage.setItem(INSTRUCTIONS, wordsOn ? "hidden" : "shown");
    } catch {}
  });
  // A form sent with no outline shows the outline's own field to fill.
  form.addEventListener("invalid", () => showWords(false), true);
  try {
    showWords(localStorage.getItem(INSTRUCTIONS) === "hidden");
  } catch {}
`;
