import type { FormDefinition, FormRenderOptions } from "@brains/forms";
import {
  CUTOUT_SETS,
  FLAT_INK_LOGIC,
  PAPERSTAGE_PAPERS,
  PAPERSTAGE_POSTER_CSS,
  STAGE_FONTS,
  paperstageLiveScript,
  paperstageScript,
  STRIP_DEPTHS,
  USE_BEACON_SCRIPT,
  type StripDepth,
} from "@brains/paperstage-format";
import { escapeHtml } from "@brains/utils/string-utils";
import { CONSENT_NOTICE } from "./access";
import { DRAWN_PATH } from "./draw";
import {
  INSPECTOR_CSS,
  INSPECTOR_SCRIPT,
  OUTLINE_LOGIC,
  inspectorPanel,
} from "./inspector";
import { DRAFT_LOGIC, LENGTH_LOGIC } from "./draft";
import { OWN_WORDS_LOGIC } from "./own-words";
import { HIGHLIGHT_CSS, HIGHLIGHT_LOGIC, HIGHLIGHT_SCRIPT } from "./highlight";
import {
  DIRECTIONS_CSS,
  DIRECTIONS_LOGIC,
  DIRECTIONS_SCRIPT,
  wordsPane,
} from "./directions";
import { ONSTAGE_CSS, ONSTAGE_SCRIPT, onStageStrip } from "./onstage";
import { SCREEN_CSS, SCREEN_SCRIPT, screenPanel } from "./screen";
import {
  FAMILY_NAMES,
  STAGE_GROUPS,
  stageLabel,
  barExtras,
  menuSheet,
  modeSwitch,
  sheetClose,
  stageHead,
  stageInfo,
  whereStrip,
} from "./modes";
import { MODES_CSS } from "./modes-style";
import { MODES_SCRIPT } from "./modes-script";
import { PLAY_CSS, PLAY_SCRIPT, playButton, playOverlay } from "./play";
import { DIRECT_SCRIPT, directingTools } from "./directing";
import { DIRECTING_CSS } from "./directing-style";
import { STAGE_TOOLS } from "./stage-tools";
import { START_CSS, intentionCards } from "./starters";
import { PASTE_LIFETIME_DAYS } from "./state";
import { REDRAW_CSS, REDRAW_LOGIC, REDRAW_SCRIPT } from "./redraw-card";
import {
  IMPORT_CSS,
  SHEET_LOGIC,
  importOffer,
  importSheet,
  tidySheet,
  importWayIn,
} from "./import";
import { WAIT_LOGIC } from "./waiting";
import { ADD_CSS, ADD_SCRIPT, addSheet } from "./shelves";
import {
  PLACING_CSS,
  PLACING_LOGIC,
  PLACING_SCRIPT,
  placingHandles,
} from "./placing";
import {
  PAPER_CSS,
  PRIVACY_LINK,
  TUTORIAL_PATH,
  barCrumb,
  paperBar,
} from "./paper";
import { scriptSrc } from "./scripts";
import { DRAW_FIELDS, DRAWING_LOGIC } from "./editor-drawing";
import { MAKING_LOGIC } from "./editor-making";
import { STARTER_LOGIC, WRITING_LOGIC } from "./editor-writing";
import { PASTE_MAX_LENGTH, PASTE_PAGE_PATH, idOf } from "./state";

/**
 * The editor's script: plays the outline beside it as it is written. Pasted
 * paperstages show the drawn cut-outs and no other pictures, as their own
 * page does; the drawer puts a piece on the screen being written.
 */
export const EDITOR_SCRIPT: string = `(() => {
  const form = document.querySelector(".ps-editor__frame");
  const live = window.PaperstageLive;
  if (!form || !live) return;
${OUTLINE_LOGIC}
${WAIT_LOGIC}
${PLACING_LOGIC}
${DIRECTIONS_LOGIC}
${HIGHLIGHT_LOGIC}
  const text = form.querySelector('textarea[name="markdown"]');
  // The words alone, in a field of their own while the stage directions
  // are hidden; the outline's field keeps all of it.
  const wordsField = form.querySelector("[data-words]");
  const wordsMirror = form.querySelector("[data-words-mirror]");
  let wordsOn = false;
  const typingIn = () => document.activeElement === text || (wordsOn && document.activeElement === wordsField);
${SHEET_LOGIC}${DRAFT_LOGIC}${OWN_WORDS_LOGIC}${LENGTH_LOGIC}
  // How long the outline is, beside it, once that is near the limit.
  const lengthCount = form.querySelector("[data-length-count]");
  const countLength = () => {
    if (!lengthCount) return;
    const { over, say } = lengthSay(text.value.length);
    lengthCount.textContent = say;
    lengthCount.hidden = !say;
    lengthCount.classList.toggle("is-over", over);
  };
  // What was made, opened or loaded to edit: the outline differs from it
  // once there is work to keep. The draft is kept only once the editor has
  // settled what it opens with.
  let baseline = "";
  let keepReady = false;
  let leaving = false;
  // What was last sent to be made, and the token it went with: the server
  // takes that token for that outline alone, however often it is sent.
  let sent = null;
  const sentAsItIs = () => (sent !== null && sent.markdown === text.value ? { sent: sent.token } : {});
  const keptDraftNow = () => keptDraftKey(form.dataset.edit ?? "");
  const draftState = (message) => {
    for (const node of form.querySelectorAll('[data-draft-state]')) if(node.textContent!==message)node.textContent=message;
  };
  // Page-local milestones only. A restored draft or untouched example is not
  // a change. No outline, talk key or visitor identifier leaves the page.
  let changedHere = false;
  let edited = false;
  // Whose words the outline holds, and the visitor's own to put back. What
  // the page was drawn with is an outline the visitor sent before.
  const words = ownWords();
  words.typed(text.value);
  // What runs once the visitor's own to put back are others than before.
  const afterKeeping = [];
  // The visitor changed the outline, by hand or with one of the tools.
  const changed = () => {
    edited = true;
    words.typed(text.value);
  };
  // Another outline in the place of the one that stands: the visitor's own
  // are kept first. Nothing to start from takes the place of words.
  const putOutline = (outline, step) => {
    if (!words.can(step)) return false;
    words.keep(text.value);
    text.value = outline;
    words.step(step);
    afterKeeping.forEach((run) => run());
    return true;
  };
  const milestone = (kind) => document.dispatchEvent(new CustomEvent('paperstage:use', {detail:{kind}}));
  const noteChange = () => {
    if (changedHere || form.dataset.edit || editing || !edited || !unsaved(text.value, baseline)) return;
    changedHere = true;
    milestone('first-change');
  };
  // Once Make or Save is on its way, the draft stays as it was kept then.
  const keepDraft = () => {
    if (!keepReady || leaving) return;
    noteChange();
    const store = (more) =>
      localStorage.setItem(keptDraftNow(), JSON.stringify(draftToKeep(text.value, form.dataset.edit ?? "", Date.now(), { whose: words.whose, ...sentAsItIs(), ...more })));
    try {
      if (unsaved(text.value, baseline))
        try {
          store({ mine: words.kept });
        } catch {
          // No room for all of it: the outline itself comes first.
          store({});
        }
      else localStorage.removeItem(keptDraftNow());
      draftState(unsaved(text.value,baseline) ? 'Draft saved on this device' : '');
    } catch {
      // Private browsing, or a full browser: writing goes on, and says so.
      draftState('Draft not saved');
    }
  };
  const forgetDraft = () => {
    try {
      localStorage.removeItem(keptDraftNow());
    } catch {}
  };
  const keptDraft = () => {
    try {
      return keptDraftFor(JSON.parse(localStorage.getItem(keptDraftNow()) ?? "null"), form.dataset.edit ?? "", Date.now());
    } catch {
      return null;
    }
  };
  window.addEventListener("pagehide", keepDraft);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") keepDraft();
  });
  window.addEventListener("beforeunload", (event) => {
    if (leaving || !keepReady || !unsaved(text.value, baseline)) return;
    event.preventDefault();
    event.returnValue = "";
  });
  // A draft brought back says so, with a way to start over.
  const draftBack = form.querySelector("[data-draft-back]");
  const bringBack = (draft) => {
    if (text.value !== draft.markdown) {
      putOutline(draft.markdown, "bring");
      if (draftBack) draftBack.hidden = false;
      const copy = form.querySelector("[data-example-copy]");
      if (copy) copy.hidden = true;
    }
    words.restore(draft);
    afterKeeping.forEach((run) => run());
  };
  draftBack?.querySelector("[data-draft-fresh]")?.addEventListener("click", () => {
    forgetDraft();
    leaving = true;
    location.reload();
  });
${HIGHLIGHT_SCRIPT}  const stage = form.querySelector("[data-paperstage-preview]");
  const ACTOR = /<!--\\s*\\.actor\\b[\\s\\S]*?-->/g;
  const PIECES = ${JSON.stringify(CUTOUT_SETS.flatMap((set) => set.pieces.map((piece) => piece.id)))};
  // The brain's own pieces, by image id, once its sets are read.
  const served = {};
  // Which family each picture is in and its drawings in the others, by image id.
  const families = {};
  // What runs once this browser may draw; a redraw that waited for it.
  const onVerified = [];
  let pendingRedraw = null;
${FLAT_INK_LOGIC}
${REDRAW_LOGIC}
  const DRAWN = /^drawn-[a-f0-9]{12,32}$/;
  const piece = (actor) => {
    const src = /\\bsrc="([^"]+)"/.exec(actor);
    if (src !== null && DRAWN.test(src[1])) served[src[1]] = "${DRAWN_PATH}/" + src[1] + ".webp";
    return src !== null && (PIECES.includes(src[1]) || Object.hasOwn(served, src[1]));
  };
  const inks = (look) => (familyOf(look) === "flat" ? "flat" : look === "riso" || look === "theatre" || ONE_INK.includes(look) ? look : "night");
  const url = (look, id) => "${PASTE_PAGE_PATH}/cutouts/" + inks(look) + "/" + id + ".svg";
  const stageImages = (look) => picturesFor(look, PIECES, served, families, url);
  // Each address on stage, by the picture it shows, for picking one there.
  let shownIds = new Map();
  const drawer = form.querySelector("[data-pictures]");
  const toggle = form.querySelector("[data-pictures-toggle]");
  const pick = form.querySelector("[data-stage-pick]");
  const FONTS = ${JSON.stringify(STAGE_FONTS)};
  const FRONT = /^---\\n([\\s\\S]*?)\\n---(?:\\n|$)/;
  const named = () => {
    const front = FRONT.exec(text.value);
    const line = front && /^stage:\\s*["']?([a-z][a-z0-9-]*)/m.exec(front[1]);
    return line ? line[1] : "paper";
  };
  const dress = (stage) => {
    const href = FONTS[stage];
    if (!href || document.querySelector('link[href="' + href + '"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.append(link);
  };
  // Writes one frontmatter field, adding the frontmatter if there is none;
  // an empty value takes the field out.
  const setField = (key, value) => {
    const front = FRONT.exec(text.value);
    const line = new RegExp("^" + key + ":.*$", "m");
    if (value === "") {
      if (front && line.test(front[1])) {
        const head = front[1].replace(new RegExp("\\n?^" + key + ":.*$", "m"), "");
        text.value = "---\\n" + head + "\\n---\\n" + text.value.slice(front[0].length);
      }
      return;
    }
    if (!front) text.value = "---\\n" + key + ": " + value + "\\n---\\n\\n" + text.value;
    else {
      const head = line.test(front[1])
        ? front[1].replace(line, key + ": " + value)
        : front[1] + "\\n" + key + ": " + value;
      text.value = "---\\n" + head + "\\n---\\n" + text.value.slice(front[0].length);
    }
  };
  const choose = (stage) => setField("stage", stage);
  const paperPick = form.querySelector("[data-paper-pick]");
  const namedPaper = () => {
    const front = FRONT.exec(text.value);
    const line = front && /^paper:\\s*["']?([a-z][a-z0-9-]*)/m.exec(front[1]);
    return line ? line[1] : "";
  };
  let timer = 0;
  let playing = false;
  // What runs once the stage has played the outline again.
  const afterPlay = [];
  // A background render replaces the player and its layers. Hold it while
  // a gesture or editor still refers to those objects. A committed edit
  // already renders the latest artwork; only cancellation needs a catch-up.
  let previewPending = false;
  const refreshPreview = () => {
    if (gesture || tying || inlineField || cues.open) {
      previewPending = true;
      return;
    }
    play();
  };
  afterPlay.push(() => { previewPending = false; });
  const resumePreview = () => {
    // Let the synchronous commit (or a handoff to the dialog) finish first.
    if (previewPending) queueMicrotask(() => {
      if (previewPending) refreshPreview();
    });
  };
  // The outline as it plays, and the pictures it may show, each in the
  // stage's family where it has a drawing in it.
  const draft = () => {
    const look = named();
    const images = stageImages(look);
    return {
      text: text.value.replace(ACTOR, (actor) => (piece(actor) ? actor : "")),
      options: { images, inked: ONE_INK.includes(look) },
    };
  };
  const play = () => {
    paint();
    // A delayed edit or newly loaded artwork must not mount a second
    // player over Play. Closing it always renders the latest outline.
    if (playing) return keepDraft();
    const look = named();
    if (pick && [...pick.options].some((o) => o.value === look)) pick.value = look;
    const paper = namedPaper();
    if (paperPick && [...paperPick.options].some((o) => o.value === paper)) paperPick.value = paper;
    dress(look);
    drawer?.querySelectorAll("img[data-src]").forEach((img) => {
      const next = url(look, img.dataset.src);
      if (img.getAttribute("src") !== next) img.setAttribute("src", next);
    });
    try {
      const drafted = draft();
      shownIds = new Map(Object.entries(drafted.options.images).map(([id, address]) => [address, id]));
      live.render(stage, drafted.text, drafted.options);
      inkFlat(stage);
      form.classList.remove("is-broken");
      afterPlay.forEach((run) => run());
    } catch (error) {
      form.classList.add("is-broken");
      console.warn("Paperstage: the preview could not be shown.", error);
    }
    keepDraft();
    countLength();
  };
  const effects = form.querySelector("[data-effects]");
  const effectsToggle = form.querySelector("[data-effects-toggle]");
  // How it looks stands in the bar on a wide screen, and
  // opens as a panel of its own on a phone: it is shown by a class, not hidden.
  const looks = form.querySelector("[data-look]");
  const looksToggle = form.querySelector("[data-look-toggle]");
  const writer = form.querySelector("[data-writer]");
  const writerToggle = form.querySelector("[data-writer-toggle]");
  const drawers = [
    [writerToggle, writer],
    [toggle, drawer],
    [effectsToggle, effects],
    [looksToggle, looks],
  ].filter(([button, panel]) => button && panel);
  const shown = (panel) => (panel === looks ? panel.classList.contains("is-open") : !panel.hidden);
  const show = (panel, on) => {
    if (panel === looks) panel.classList.toggle("is-open", on);
    else panel.hidden = !on;
  };
  for (const [button, panel] of drawers) {
    button.addEventListener("click", () => {
      const open = !shown(panel);
      for (const [other, otherPanel] of drawers) {
        show(otherPanel, false);
        other.setAttribute("aria-expanded", "false");
      }
      show(panel, open);
      button.setAttribute("aria-expanded", String(open));
    });
  }
  // A phone's keyboard covers the page rather than shrinking it: the editor
  // fits itself to what stays visible, so its tools stand just above the keys.
  const editor = form.closest(".ps-editor");
  const viewport = window.visualViewport;
  if (editor && viewport) {
    const fit = () => {
      editor.style.setProperty("--ps-editor-h", viewport.height + "px");
      editor.style.setProperty("--ps-editor-top", viewport.offsetTop + "px");
    };
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    fit();
  }
  // A phone shows the stage as a miniature of its 16:9 self: played at a
  // fixed landscape size and scaled to the strip, which the script measures.
  const watch = form.querySelector(".ps-editor__watch");
  if (watch && window.ResizeObserver) {
    new ResizeObserver(() => {
      watch.style.setProperty("--ps-preview-scale", String(watch.clientWidth / 640));
      if (stage.querySelector('.ps-thread')) window.paperstage?.routeThreads();
    }).observe(watch);
  }
  // One change to the outline, made as typing is, so the browser's undo
  // takes it back; it keeps the writer's place and plays the outline. A
  // touch screen gets the change without the keyboard coming up.
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  // Where the writer is in the outline. A touch screen's browser may move an
  // unfocused field's caret on its own, so the editor keeps it as well.
  let caretKept = 0;
  const here = () =>
    document.activeElement === text ? text.selectionStart
      : wordsOn && document.activeElement === wordsField ? toFull(text.value, wordsField.selectionStart)
      : caretKept;
  const placeCaret = (at) => {
    text.selectionStart = text.selectionEnd = at;
    caretKept = at;
    if (wordsOn) wordsField.selectionStart = wordsField.selectionEnd = toWords(text.value, at);
  };
  document.addEventListener("selectionchange", () => {
    if (document.activeElement === text) caretKept = text.selectionStart;
    else if (wordsOn && document.activeElement === wordsField) caretKept = toFull(text.value, wordsField.selectionStart);
  });
  const edit = (start, end, value, caret) => {
    const top = text.scrollTop;
    const expected = text.value.slice(0, start) + value + text.value.slice(end);
    let done = false;
    if (!coarse && !wordsOn && typeof document.execCommand === "function") {
      text.focus({ preventScroll: true });
      text.setSelectionRange(start, end);
      if (value === "") document.execCommand("delete");
      else document.execCommand("insertText", false, value);
      done = text.value === expected;
    }
    if (!done) text.value = expected;
    placeCaret(caret);
    text.scrollTop = top;
    changed();
    // Typed in, the change asked to play again soon: it plays now, once.
    clearTimeout(timer);
    play();
  };
  // Writes the outline as a whole, changing only what differs.
  const rewrite = (value, caret) => {
    const change = diff(text.value, value);
    edit(change.start, change.end, change.text, caret);
  };
  // Puts a block on its own lines after the line the caret is on, or after
  // the screen's settings when the caret is on its heading. A picture leaves
  // with a Plain screen.
  const insert = (given) => {
    const block = newPicture(text.value, here(), given);
    const end = pictureSpot(text.value, here());
    const rest = text.value.slice(end);
    const line = "\\n\\n" + block + (rest.startsWith("\\n") ? "" : "\\n");
    edit(end, end, line, end + 2 + block.length);
  };
${DRAW_FIELDS}
${MAKING_LOGIC}
${DRAWING_LOGIC}
${ADD_SCRIPT}
${WRITING_LOGIC}
${STARTER_LOGIC}
  writeAsk?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    askWrite();
  });
  pick?.addEventListener("change", () => {
    choose(pick.value);
    play();
  });
  paperPick?.addEventListener("change", () => {
    setField("paper", paperPick.value);
    changed();
    play();
  });
  text.addEventListener("input", () => {
    changed();
    draftState('Saving draft…');
    if (draftBack) draftBack.hidden = true;
    countLength();
    // A long outline plays after a longer pause, so typing stays quick.
    clearTimeout(timer);
    timer = setTimeout(refreshPreview, playDelay(text.value.length));
  });
${INSPECTOR_SCRIPT}
${ONSTAGE_SCRIPT}
${SCREEN_SCRIPT}
${MODES_SCRIPT}
${PLAY_SCRIPT}
${PLACING_SCRIPT}
${DIRECT_SCRIPT}
${STAGE_TOOLS}
${DIRECTIONS_SCRIPT}
${REDRAW_SCRIPT}
  // A new talk's draft from before a reload, or from before Back and
  // Forward, comes back over the start screen. An edit's comes with its load.
  if (!askedEdit) {
    const kept = keptDraft();
    const from = new URLSearchParams(location.search).get("from");
    if (kept !== null && !from) {
      const token = form.querySelector('input[name="token"]');
      // Sent before, and never answered: it goes again as it went. A page
      // drawn with an outline and no token was told that token is no use.
      if (kept.sent && token && !token.value && text.value.trim() === "") {
        token.value = kept.sent;
        sent = { token: kept.sent, markdown: kept.markdown };
      }
      bringBack(kept);
    }
    // An outline the browser put back itself, on Back and Forward, is not
    // covered by the start screen either.
    const settle = () => {
      if (words.whose === "empty") words.typed(text.value);
      if (!from && text.value.trim() && starter && !starter.hidden) closeStarter();
    };
    settle();
    window.addEventListener("pageshow", settle);
    keepReady = true;
  }
  form.classList.add("is-live");
  play();
})();
`;

const EDITOR_CSS = `${PAPERSTAGE_POSTER_CSS}${IMPORT_CSS}${INSPECTOR_CSS}${ONSTAGE_CSS}${SCREEN_CSS}${HIGHLIGHT_CSS}${DIRECTIONS_CSS}${REDRAW_CSS}
.ps-editor { position: fixed; inset: 0; z-index: 100; display: block; }
html:has(.ps-editor), body:has(.ps-editor) { overflow: hidden; }
.ps-editor * { box-sizing: border-box; }
.ps-editor__frame { height: 100%; display: grid; margin: 0;
  grid-template: "bar bar" auto "notice notice" auto "pictures pictures" auto "write watch" 1fr "write layers" auto / minmax(18rem, 2fr) 3fr; }
.ps-editor__how { font-size: inherit; font-weight: 500; letter-spacing: 0; text-transform: none; }
.ps-editor__how code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.8rem;
  padding: 0.05rem 0.3rem; background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__tools, .ps-editor__looks { display: contents; }
.ps-editor__look-toggle { display: none; }
.ps-editor__toggle { cursor: pointer; padding: 0.45rem 0.8rem; border: 2px solid currentColor;
  background: transparent; color: var(--color-text, #18132a); font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__pictures { grid-area: pictures; display: flex; gap: 0.6rem; overflow-x: auto; align-items: center;
  padding: 0.6rem clamp(1rem, 2.5vw, 1.75rem); border-bottom: 2px solid var(--color-text, #18132a); }
.ps-editor__pictures[hidden] { display: none; }
.ps-editor__set { font-size: 0.75rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--color-text-muted, #443c54); margin-right: 0.4rem; }
.ps-editor__group { display: flex; gap: 0.6rem; align-items: center; }
.ps-editor__draw { flex: none; display: flex; gap: 0.4rem; align-items: center; }
.ps-editor__draw select { flex: none; }
.ps-editor__draw button:disabled { opacity: 0.5; cursor: progress; }
/* Drawing is free with an email: the ask stands beside the draw box. */
.ps-editor__access { flex: none; display: flex; flex-direction: column; gap: 0.4rem; max-width: 26rem; }
.ps-editor__access[hidden] { display: none; }
.ps-editor__access-title { margin: 0; font-weight: 700; font-size: 0.9rem; }
.ps-editor__access-ask { display: flex; gap: 0.4rem; }
.ps-editor__access-ask input { flex: 1; min-width: 0; }
.ps-editor__access-ask button:disabled { opacity: 0.5; cursor: progress; }
.ps-editor__access-note { margin: 0; font-size: 0.75rem; color: var(--color-text-muted, #443c54); }
.ps-editor__access-note a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.ps-editor__access-note label { white-space: nowrap; margin-left: 0.3rem; }
.ps-editor__access .ps-editor__said { max-width: none; margin: 0; }
.ps-editor__said { max-width: 14rem; font-size: 0.8rem; color: var(--color-text-muted, #443c54); }
.ps-editor__said:empty { display: none; }
.ps-editor__writer textarea { resize: vertical; }
.ps-editor__writer button:disabled { opacity: 0.5; cursor: progress; }
.ps-editor__writer [hidden] { display: none; }
.ps-editor__writer .ps-editor__said { max-width: 22rem; }
.ps-editor__group[hidden] { display: none; }
.ps-editor__piece { flex: none; display: flex; flex-direction: column; align-items: center; gap: 0.25rem; cursor: pointer;
  width: 5.5rem; padding: 0.4rem; border: 2px solid transparent; background: var(--color-bg-muted, #ebe2cb);
  color: inherit; font: 500 0.8rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__piece:hover, .ps-editor__piece:focus-visible { border-color: var(--color-accent, #b8410c); }
.ps-editor__name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-align: center; }
.ps-editor__piece img { width: 100%; height: 3.2rem; object-fit: contain; }
.ps-editor__look { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem;
  color: var(--color-text-muted, #443c54); }
.ps-editor__look select { font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); padding: 0.45rem 0.6rem;
  border: 2px solid currentColor; background: transparent; color: var(--color-text, #18132a); cursor: pointer; }
.ps-editor__notice { grid-area: notice; margin: 0; padding: 0.7rem clamp(1rem, 2.5vw, 1.75rem);
  border-bottom: 2px solid var(--color-error, #8f2f2f); background: var(--color-bg-subtle, #faf4e6); }
.ps-editor__write { grid-area: write; display: flex; flex-direction: column; min-height: 0;
  border-right: 2px solid var(--color-text, #18132a); }
.ps-editor__label { padding: 0.6rem clamp(1rem, 2.5vw, 1.75rem) 0; font-size: 0.75rem;
  font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted, #443c54); }
.ps-editor__write textarea, .ps-editor__mirror { width: 100%; resize: none; border: 0; outline: 0;
  padding: 0.75rem clamp(1rem, 2.5vw, 1.75rem) 2rem; background: transparent; color: inherit;
  font: 400 0.95rem/1.65 var(--font-mono, ui-monospace, monospace); tab-size: 2;
  font-variant-ligatures: none; }
.ps-editor__write:focus-within .ps-editor__label { color: var(--color-accent, #b8410c); }
.ps-editor__write textarea:focus-visible { outline: 2px solid var(--color-accent, #b8410c); outline-offset: -3px; }
.ps-editor__count { margin-left: 0.6rem; font-variant-numeric: tabular-nums; letter-spacing: 0; text-transform: none; font-weight: 500; }
.ps-editor__count[hidden] { display: none; }
.ps-editor__count.is-over { color: var(--color-error, #8f2f2f); font-weight: 700; }
.ps-editor__watch { grid-area: watch; position: relative; min-height: 0; min-width: 0; }
.ps-editor__stage { position: absolute; inset: 0; contain: strict; overflow: hidden; }
.ps-editor__fallback { margin: 0; padding: 2rem; color: var(--color-text-muted, #443c54); }
.ps-editor__frame.is-live .ps-editor__fallback { display: none; }
.ps-editor__frame.is-broken .ps-editor__stage { opacity: 0.35; }
.ps-editor__trap { position: absolute; left: -10000px; }
/* The starter: a page of its own over the empty editor, under the site's
   bar, until the visitor picks how to begin. Without the script there is
   nothing to pick, so it shows only once live. */
.ps-editor__starter { display: none; }
.ps-editor__frame.is-live .ps-editor__starter:not([hidden]) { position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column;
  overflow-y: auto; background: var(--color-bg, #f4ede0); }
.ps-editor__starter .ps-bar { flex: none; }
.ps-editor__starter-sheet { box-sizing: border-box; width: min(100%, 52rem); margin: 0 auto;
  padding: clamp(1.4rem, 6vh, 3.5rem) clamp(1.1rem, 4vw, 2.5rem) calc(2rem + env(safe-area-inset-bottom)); }
.ps-editor__starter-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.ps-editor__starter-title { margin: 0; font: 700 clamp(1.6rem, 4.5vw, 2.6rem)/1.1 var(--ps-serif); letter-spacing: -0.015em; }
.ps-editor__starter-intro { margin: 0 0 1.5rem; color: var(--ps-soft); line-height: 1.5; }
.ps-editor__starter-prompt { display: block; margin-bottom: 0.6rem; }
.ps-editor__copy { grid-area: notice; margin: 0; padding: 0.65rem clamp(1rem, 2.5vw, 1.75rem); border-bottom: 1px solid var(--ps-line); color: var(--ps-soft); font-size: 0.9rem; }
.ps-editor__copy[hidden] { display: none; }
.ps-editor__starter-ask { display: flex; gap: 0.75rem; align-items: stretch; }
.ps-editor__starter-ask textarea { flex: 1; min-width: 0; resize: none; font-size: 1.05rem; }
.ps-editor__starter-ask .ps-btn--big { width: auto; height: auto; min-height: 3rem; padding: 0 1.4rem; }
.ps-editor__starter-said { min-height: 1.3em; margin: 0.5rem 0 0; font-size: 0.9rem; color: var(--ps-soft); }
.ps-editor__starter-or { display: none; margin: 1.4rem 0 0.75rem; }
.ps-editor__starter.has-samples .ps-editor__starter-or { display: block; }
.ps-editor__samples { --thumb: 238; display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, calc(var(--thumb) * 1px + 2px));
  justify-content: space-between; }
.ps-editor__sample { padding: 0; text-align: left; cursor: pointer; font: inherit; }
.ps-editor__sample:hover, .ps-editor__sample:focus-visible { outline: none; border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-editor__sample:disabled { cursor: progress; opacity: 0.6; }
.ps-editor__thumb { position: relative; display: block; overflow: hidden;
  width: calc(var(--thumb) * 1px); height: calc(var(--thumb) * 0.625px); background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__thumb iframe { position: absolute; inset: 0 auto auto 0; width: 1280px; height: 800px; border: 0;
  transform: scale(calc(var(--thumb) / 1280)); transform-origin: 0 0; pointer-events: none; }
.ps-editor__sample .ps-card__cap { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ps-editor__starter-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.8rem 1.4rem; margin-top: 1.4rem; }
@media (max-width: 700px) {
  .ps-editor__starter-ask { flex-direction: column; }
  .ps-editor__starter-ask textarea { font-size: 1rem; min-height: 5.25rem; }
  .ps-editor__starter-ask .ps-btn--big { width: 100%; }
  /* Two samples side by side, as wide as the screen allows. */
  .ps-editor__samples { --thumb: 166; gap: 0.6rem; grid-template-columns: repeat(2, calc(var(--thumb) * 1px + 2px)); }
}
${MODES_CSS}${PLAY_CSS}${ADD_CSS}${PLACING_CSS}${PAPER_CSS}${START_CSS}${DIRECTING_CSS}`;

/**
 * The starter over an empty outline: writing one's own is visible up front,
 * beside importing a deck, asking for a first draft, and the published samples.
 */
function starter(): string {
  return `<section class="ps-editor__starter" data-starter role="dialog" aria-modal="true" aria-labelledby="ps-editor-starter-title">${paperBar({ primary: false })}<div class="ps-editor__starter-sheet"><div class="ps-editor__starter-head"><h2 class="ps-editor__starter-title" id="ps-editor-starter-title">Make a talk, your way</h2><button type="button" class="ps-btn ps-btn--secondary ps-editor__starter-own" data-starter-own>Write it myself →</button></div><p class="ps-editor__starter-intro">Pick a short illustrated talk to make your own. Drag pictures on stage to move them.</p>${intentionCards()}<label class="ps-label ps-editor__starter-prompt" for="ps-starter-prompt">Ask for a first draft</label><div class="ps-editor__starter-ask"><textarea class="ps-field" data-starter-ask id="ps-starter-prompt" rows="2" maxlength="600" placeholder="A lesson on why the sky is dark" aria-label="Your talk in a sentence or two"></textarea><button type="button" class="ps-btn ps-btn--primary ps-btn--big" data-starter-write>Write it for me</button></div>${importWayIn()}<p class="ps-editor__starter-said" data-starter-status aria-live="polite"></p><h3 class="ps-label ps-editor__starter-or">Or start from one of these</h3><div class="ps-editor__samples" data-starter-examples></div><div class="ps-editor__starter-foot"><a class="ps-btn ps-btn--quiet ps-editor__starter-tutorial" href="${TUTORIAL_PATH}">New here? The tutorial</a></div></div></section>`;
}

/** The button that opens how it looks: a phone's last tool. */
function lookToggle(): string {
  return `<button class="ps-editor__toggle ps-editor__look-toggle" type="button" data-look-toggle aria-expanded="false" aria-controls="ps-editor-look">Look</button>`;
}

/** The button that opens the box where the brain writes an outline. */
function writerToggle(): string {
  return `<button class="ps-editor__toggle" type="button" data-writer-toggle aria-expanded="false" aria-controls="ps-editor-writer" title="Describe your talk; the brain writes its outline">Write it</button>`;
}

/**
 * The box where a visitor describes their talk and the brain writes its
 * outline, staged with this stage's pieces.
 */
function writerDrawer(): string {
  return `<div class="ps-editor__pictures ps-editor__writer" id="ps-editor-writer" data-writer hidden><header class="ps-sheet__head ps-sheet__head--phone"><p><span class="ps-sheet__eyebrow">Write it</span><strong>Write it for me</strong></p>${sheetClose()}</header><span class="ps-editor__set">Write it for me</span><textarea class="ps-field" rows="2" maxlength="600" placeholder="Your talk in a sentence or two: what it argues, and for whom" aria-label="Describe your talk"></textarea><button type="button" class="ps-btn ps-btn--primary" data-writer-go>Write the outline</button><span class="ps-editor__said" data-writer-status aria-live="polite"></span><button type="button" class="ps-btn ps-btn--secondary" data-writer-undo hidden>Put mine back</button></div>`;
}

/** The button that opens what the caret's screen does. */
function effectsToggle(): string {
  return `<button class="ps-editor__toggle" type="button" data-effects-toggle aria-expanded="false" aria-controls="ps-editor-effects">Screen</button>`;
}

/** The button that opens the drawer of drawn cut-outs. */
function picturesToggle(): string {
  return `<button class="ps-editor__toggle" type="button" data-pictures-toggle aria-expanded="false" aria-controls="ps-editor-pictures">Pictures</button>`;
}

/**
 * The drawer: "Add a picture", with drawing a piece of one's own behind its
 * Draw it card, and the ask for an email drawing needs.
 */
function pictures(): string {
  const kinds = `<select class="ps-field" data-draw-kind aria-label="What to draw"><option value="piece">A piece</option><optgroup label="A layer of scenery">${STRIP_DEPTHS.map((depth) => `<option value="strip ${depth}">Scenery, ${DEPTH_NAMES[depth]}</option>`).join("")}</optgroup></select>`;
  const draw = `<span class="ps-editor__draw" data-draw hidden><span class="ps-draw__title">Draw it <small>Free with your email</small></span>${kinds}<input class="ps-field" type="text" maxlength="300" placeholder="Describe what to draw" aria-label="Describe a piece to draw"><button type="button" class="ps-btn ps-btn--secondary">Draw it</button><span class="ps-editor__said" data-draw-status aria-live="polite"></span></span>`;
  const access = `<div class="ps-editor__access" data-draw-access hidden><p class="ps-editor__access-title">Drawing is free with your email.</p><span class="ps-editor__access-ask"><input class="ps-field" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" aria-label="Your email"><button type="button" class="ps-btn ps-btn--secondary" data-access-send>Send me a link</button></span><p class="ps-editor__access-note">${escapeHtml(CONSENT_NOTICE.text)} <label><input type="checkbox" data-access-quiet> No news, thanks</label> ${PRIVACY_LINK}</p><p class="ps-editor__said" data-access-status aria-live="polite"></p><p class="ps-editor__access-note" data-access-code-label hidden>Or enter the code from the email</p><span class="ps-editor__access-ask" data-access-code hidden><input class="ps-field" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="123456" aria-label="Or enter the code from the email"><button type="button" class="ps-btn ps-btn--secondary" data-access-code-send>Verify</button></span></div>`;
  return addSheet(draw, access);
}

/** How far back a drawn strip of scenery stands, as a visitor reads it. */
const DEPTH_NAMES: Readonly<Record<StripDepth, string>> = {
  far: "far off",
  back: "at the back",
  middle: "in the middle",
  near: "near",
  front: "up front",
};

/** The stage picker: not a form field, it writes `stage:` into the outline. */
function stagePicker(): string {
  const options = STAGE_GROUPS.map(
    ({ family, stages }) =>
      `<optgroup label="${FAMILY_NAMES[family]}">${stages
        .map(
          (stage) => `<option value="${stage}">${stageLabel(stage)}</option>`,
        )
        .join("")}</optgroup>`,
  ).join("");
  return `<label class="ps-editor__look">Stage <select data-stage-pick>${options}</select></label>`;
}

/** The paper it plays on: its stage's own, or one the format ships. */
function paperPicker(): string {
  const options = PAPERSTAGE_PAPERS.map(
    (paper) =>
      `<option value="${paper}">${paper[0]?.toUpperCase()}${paper.slice(1)}</option>`,
  ).join("");
  return `<label class="ps-editor__look">Paper color <select data-paper-pick><option value="">The stage's own</option>${options}</select></label>`;
}

/** The scripts the editor runs, in order: the player, the live renderer, the editor. */
function editorScripts(): [string, string][] {
  return [
    ["paperstage.js", paperstageScript],
    ["live.js", paperstageLiveScript],
    ["editor.js", EDITOR_SCRIPT],
    ["use.js", USE_BEACON_SCRIPT],
  ];
}

/**
 * The one bar, as the editor wears it: the talk beside the mark, then Gallery,
 * Mine, Play, ⋯ and Create share link (Save when editing). Its drawers' toggles ride
 * along, hidden, for the script.
 */
function editorBar(submitLabel: string): string {
  return paperBar({
    crumb: barCrumb("", " data-talk"),
    actions: `<span class="ps-draft-state" data-draft-state role="status"></span>${barExtras(playButton())}<div class="ps-editor__tools">${writerToggle()}${picturesToggle()}${effectsToggle()}${lookToggle()}</div><div class="ps-editor__looks" id="ps-editor-look" data-look>${stagePicker()}${paperPicker()}</div>`,
    primary: `<button class="ps-btn ps-btn--primary ps-bar__primary" title="${submitLabel === "Save" ? "Update the existing link" : `Anyone with the link can view it for ${PASTE_LIFETIME_DAYS} days unless you keep it.`}" type="submit">${escapeHtml(submitLabel)}</button>`,
  });
}

/**
 * The try page as an editor: the outline on the left, the stage playing it
 * on the right, and the one button that makes it a paperstage. It posts the
 * paste form's field, token and honeypot, so the forms engine handles the
 * post as it would its own.
 */
export function renderEditor(
  form: FormDefinition,
  options: FormRenderOptions,
): string {
  const draft = options.draft?.["markdown"];
  const text = typeof draft === "string" ? draft : "";
  // Editing a made paperstage: its outline is loaded by the script, and
  // Make saves over the same link.
  const asked = options.draft?.["edit"];
  const edit = typeof asked === "string" && idOf(asked) ? asked : "";
  const submitLabel = edit ? "Save" : form.submitLabel;
  const notice = options.notice
    ? `<p class="ps-editor__notice" role="alert">${escapeHtml(options.notice)}</p>`
    : "";
  const scripts = editorScripts()
    .map(
      ([name, body]) =>
        `<script src="${scriptSrc(name, body)}" defer></script>`,
    )
    .join("");
  return `<div class="ps-editor" data-form="${escapeHtml(form.id)}"><style>${EDITOR_CSS}</style>
<form class="ps-editor__frame" data-mode="write" method="post" action="${escapeHtml(form.path)}" accept-charset="UTF-8"${edit ? ` data-edit="${edit}"` : ""}>
${editorBar(submitLabel)}
${notice}<p class="ps-editor__notice" data-edit-notice role="alert" hidden></p><p class="ps-editor__copy" data-example-copy role="status" hidden>Drag a picture to move it from this step on. The original stays unchanged.</p><p class="ps-editor__copy" data-draft-back role="status" hidden>Your draft is back, as you left it. <button type="button" class="ps-btn ps-btn--quiet ps-btn--sm" data-draft-fresh>Start over</button></p>${text === "" && !edit ? starter() + importSheet() + tidySheet() : ""}${importOffer()}${writerDrawer()}${pictures()}${screenPanel()}${menuSheet(submitLabel)}${directingTools()}<input type="hidden" name="token" value="${escapeHtml(options.token)}" autocomplete="off">
${whereStrip()}${stageHead()}<label class="ps-editor__write"><span class="ps-editor__label">Your outline, in markdown<small class="ps-editor__how">: <code>##</code> starts a screen, <code>---</code> starts one without a heading, <code>###</code> puts detail behind it</small><span class="ps-editor__count" data-length-count aria-live="polite" hidden></span></span><div class="ps-editor__code"><pre class="ps-editor__mirror" data-mirror aria-hidden="true"></pre><textarea name="markdown" required maxlength="${PASTE_MAX_LENGTH}" spellcheck="true" autocomplete="off">${escapeHtml(text)}</textarea>${wordsPane()}<div class="ps-editor__hit" data-hit hidden></div></div></label>${inspectorPanel()}
<section class="ps-editor__watch" aria-label="How it plays"><div class="ps-editor__stage" data-paperstage-preview></div>${placingHandles()}<p class="ps-editor__fallback">The stage plays here as you write.</p></section>${stageInfo(onStageStrip())}${modeSwitch()}
<div class="ps-editor__trap" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off" value=""></label></div>
</form>${playOverlay()}${scripts}</div>`;
}
