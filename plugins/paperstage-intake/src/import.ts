import { machineSource } from "@brains/utils/state-machine";
import { importMachine, tidyMachine } from "./import-machine";
import {
  paperstageImportScript,
  pdfScript,
  pdfWorkerScript,
} from "@brains/paperstage-format/import-scripts";
import { scriptResponse, scriptSrc } from "./scripts";
import { PASTE_MAX_LENGTH } from "./state";
import { TIDY_PATH } from "./tidy";

/**
 * Importing a deck on the start screen: a PowerPoint file or a PDF read on
 * the visitor's own device (the library's `paperstage/import.js`), one slide
 * a screen, speaker notes as stage directions, pictures left behind. Nothing
 * is uploaded. pdf.js comes only when a PDF is chosen.
 */

/** The scripts an import loads, by the name each is served at. */
const IMPORT_SCRIPTS: Readonly<Record<string, string>> = {
  "import.js": paperstageImportScript,
  "pdf.mjs": pdfScript,
  "pdf.worker.mjs": pdfWorkerScript,
};

/** Where the browser loads each, named by its content so it is kept for good. */
export const IMPORT_SCRIPT_PATH: string = scriptSrc(
  "import.js",
  paperstageImportScript,
);
export const PDF_SCRIPT_PATH: string = scriptSrc("pdf.mjs", pdfScript);
export const PDF_WORKER_PATH: string = scriptSrc(
  "pdf.worker.mjs",
  pdfWorkerScript,
);

/** `/paperstage/<name>` for the importer and pdf.js; undefined for any other name. */
export function importScriptResponse(
  name: string,
  request: Request,
): Response | undefined {
  const body = IMPORT_SCRIPTS[name];
  return body === undefined ? undefined : scriptResponse(body, request);
}

/** What the file picker offers. */
export const IMPORT_ACCEPT =
  ".pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf";

/** Every way an import can fail, in one plain sentence each. */
export const IMPORT_SAYS: Readonly<Record<string, string>> = {
  locked:
    "This file is locked with a password. Open it, save a copy without the password, and choose that.",
  scanned:
    "This PDF has no words in it, only pictures of its pages. Export the slides again as PDF or PowerPoint from the app you made them in.",
  "too-big":
    "This file is over 100 MB. Save a copy without its videos, or export it as PDF.",
  "old-powerpoint":
    "This is an older PowerPoint file (.ppt). Open it and save it as .pptx, then choose that.",
  unsupported:
    "Paperstage reads .pptx and .pdf. From Keynote or Google Slides, export as PowerPoint or PDF first.",
  "no-words":
    "These slides have no words to bring in: pictures aren't imported yet.",
  damaged:
    "This file couldn't be opened. It may be damaged; try exporting it again.",
  "not-loaded":
    "What reads your file didn't load. Check your connection, then choose the file again.",
  "too-long": `This deck has more words than one paperstage holds (${PASTE_MAX_LENGTH.toLocaleString("en-US")} characters). Export only the slides you need, and import those.`,
};

/** The start screen's way in: a row on a phone, a drop zone on a desktop. */
export function importWayIn(): string {
  return `<div class="ps-import" data-import-zone><button type="button" class="ps-import__open" data-import-open><span class="ps-import__glyph" aria-hidden="true">⇪</span><span class="ps-import__words"><b>Import a deck</b><small class="ps-import__phone">PowerPoint or PDF, read on this device</small><small class="ps-import__desk">Drop a .pptx or .pdf here, or choose a file. Read on this device; from Keynote or Google Slides, export as PowerPoint or PDF.</small></span><span class="ps-import__more" aria-hidden="true">›</span></button></div>`;
}

/** The sheet the import runs in: choosing, reading, and why it could not. */
export function importSheet(): string {
  return `<section class="ps-import-sheet" data-import-sheet role="dialog" aria-modal="true" aria-labelledby="ps-import-title" tabindex="-1" hidden><input type="file" accept="${IMPORT_ACCEPT}" data-import-file hidden><div class="ps-import-sheet__grab" aria-hidden="true"></div><header class="ps-sheet__head"><p><span class="ps-sheet__eyebrow">Import</span><strong id="ps-import-title">Import a deck</strong></p><button type="button" class="ps-sheet__close" data-import-close aria-label="Close">×</button></header>
<div data-import-pick><button type="button" class="ps-import-sheet__drop" data-import-choose><span aria-hidden="true">⇪</span><b>Choose a file</b><small>.pptx or .pdf</small></button><p class="ps-import-sheet__fine">From Keynote or Google Slides: export as PowerPoint or PDF first.</p><p class="ps-import-sheet__fine">Each slide becomes a screen; speaker notes become stage directions. Pictures aren't brought in yet.</p><p class="ps-import-sheet__fine">The file is read on this device. Nothing is uploaded.</p></div>
<div data-import-reading hidden><b data-import-name></b><div class="ps-import-sheet__meter"><i data-import-meter></i></div><p class="ps-import-sheet__fine" data-import-progress aria-live="polite">Opening…</p><button type="button" class="ps-btn ps-btn--secondary ps-btn--big" data-import-stop>Stop</button></div>
<div data-import-failed hidden><p class="ps-import-sheet__said" data-import-said role="alert"></p><button type="button" class="ps-import-sheet__drop ps-import-sheet__drop--small" data-import-again><b>Choose another file</b></button></div>
</section><div class="ps-import-scrim" data-import-scrim hidden></div>`;
}

/** Over the outline once a deck is in: what came in, and what did not. */
export function importOffer(): string {
  return `<aside class="ps-import-offer" data-import-offer aria-live="polite" hidden><p data-import-line><b data-import-count></b> <span data-import-left></span></p><p class="ps-import-offer__done" data-tidy-done hidden><b>Tidied.</b> <button type="button" class="ps-btn ps-btn--quiet" data-tidy-back>Put mine back</button></p><div class="ps-import-offer__acts" data-import-acts><button type="button" class="ps-btn ps-btn--primary ps-import-offer__tidy" data-tidy-open>Tidy it into layers</button><button type="button" class="ps-btn ps-btn--quiet" data-import-keep>Keep it as it is</button></div></aside>`;
}

/** Why a tidying did not come back, in one sentence each. */
export const TIDY_SAYS: Readonly<Record<string, string>> = {
  "rate-limited":
    "That is enough for now: tidying and writing share an hour's limit. Try again in an hour.",
  spent: "Tidying is paused: this site's writing budget is used up for now.",
  unavailable: "Tidying is not available here.",
  invalid: "There is nothing to tidy yet.",
  failed: "That one did not come out. Your outline is as it was.",
  stalled: "That one is taking too long. Try again later.",
};

/**
 * What stands over the whole page, as the editor's script runs it.
 * `inertAround` puts everything around something out of the keys', taps' and
 * a screen reader's reach, but for what it is told to keep; the function it
 * returns lets it back. `sheetModal` opens a sheet and its scrim over
 * something that goes inert behind them, and closing gives the focus back;
 * `keepFocusIn` keeps Tab going round the sheet.
 */
export const SHEET_LOGIC: string = String.raw`
  const inertAround = (over, keep = []) => {
    const made = [];
    for (let node = over; node && node.parentElement && node !== document.body; node = node.parentElement)
      for (const other of node.parentElement.children)
        if (other !== node && !other.inert && !keep.includes(other) && !/^(SCRIPT|STYLE|LINK)$/.test(other.tagName)) {
          other.inert = true;
          made.push(other);
        }
    return () => made.forEach((other) => (other.inert = false));
  };
  const sheetModal = (sheet, scrim, behind) => {
    let opener = null;
    const open = () => {
      if (!sheet.hidden) return false;
      opener = document.activeElement;
      sheet.hidden = false;
      if (scrim) scrim.hidden = false;
      if (behind) behind.inert = true;
      return true;
    };
    const close = () => {
      if (sheet.hidden) return false;
      sheet.hidden = true;
      if (scrim) scrim.hidden = true;
      if (behind) behind.inert = false;
      const back = opener;
      opener = null;
      back?.focus?.({ preventScroll: true });
      return true;
    };
    return { open, close };
  };
  // Tab and Shift+Tab go round what can be used in the sheet, never past it.
  const keepFocusIn = (sheet, event) => {
    if (event.key !== "Tab") return;
    const usable = [...sheet.querySelectorAll("button, [href], input, select, textarea")].filter(
      (el) => !el.disabled && !el.closest("[hidden]") && el.getClientRects().length > 0,
    );
    if (usable.length === 0) return;
    const first = usable[0];
    const last = usable[usable.length - 1];
    const at = document.activeElement;
    const outside = !sheet.contains(at) || at === sheet;
    if (event.shiftKey ? outside || at === first : outside || at === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
`;

/**
 * What tidying changes on the card and the sheet, as the editor's script
 * runs it: once tidied, the card says only that, with Put mine back beside
 * it, and Tidy it is no longer the primary on the sheet; put back, both are
 * as before.
 */
export const TIDY_MARKS: string = String.raw`
  const tidyMarks = (parts, done) => {
    if (parts.line) parts.line.hidden = done;
    if (parts.done) parts.done.hidden = !done;
    if (parts.acts) parts.acts.hidden = done;
    parts.open?.classList.toggle("ps-btn--primary", !done);
    parts.open?.classList.toggle("ps-import-offer__tidy", !done);
    parts.open?.classList.toggle("ps-btn--quiet", done);
    parts.go?.classList.toggle("ps-btn--primary", !done);
    parts.go?.classList.toggle("ps-btn--secondary", done);
    if (parts.undo) parts.undo.hidden = !done;
  };
`;

/** The Tidy it sheet: what it does, the one paid step, and the way back. */
export function tidySheet(): string {
  return `<section class="ps-import-sheet" data-tidy-sheet role="dialog" aria-modal="true" aria-labelledby="ps-tidy-title" hidden><div class="ps-import-sheet__grab" aria-hidden="true"></div><header class="ps-sheet__head"><p><span class="ps-sheet__eyebrow">Tidy it</span><strong id="ps-tidy-title">Tidy it into layers</strong></p><button type="button" class="ps-sheet__close" data-tidy-close aria-label="Close">×</button></header>
<p class="ps-import-sheet__lede">Slides carry everything on one face. Tidying suggests what stays on screen, what turns over to its other side, and what waits behind as detail. Your words stay yours; it rearranges, it doesn't rewrite.</p>
<button type="button" class="ps-btn ps-btn--primary ps-btn--big" data-tidy-go>Tidy it</button>
<p class="ps-import-sheet__fine" data-tidy-said aria-live="polite">Sends this outline to be tidied. Put mine back undoes it.</p>
<button type="button" class="ps-btn ps-btn--secondary ps-btn--big" data-tidy-undo hidden>Put mine back</button>
</section>`;
}

export const IMPORT_CSS = `
.ps-import { margin-top: 0.9rem; }
.ps-import__open { display: flex; align-items: center; gap: 0.8rem; width: 100%; text-align: left; cursor: pointer;
  padding: 0.7rem 0.9rem; border: 1px solid var(--ps-line-strong, rgb(24 19 42 / 0.24)); border-radius: 10px;
  background: var(--ps-sheet, #faf4e6); color: inherit; font: inherit; }
.ps-import__open:hover, .ps-import__open:focus-visible { outline: none; border-color: var(--ps-accent, #b8410c);
  box-shadow: 0 0 0 2px var(--ps-accent-soft, rgb(184 65 12 / 0.12)); }
.ps-import__glyph { flex: none; display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 8px;
  background: var(--color-bg-muted, #efe3cc); font-size: 1.05rem; }
.ps-import__words { flex: 1; min-width: 0; }
.ps-import__words b { display: block; font-weight: 600; }
.ps-import__words small { display: block; color: var(--ps-soft, #4d4560); font-size: 0.86rem; }
.ps-import__desk { display: none !important; }
.ps-import__more { font-size: 1.3rem; color: var(--ps-soft, #4d4560); }
.ps-import.is-over .ps-import__open { border-style: dashed; border-color: var(--ps-accent, #b8410c); background: var(--ps-accent-soft, rgb(184 65 12 / 0.12)); }
@media (min-width: 701px) {
  .ps-import__open { border-style: dashed; padding: 0.9rem 1rem; }
  .ps-import__phone, .ps-import__more { display: none !important; }
  .ps-import__desk { display: block !important; }
}
.ps-import-scrim { position: fixed; inset: 0; z-index: 210; background: rgb(24 19 42 / 0.28); }
.ps-import-scrim[hidden], .ps-import-sheet[hidden], .ps-import-sheet [hidden] { display: none !important; }
.ps-import-sheet { position: fixed; z-index: 220; left: 0; right: 0; bottom: 0; max-height: 90vh; overflow: auto;
  padding: 10px 18px calc(18px + env(safe-area-inset-bottom, 0px)); background: var(--ps-sheet, #faf4e6); color: var(--color-text, #18132a);
  border-radius: 22px 22px 0 0; box-shadow: 0 -10px 30px rgb(0 0 0 / 0.15); }
@media (min-width: 701px) {
  .ps-import-sheet { left: 50%; right: auto; bottom: auto; top: 12vh; width: min(30rem, 92vw); transform: translateX(-50%); border-radius: 16px; }
  .ps-import-sheet__grab { display: none; }
}
.ps-import-sheet__grab { width: 40px; height: 4px; border-radius: 4px; margin: 0 auto 12px; background: var(--ps-line-strong, rgb(24 19 42 / 0.24)); }
.ps-import-sheet__drop { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; width: 100%; margin: 0.8rem 0 0.4rem;
  padding: 1.3rem 1rem; cursor: pointer; border: 1.5px dashed var(--ps-line-strong, rgb(24 19 42 / 0.24)); border-radius: 14px;
  background: var(--ps-field, #fbf6ec); color: inherit; font: inherit; }
.ps-import-sheet__drop span { font-size: 1.5rem; }
.ps-import-sheet__drop small { color: var(--ps-soft, #4d4560); }
.ps-import-sheet__drop--small { padding: 0.8rem 1rem; }
.ps-import-sheet__drop:hover, .ps-import-sheet__drop:focus-visible { outline: none; border-color: var(--ps-accent, #b8410c); }
.ps-import-sheet__fine { margin: 0.45rem 0 0; color: var(--ps-faint, #7a7186); font-size: 0.86rem; }
.ps-import-sheet__meter { height: 8px; border-radius: 8px; margin: 0.7rem 0 0.4rem; overflow: hidden; background: var(--color-bg-muted, #eadfca); }
.ps-import-sheet__meter i { display: block; height: 100%; width: 0; background: var(--ps-accent, #b8410c); transition: width 120ms linear; }
[data-import-reading] .ps-btn--big { margin-top: 0.9rem; }
.ps-import-sheet__said { margin: 0.8rem 0 0; padding: 0.6rem 0.75rem; border-left: 3px solid var(--ps-accent, #b8410c);
  background: var(--ps-accent-soft, rgb(184 65 12 / 0.12)); border-radius: 0 10px 10px 0; }
.ps-import-offer { grid-area: notice; margin: 10px clamp(0.75rem, 2vw, 1.25rem) 0; padding: 0.7rem 0.85rem;
  background: var(--ps-sheet, #faf4e6); border: 1px solid var(--ps-accent, #b8410c); box-shadow: 0 0 0 2px var(--ps-accent-soft, rgb(184 65 12 / 0.12));
  border-radius: 14px; font-size: 0.92rem; }
.ps-import-offer[hidden] { display: none; }
.ps-import-offer p { margin: 0; }
.ps-import-offer p span { color: var(--ps-soft, #4d4560); }
.ps-import-offer__done { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.6rem; }
.ps-import-offer__done[hidden], .ps-import-offer p[hidden] { display: none; }
.ps-import-sheet__lede { margin: 0.8rem 0 0.9rem; color: var(--ps-soft, #4d4560); font-size: 0.95rem; }
[data-tidy-undo] { margin-top: 0.6rem; }
[data-tidy-go]:disabled { opacity: 0.55; cursor: progress; }
/* On a desktop Make it is the bar's one primary: Tidy it is secondary there. */
@media (min-width: 701px) {
  .ps-import-offer .ps-btn.ps-import-offer__tidy { background: var(--ps-field, #fbf6ec); color: var(--color-text, #18132a); border: 1px solid var(--ps-line-strong, rgb(24 19 42 / 0.24)); }
}
.ps-import-offer__acts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; margin-top: 0.55rem; }
.ps-import-offer__acts[hidden] { display: none; }
`;

/**
 * The import, inside the editor's script: it needs the starter's \`close\`,
 * the outline field \`text\`, \`play\`, and sets \`edited\`.
 */
export const IMPORT_SCRIPT: string = String.raw`
  const IMPORT_SAYS = ${JSON.stringify(IMPORT_SAYS)};
  const importZone = form.querySelector("[data-import-zone]");
  const importFile = form.querySelector("[data-import-file]");
  const importSheet = document.querySelector("[data-import-sheet]");
  const importScrim = document.querySelector("[data-import-scrim]");
  const importOffer = form.querySelector("[data-import-offer]");
  const importPart = (name) => importSheet?.querySelector("[data-import-" + name + "]");
  const IMPORTING = ${machineSource(importMachine)};
  let importing = "closed";
  const importStep = (step) => {
    const next = IMPORTING.next(importing, step);
    if (next === undefined) return false;
    importing = next;
    return true;
  };
  // Stops the file being read; what is still said of an earlier one is not heard.
  let importStop = null;
  // Open, the sheet is all that can be reached: the start screen behind it
  // is inert, and closing gives the focus back to what opened it.
  const importModal = importSheet ? sheetModal(importSheet, importScrim, starter) : null;
  // Each state's own way on, where the focus goes when it shows.
  const IMPORT_FOCUS = { pick: "choose", reading: "stop", failed: "again" };
  // The open sheet, as it stands: choosing, reading, or why it could not.
  const importShow = () => {
    if (!importSheet) return;
    importModal?.open();
    for (const name of ["pick", "reading", "failed"]) {
      const part = importPart(name);
      if (part) part.hidden = name !== importing;
    }
    importPart(IMPORT_FOCUS[importing])?.focus({ preventScroll: true });
  };
  const importHide = () => {
    importStop?.abort();
    importStop = null;
    importStep("close");
    importModal?.close();
  };
  // Escape closes the sheet wherever the focus is; Tab stays in it.
  document.addEventListener("keydown", (event) => {
    if (!importSheet || importSheet.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      importHide();
    } else keepFocusIn(importSheet, event);
  });
  const importFail = (reason) => {
    if (!importStep("fail")) return;
    importStop = null;
    const said = importPart("said");
    if (said) said.textContent = IMPORT_SAYS[reason] ?? IMPORT_SAYS.damaged;
    importShow();
  };
  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  let importer = null;
  const importerReady = () => {
    const loading = (importer ??= window.PaperstageImport
      ? Promise.resolve(window.PaperstageImport)
      : loadScript("${IMPORT_SCRIPT_PATH}").then(() => window.PaperstageImport ?? Promise.reject(new Error("No importer"))));
    // One that did not load is loaded again for the next file.
    loading.catch(() => {
      if (importer === loading) importer = null;
    });
    return loading;
  };
  // pdf.js reads a page's text as a stream it iterates, which Safari's streams
  // cannot be yet: each is given a reader that can.
  const iterableStreams = () => {
    if (!window.ReadableStream || ReadableStream.prototype[Symbol.asyncIterator]) return;
    ReadableStream.prototype[Symbol.asyncIterator] = function () {
      const reader = this.getReader();
      return {
        next: () => reader.read(),
        return: () => {
          reader.releaseLock();
          return Promise.resolve({ done: true, value: undefined });
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      };
    };
  };
  // pdf.js is large: it comes only for a PDF, with its worker beside it.
  // A browser may remember that an address did not load: tried again, it is
  // asked for by another.
  let pdfTries = 0;
  const pdfjs = () =>
    import("${PDF_SCRIPT_PATH}" + (pdfTries > 0 ? "&again=" + pdfTries : "")).then(
      (pdf) => {
        iterableStreams();
        pdf.GlobalWorkerOptions.workerSrc = "${PDF_WORKER_PATH}";
        return pdf;
      },
      (error) => {
        pdfTries += 1;
        throw error;
      },
    );
  const importRead = (file) => {
    if (!file) return;
    const name = importPart("name");
    if (name) name.textContent = file.name;
    const meter = importPart("meter");
    if (meter) meter.style.width = "0";
    const progress = importPart("progress");
    if (progress) progress.textContent = "Opening…";
    // Another file chosen lets go of the one being read.
    importStop?.abort();
    const stop = new AbortController();
    importStop = stop;
    importStep("read");
    importShow();
    const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
    const triesBefore = pdfTries;
    const current = () => importStop === stop && !stop.signal.aborted;
    const fail = (reason) => {
      if (current()) importFail(reason);
    };
    importerReady()
      .then((api) => {
        if (!current()) return;
        if (file.size > api.maxBytes) return fail("too-big");
        return file.arrayBuffer().then((buffer) =>
          api.importDeck(new Uint8Array(buffer), {
            name: file.name,
            signal: stop.signal,
            pdfjs,
            onProgress: (done, total) => {
              if (!current()) return;
              if (meter) meter.style.width = Math.round((done / total) * 100) + "%";
              if (progress) progress.textContent = "Reading " + (pdf ? "page " : "slide ") + done + " of " + total + "…";
            },
          }),
        );
      }, () => fail("not-loaded"))
      .then((result) => {
        if (!result || !current()) return;
        // The importer calls a PDF damaged when pdf.js did not come.
        if (result.status === "failed") return fail(pdfTries > triesBefore ? "not-loaded" : result.reason);
        if (result.status !== "read") return;
        if (result.deck.outline.length > ${PASTE_MAX_LENGTH}) return fail("too-long");
        importStep("finish");
        importHide();
        close();
        putOutline(result.deck.outline, "bring");
        edited = false;
        text.scrollTop = 0;
        play();
        importOffered(result.deck);
      })
      .catch(() => fail("damaged"));
  };
  // What came in, and what did not, over the outline.
  const importOffered = (deck) => {
    if (!importOffer) return;
    const count = importOffer.querySelector("[data-import-count]");
    const left = importOffer.querySelector("[data-import-left]");
    const screens = deck.slides === 1 ? "1 screen" : deck.slides + " screens";
    if (count) count.textContent = (deck.slides === 1 ? "1 slide, " : deck.slides + " slides, ") + screens + ".";
    const said = [];
    if (deck.notes > 0) said.push("Speaker notes are stage directions, hidden.");
    if (deck.pictures > 0) said.push("Pictures weren't brought in.");
    if (left) left.textContent = said.join(" ");
    importOffer.hidden = false;
    importOffer.dataset.slides = String(deck.slides);
    // A new deck is not tidied yet, whatever the last one was.
    tidyStep("arrive");
    tidying(false, "Sends this outline to be tidied. Put mine back undoes it.");
  };
  // Kept as it is, whatever is still on its way for it.
  importOffer?.querySelector("[data-import-keep]")?.addEventListener("click", () => {
    if (tidyStep("keep")) importOffer.hidden = true;
  });
  // Tidy it into layers: the outline sent once, rearranged, and the visitor's
  // own kept to put back.
  const TIDY_SAYS = ${JSON.stringify(TIDY_SAYS)};
  const tidySheet = document.querySelector("[data-tidy-sheet]");
  const tidyGo = tidySheet?.querySelector("[data-tidy-go]");
  const tidySaid = tidySheet?.querySelector("[data-tidy-said]");
  const tidyUndo = tidySheet?.querySelector("[data-tidy-undo]");
  const tidyBack = importOffer?.querySelector("[data-tidy-back]");
  ${TIDY_MARKS}
  const TIDYING = ${machineSource(tidyMachine)};
  let tidy = "none";
  // The last ask: what is still said of an earlier one is not heard.
  let tidyAsk = 0;
  const tidyStep = (step) => {
    const next = TIDYING.next(tidy, step);
    if (next === undefined) return false;
    tidy = next;
    tidyMarks(
      {
        line: importOffer?.querySelector("[data-import-line]"),
        done: importOffer?.querySelector("[data-tidy-done]"),
        acts: importOffer?.querySelector("[data-import-acts]"),
        open: importOffer?.querySelector("[data-tidy-open]"),
        go: tidyGo,
        undo: tidyUndo,
      },
      tidy === "tidied",
    );
    return true;
  };
  const tidyShow = (open) => {
    if (tidySheet) tidySheet.hidden = !open;
    if (importScrim) importScrim.hidden = !open;
  };
  const tidying = (busy, say) => {
    if (tidyGo) tidyGo.disabled = busy;
    if (tidySaid) tidySaid.textContent = say;
  };
  const TIDY_FRONT = /^---\n[\s\S]*?\n---\n*/;
  const tidied = (ask, outline) => {
    if (ask !== tidyAsk || !tidyStep("finish")) return;
    const front = TIDY_FRONT.exec(text.value)?.[0] ?? "";
    replaceAll(front + outline.trim() + "\n", "write");
    tidying(false, "Tidied. Change anything; Put mine back returns the deck as it came in.");
    // The result, at once: the sheet closes and the card says it is tidied.
    tidyShow(false);
    if (importOffer) importOffer.hidden = false;
  };
  const notTidied = (ask, say) => {
    if (ask === tidyAsk && tidyStep("fail")) tidying(false, say ?? TIDY_SAYS.failed);
  };
  const waitTidied = (ask, id) =>
    followJob("${TIDY_PATH}/" + id, Date.now(), (answer, begun) => {
      if (ask === tidyAsk && tidy === "tidying") tidying(true, waitSay(answer, "Tidying", begun ?? Date.now(), Date.now()));
    }).then(({ state, answer }) =>
      typeof answer?.outline === "string" ? tidied(ask, answer.outline) : notTidied(ask, TIDY_SAYS[state]),
    );
  tidyGo?.addEventListener("click", () => {
    const outline = text.value.replace(TIDY_FRONT, "").trim();
    if (!outline) return tidying(false, TIDY_SAYS.invalid);
    if (!tidyStep("ask")) return;
    const ask = (tidyAsk += 1);
    tidying(true, "Tidying… this takes about a minute.");
    askJob("${TIDY_PATH}", { outline, stage: named() })
      .then(({ ok, answer }) => {
        if (!ok) return notTidied(ask, TIDY_SAYS[answer.error]);
        return waitTidied(ask, answer.id);
      })
      .catch(() => notTidied(ask));
  });
  afterPutBack.push(() => {
    if (tidyStep("putBack")) tidying(false, "Your deck is back as it came in.");
  });
  tidyUndo?.addEventListener("click", putMineBack);
  tidyBack?.addEventListener("click", putMineBack);
  importOffer?.querySelector("[data-tidy-open]")?.addEventListener("click", () => tidyShow(true));
  tidySheet?.querySelector("[data-tidy-close]")?.addEventListener("click", () => tidyShow(false));
  importScrim?.addEventListener("click", () => tidyShow(false));
  const choose = () => importFile?.click();
  importFile?.addEventListener("change", () => {
    const file = importFile.files?.[0];
    importFile.value = "";
    importRead(file);
  });
  // A phone opens the sheet first; a desktop picks the file at once.
  form.querySelector("[data-import-open]")?.addEventListener("click", () => {
    const phone = window.matchMedia?.("(max-width: 700px)").matches ?? true;
    if (!phone) return choose();
    importStep("open");
    importShow();
  });
  importPart("choose")?.addEventListener("click", choose);
  importPart("again")?.addEventListener("click", choose);
  importPart("stop")?.addEventListener("click", importHide);
  importPart("close")?.addEventListener("click", importHide);
  importScrim?.addEventListener("click", importHide);
  // A file dropped anywhere on the start screen is read.
  const startScreen = form.querySelector("[data-starter]");
  startScreen?.addEventListener("dragover", (event) => {
    if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return;
    event.preventDefault();
    importZone?.classList.add("is-over");
  });
  startScreen?.addEventListener("dragleave", (event) => {
    if (!startScreen.contains(event.relatedTarget)) importZone?.classList.remove("is-over");
  });
  startScreen?.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    importZone?.classList.remove("is-over");
    if (!file) return;
    event.preventDefault();
    importRead(file);
  });
`;
