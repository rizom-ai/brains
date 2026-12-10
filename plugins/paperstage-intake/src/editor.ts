import type { FormDefinition, FormRenderOptions } from "@brains/forms";
import {
  CUTOUT_SETS,
  PAPERSTAGE_PAPERS,
  PAPERSTAGE_STAGES,
  SCREEN_MOVES,
  STAGE_FONTS,
  paperstageLiveScript,
  paperstageScript,
  STRIP_DEPTHS,
  type StripDepth,
} from "@brains/paperstage-format";
import { escapeHtml } from "@brains/utils/string-utils";
import { cutoutUrl } from "./cutouts";
import { ACCESS_PATH, CONSENT_NOTICE, DRAWS_PER_DAY } from "./access";
import { DRAW_PATH, DRAWN_PATH } from "./draw";
import {
  INSPECTOR_CSS,
  INSPECTOR_SCRIPT,
  OUTLINE_LOGIC,
  inspectorPanel,
} from "./inspector";
import { ONSTAGE_CSS, ONSTAGE_SCRIPT, onStageStrip } from "./onstage";
import { WRITE_PATH } from "./outline";
import { scriptSrc } from "./scripts";
import { PASTE_MAX_LENGTH, PASTE_PAGE_PATH } from "./state";

/** The stages a visitor picks from: the format's own, not the site's colours. */
const PICKABLE_STAGES = PAPERSTAGE_STAGES.filter((stage) => stage !== "site");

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
  const text = form.querySelector('textarea[name="markdown"]');
  const stage = form.querySelector("[data-paperstage-preview]");
  const ACTOR = /<!--\\s*\\.actor\\b[\\s\\S]*?-->/g;
  const PIECES = ${JSON.stringify(CUTOUT_SETS.flatMap((set) => set.pieces.map((piece) => piece.id)))};
  // The brain's own pieces, by image id, once its sets are read.
  const served = {};
  const DRAWN = /^drawn-[a-f0-9]{12,32}$/;
  const piece = (actor) => {
    const src = /\\bsrc="([^"]+)"/.exec(actor);
    if (src !== null && DRAWN.test(src[1])) served[src[1]] = "${DRAWN_PATH}/" + src[1] + ".webp";
    return src !== null && (PIECES.includes(src[1]) || Object.hasOwn(served, src[1]));
  };
  const inks = (look) => (look === "riso" || look === "theatre" ? look : "night");
  const url = (look, id) => "${PASTE_PAGE_PATH}/cutouts/" + inks(look) + "/" + id + ".svg";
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
  // What runs once the stage has played the outline again.
  const afterPlay = [];
  const play = () => {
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
      const images = { ...Object.fromEntries(PIECES.map((id) => [id, url(look, id)])), ...served };
      live.render(stage, text.value.replace(ACTOR, (actor) => (piece(actor) ? actor : "")), { images });
      form.classList.remove("is-broken");
      afterPlay.forEach((run) => run());
    } catch (error) {
      form.classList.add("is-broken");
      console.warn("Paperstage: the preview could not be shown.", error);
    }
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
    }).observe(watch);
  }
  // One change to the outline, made as typing is, so the browser's undo
  // takes it back; it keeps the writer's place and plays the outline. A
  // touch screen gets the change without the keyboard coming up.
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const edit = (start, end, value, caret) => {
    const top = text.scrollTop;
    const expected = text.value.slice(0, start) + value + text.value.slice(end);
    let done = false;
    if (!coarse && typeof document.execCommand === "function") {
      text.focus({ preventScroll: true });
      text.setSelectionRange(start, end);
      if (value === "") document.execCommand("delete");
      else document.execCommand("insertText", false, value);
      done = text.value === expected;
    }
    if (!done) text.value = expected;
    text.selectionStart = text.selectionEnd = caret;
    text.scrollTop = top;
    edited = true;
    play();
  };
  // Writes the outline as a whole, changing only what differs.
  const rewrite = (value, caret) => {
    const change = diff(text.value, value);
    edit(change.start, change.end, change.text, caret);
  };
  // Puts a block on its own lines after the line the caret is on, or after
  // the screen's settings when the caret is on its heading.
  const insert = (block) => {
    const end = pictureSpot(text.value, text.selectionEnd);
    const rest = text.value.slice(end);
    const line = "\\n\\n" + block + (rest.startsWith("\\n") ? "" : "\\n");
    edit(end, end, line, end + 2 + block.length);
  };
  // Sets one attribute of the screen the caret is in, on its .screen comment.
  const SCREEN_HEADING = /^##(?!#)[^\\n]*$/gm;
  const setScreen = (key, value) => {
    const caret = text.selectionStart;
    const heading = [...text.value.slice(0, caret).matchAll(SCREEN_HEADING)].pop();
    if (!heading) return false;
    const after = heading.index + heading[0].length;
    const found = /^\\n\\n<!--\\s*\\.screen:([^>]*?)\\s*-->/.exec(text.value.slice(after));
    const pair = key + '="' + value + '"';
    const attr = new RegExp("\\\\b" + key + '="[^"]*"');
    const attrs = found
      ? attr.test(found[1]) ? found[1].replace(attr, pair) : found[1] + " " + pair
      : " " + pair;
    const comment = "\\n\\n<!-- .screen:" + attrs.replace(/^\\s*/, " ") + " -->";
    const length = found ? found[0].length : 0;
    const value2 = text.value.slice(0, after) + comment + text.value.slice(after + length);
    rewrite(value2, caret + comment.length - length);
    return true;
  };
  // One set at a time: its pictures load when it is shown.
  const setPick = form.querySelector("[data-set-pick]");
  const showSet = (id) => {
    drawer?.querySelectorAll("[data-set]").forEach((group) => {
      group.hidden = group.dataset.set !== id;
      if (group.hidden) return;
      group.querySelectorAll("img[data-url]").forEach((img) => {
        if (!img.getAttribute("src")) img.setAttribute("src", img.dataset.url);
      });
    });
  };
  setPick?.addEventListener("change", () => showSet(setPick.value));
  // The brain's published sets: first in the drawer, those that suit the
  // stage first.
  fetch("${PASTE_PAGE_PATH}/sets.json")
    .then((response) => (response.ok ? response.json() : { sets: [] }))
    .then(({ sets }) => {
      const look = named();
      const suits = (set) => set.stages.length === 0 || set.stages.includes(look);
      const ordered = [...sets].sort((a, b) => Number(suits(b)) - Number(suits(a)));
      const first = setPick?.options[0] ?? null;
      for (const set of ordered) {
        const id = "brain:" + set.id;
        const group = document.createElement("div");
        group.className = "ps-editor__group";
        group.dataset.set = id;
        group.hidden = true;
        for (const one of set.pieces) {
          served[one.id] = one.url;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "ps-editor__piece";
          button.dataset.actor = one.actor;
          const img = document.createElement("img");
          img.alt = "";
          img.dataset.url = one.url;
          const name = document.createElement("span");
          name.className = "ps-editor__name";
          name.textContent = one.alt;
          button.title = one.alt;
          button.append(img, name);
          group.append(button);
        }
        drawer?.append(group);
        setPick?.insertBefore(new Option(set.title, id), first);
      }
      if (setPick && ordered.length > 0) {
        setPick.value = "brain:" + ordered[0].id;
        showSet(setPick.value);
      }
      play();
    })
    .catch(() => {});
  // Drawing a piece: described, drawn in the stage's style, then put on the
  // screen being written and kept in the drawer for this visit.
  const draw = drawer?.querySelector("[data-draw]");
  const drawPrompt = draw?.querySelector("input");
  const drawKind = draw?.querySelector("[data-draw-kind]");
  const drawGo = draw?.querySelector("button");
  const drawSay = draw?.querySelector("[data-draw-status]");
  const drawn = drawer?.querySelector("[data-drawn]");
  const DRAW_SAYS = {
    "rate-limited": "That is enough drawing for now. Try again in an hour.",
    allowance: "You've drawn ${DRAWS_PER_DAY} today; more tomorrow.",
    spent: "Drawing is back tomorrow.",
    unavailable: "Drawing is not available here.",
    invalid: "Describe the piece in a few words.",
    failed: "That didn't work; it isn't counted. Try again.",
  };
  // Drawing is free with an email: asked for at the first draw, verified by
  // a link. The outline waits in this browser meanwhile, for the link's tab.
  const access = drawer?.querySelector("[data-draw-access]");
  const accessEmail = access?.querySelector('input[type="email"]');
  const accessQuiet = access?.querySelector("[data-access-quiet]");
  const accessSend = access?.querySelector("[data-access-send]");
  const accessSay = access?.querySelector("[data-access-status]");
  const ACCESS_SAYS = {
    "invalid-email": "That doesn't look like an email address.",
    "rate-limited": "Too many links asked for here. Try again in an hour.",
    unavailable: "No link can be sent from here right now.",
    failed: "That didn't go through. Try again.",
  };
  const DRAFT = "paperstage-draft";
  const remember = () => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ markdown: text.value, prompt: drawPrompt?.value ?? "", kind: drawKind?.value ?? "piece" }));
    } catch {}
  };
  const askEmail = (say) => {
    if (!access) return;
    access.hidden = false;
    if (accessSay) accessSay.textContent = say ?? "";
    accessEmail?.focus({ preventScroll: true });
  };
  const verified = () => {
    if (access) access.hidden = true;
    drawing(false, "You can draw now.");
    try {
      localStorage.removeItem(DRAFT);
    } catch {}
  };
  // While the link is on its way: drawing resumes here once it is opened.
  const watchAccess = (tries) =>
    new Promise((resolve) => setTimeout(resolve, 4000))
      .then(() => fetch("${ACCESS_PATH}", { cache: "no-store" }))
      .then((response) => (response.ok ? response.json() : { verified: false }))
      .then((answer) => {
        if (answer.verified) return verified();
        if (tries > 1) return watchAccess(tries - 1);
      })
      .catch(() => {});
  const sendLink = () => {
    const email = accessEmail?.value.trim() ?? "";
    if (!accessEmail?.checkValidity() || email === "") {
      if (accessSay) accessSay.textContent = ACCESS_SAYS["invalid-email"];
      return accessEmail?.focus();
    }
    remember();
    if (accessSend) accessSend.disabled = true;
    if (accessSay) accessSay.textContent = "Sending…";
    fetch("${ACCESS_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, news: !accessQuiet?.checked }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (accessSend) accessSend.disabled = false;
        if (!ok) {
          if (accessSay) accessSay.textContent = ACCESS_SAYS[answer.error] ?? ACCESS_SAYS.failed;
          return;
        }
        if (accessSay) accessSay.textContent = "Check your inbox: open the link there, and drawing starts here.";
        watchAccess(150);
      })
      .catch(() => {
        if (accessSend) accessSend.disabled = false;
        if (accessSay) accessSay.textContent = ACCESS_SAYS.failed;
      });
  };
  accessSend?.addEventListener("click", sendLink);
  accessEmail?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    sendLink();
  });
  const drawing = (busy, say) => {
    if (drawGo) drawGo.disabled = busy;
    if (drawSay) drawSay.textContent = say;
  };
  const keep = (id, alt, depth) => {
    const url = "${DRAWN_PATH}/" + id + ".webp";
    served[id] = url;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ps-editor__piece";
    const shape = depth ? 'place="bottom" size="full" depth="' + depth + '" enter="rise" keep' : 'size="m" enter="rise"';
    button.dataset.actor = '<!-- .actor: src="' + id + '" alt="' + alt.replace(/["<>]/g, "") + '" ' + shape + ' -->';
    const img = document.createElement("img");
    img.alt = "";
    img.src = url;
    const name = document.createElement("span");
    name.className = "ps-editor__name";
    name.textContent = alt;
    button.title = alt;
    button.append(img, name);
    drawn?.append(button);
    if (drawn) drawn.hidden = false;
    insert(button.dataset.actor);
  };
  const wait = (id, alt, depth, tries) =>
    new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => fetch("${DRAW_PATH}/" + id))
      .then((response) => (response.ok ? response.json() : { status: "failed" }))
      .then((answer) => {
        if (answer.status === "drawn") {
          drawing(false, "");
          if (drawPrompt?.value.trim() === alt) drawPrompt.value = "";
          keep(id, alt, depth);
        } else if (answer.status === "failed" || tries <= 1) drawing(false, DRAW_SAYS.failed);
        else return wait(id, alt, depth, tries - 1);
      });
  const ask = () => {
    const prompt = drawPrompt?.value.trim() ?? "";
    if (prompt.length < 3) return drawing(false, DRAW_SAYS.invalid);
    const [kind, depth] = (drawKind?.value ?? "piece").split(" ");
    drawing(true, "Drawing… this takes about a minute.");
    fetch("${DRAW_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt, stage: named(), kind, ...(depth ? { depth } : {}) }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (!ok && answer.error === "email-needed") {
          drawing(false, "");
          return askEmail();
        }
        if (!ok) return drawing(false, DRAW_SAYS[answer.error] ?? DRAW_SAYS.failed);
        return wait(answer.id, prompt, depth, 60);
      })
      .catch(() => drawing(false, DRAW_SAYS.failed));
  };
  drawGo?.addEventListener("click", ask);
  // Back from the link: the outline as it was left, and the drawer open.
  const arrived = new URLSearchParams(location.search).get("drawing");
  if (arrived === "ready" || arrived === "expired") {
    history.replaceState(null, "", location.pathname);
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
    } catch {}
    const restored = draft && typeof draft.markdown === "string" && draft.markdown.trim() && !text.value.trim();
    if (restored) {
      form.querySelector("[data-starter]")?.remove();
      text.value = draft.markdown;
      if (drawPrompt && typeof draft.prompt === "string") drawPrompt.value = draft.prompt;
      if (drawKind && typeof draft.kind === "string") drawKind.value = draft.kind;
      play();
      if (drawer?.hidden) toggle?.click();
    }
    // Without a draft the starter stays, and says how the link went.
    const tell = (say) => {
      const starterSay = form.querySelector("[data-starter] [data-starter-status]");
      if (starterSay) starterSay.textContent = say;
    };
    const ready = () => {
      verified();
      if (!restored) tell("You can draw now: Pictures, then Draw it.");
    };
    // A link used before, in a browser that may draw already, is not news.
    if (arrived === "ready") ready();
    else
      fetch("${ACCESS_PATH}", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { verified: false }))
        .catch(() => ({ verified: false }))
        .then((answer) => {
          if (answer.verified) return ready();
          askEmail("Link expired, send a new one.");
          if (!restored) tell("That link expired. Draw it asks for a new one.");
        });
  }
  drawPrompt?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    ask();
  });
  drawer?.addEventListener("click", (event) => {
    if (event.target.closest("[data-draw]")) return;
    const button = event.target.closest("[data-actor]");
    if (button) insert(button.dataset.actor);
  });
  effects?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-effect]");
    if (!button) return;
    const effect = button.dataset.effect;
    if (effect === "counter") {
      if (setScreen("role", "counter")) insert("<!-- .back -->\\n\\nWhat the other side of this screen says.");
    } else if (effect === "context") setScreen("role", "context");
    else if (effect === "detail") insert("### More on this\\n\\nWhat a curious reader opens.");
    else if (effect === "keep") insert('<!-- .place: left keep -->');
  });
  effects?.querySelector('select[data-effect="move"]')?.addEventListener("change", (event) => {
    if (event.target.value) setScreen("move", event.target.value);
    event.target.value = "";
  });
  let edited = false;
  // Writing an outline: the talk described, the brain writes it, staged with
  // this stage's pieces. It goes in as one edit, so undo brings the visitor's
  // own back; where there is no undo key, a button puts it back.
  const writeAsk = writer?.querySelector("textarea");
  const writeGo = writer?.querySelector("[data-writer-go]");
  const writeSay = writer?.querySelector("[data-writer-status]");
  const writeUndo = writer?.querySelector("[data-writer-undo]");
  let mine = null;
  const WRITE_SAYS = {
    "rate-limited": "That is enough writing for now. Try again in an hour.",
    spent: "Writing is back tomorrow.",
    unavailable: "Writing is not available here.",
    invalid: "Say in a sentence or two what your talk is about.",
    failed: "That one did not come out. Try describing your talk differently.",
  };
  const writing = (busy, say) => {
    if (writeGo) writeGo.disabled = busy;
    if (writeSay) writeSay.textContent = say;
  };
  // The whole outline replaced as one edit the browser can undo.
  const replaceAll = (outline) => {
    text.focus({ preventScroll: true });
    text.select();
    const typed = document.execCommand?.("insertText", false, outline);
    if (!typed || text.value !== outline) text.setRangeText(outline, 0, text.value.length, "start");
    text.selectionStart = text.selectionEnd = 0;
    text.scrollTop = 0;
    edited = true;
    play();
  };
  const written = (outline) => {
    const front = FRONT.exec(text.value);
    const paper = front && /^paper:\\s*["']?([a-z][a-z0-9-]*)/m.exec(front[1]);
    // The paper the visitor chose stays theirs.
    const dressed = paper ? outline.replace("\\n---\\n", "\\npaper: " + paper[1] + "\\n---\\n") : outline;
    mine = edited && text.value.trim() ? text.value : null;
    replaceAll(dressed);
    if (writeUndo) writeUndo.hidden = mine === null;
    writing(false, mine === null ? "Written. Change anything; it is yours now." : "Written. Undo, or put yours back, to return to your own.");
  };
  writeUndo?.addEventListener("click", () => {
    if (mine === null) return;
    replaceAll(mine);
    mine = null;
    writeUndo.hidden = true;
    writing(false, "");
  });
  const waitWritten = (id, tries) =>
    new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => fetch("${WRITE_PATH}/" + id))
      .then((response) => (response.ok ? response.json() : { status: "failed" }))
      .then((answer) => {
        if (answer.status === "written" && typeof answer.outline === "string") written(answer.outline);
        else if (answer.status !== "writing" || tries <= 1) writing(false, WRITE_SAYS.failed);
        else return waitWritten(id, tries - 1);
      });
  const askWrite = () => {
    const prompt = writeAsk?.value.trim() ?? "";
    if (prompt.length < 10) return writing(false, WRITE_SAYS.invalid);
    writing(true, "Writing… this takes about a minute.");
    fetch("${WRITE_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt, stage: named() }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (!ok) return writing(false, WRITE_SAYS[answer.error] ?? WRITE_SAYS.failed);
        return waitWritten(answer.id, 60);
      })
      .catch(() => writing(false, WRITE_SAYS.failed));
  };
  writeGo?.addEventListener("click", askWrite);
  // The starter, over an empty outline: the talk described, a sample to
  // start from, or a blank page with a title to type over.
  const starter = form.querySelector("[data-starter]");
  if (starter) {
    const cards = starter.querySelector("[data-starter-examples]");
    const ask = starter.querySelector("[data-starter-ask]");
    const say = starter.querySelector("[data-starter-status]");
    const close = () => {
      starter.hidden = true;
      form.classList.remove("is-starting");
    };
    form.classList.add("is-starting");
    // Shown once the editor is live, at the end of this script: focused then.
    requestAnimationFrame(() => ask?.focus({ preventScroll: true }));
    fetch("${PASTE_PAGE_PATH}/examples.json")
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => {
        for (const example of list) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "ps-editor__sample";
          card.dataset.slug = example.slug;
          const thumb = document.createElement("span");
          thumb.className = "ps-editor__thumb";
          const frame = document.createElement("iframe");
          frame.src = "${PASTE_PAGE_PATH}/opening/" + example.slug;
          frame.loading = "lazy";
          frame.tabIndex = -1;
          frame.title = "";
          frame.setAttribute("aria-hidden", "true");
          thumb.append(frame);
          const name = document.createElement("span");
          name.className = "ps-editor__sample-name";
          name.textContent = example.title;
          card.append(thumb, name);
          cards.append(card);
        }
        starter.classList.toggle("has-samples", list.length > 0);
      })
      .catch(() => {});
    cards?.addEventListener("click", (event) => {
      const card = event.target.closest("[data-slug]");
      if (!card) return;
      card.disabled = true;
      fetch("${PASTE_PAGE_PATH}/source/" + card.dataset.slug + ".md")
        .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
        .then((outline) => {
          close();
          text.value = outline;
          edited = false;
          text.scrollTop = 0;
          play();
        })
        .catch(() => {
          card.disabled = false;
        });
    });
    const own = () => {
      close();
      const title = "Your talk's title";
      text.value = "# " + title + "\\n\\nWhat it is about, in a line.\\n\\n## The first screen\\n\\nWhat you say on it.\\n";
      text.focus();
      text.setSelectionRange(2, 2 + title.length);
      text.scrollTop = 0;
      play();
    };
    starter.querySelector("[data-starter-own]")?.addEventListener("click", own);
    const write = () => {
      const prompt = ask?.value.trim() ?? "";
      if (prompt.length < 10) {
        if (say) say.textContent = WRITE_SAYS.invalid;
        ask?.focus();
        return;
      }
      close();
      if (writeAsk) writeAsk.value = prompt;
      if (writer?.hidden) writerToggle?.click();
      askWrite();
    };
    starter.querySelector("[data-starter-write]")?.addEventListener("click", write);
    ask?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.shiftKey) return;
      event.preventDefault();
      write();
    });
    starter.addEventListener("keydown", (event) => {
      if (event.key === "Escape") own();
    });
  }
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
    edited = true;
    play();
  });
  text.addEventListener("input", () => {
    edited = true;
    clearTimeout(timer);
    timer = setTimeout(play, 250);
  });
${INSPECTOR_SCRIPT}
${ONSTAGE_SCRIPT}
  form.classList.add("is-live");
  play();
})();
`;

const EDITOR_CSS = `${INSPECTOR_CSS}${ONSTAGE_CSS}
.ps-editor { position: fixed; inset: 0; z-index: 100; display: block;
  background: var(--color-bg, #f4ede0); color: var(--color-text, #18132a);
  font-family: var(--font-sans, system-ui, sans-serif); }
html:has(.ps-editor), body:has(.ps-editor) { overflow: hidden; }
.ps-editor * { box-sizing: border-box; }
.ps-editor__frame { height: 100%; display: grid; margin: 0;
  grid-template: "bar bar" auto "notice notice" auto "pictures pictures" auto "write watch" 1fr "write layers" auto / minmax(18rem, 2fr) 3fr; }
.ps-editor__bar { grid-area: bar; display: flex; align-items: center; gap: 1.25rem;
  padding: 0.7rem clamp(1rem, 2.5vw, 1.75rem); border-bottom: 2px solid var(--color-text, #18132a); }
.ps-editor__home { font-family: var(--font-heading, Georgia, serif); font-size: 1.35rem;
  font-weight: 800; color: inherit; text-decoration: none; letter-spacing: -0.01em; }
.ps-editor__hint { margin: 0; flex: 1; font-size: 0.85rem; color: var(--color-text-muted, #443c54); }
@media (max-width: 1500px) { .ps-editor__hint { display: none; } .ps-editor__home { margin-right: auto; } }
.ps-editor__hint code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.8rem;
  padding: 0.05rem 0.3rem; background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__tools, .ps-editor__looks { display: contents; }
.ps-editor__look-toggle { display: none; }
.ps-editor__toggle { cursor: pointer; padding: 0.45rem 0.8rem; border: 2px solid currentColor;
  background: transparent; color: var(--color-text, #18132a); font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__toggle[aria-expanded="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); }
.ps-editor__pictures { grid-area: pictures; display: flex; gap: 0.6rem; overflow-x: auto; align-items: center;
  padding: 0.6rem clamp(1rem, 2.5vw, 1.75rem); border-bottom: 2px solid var(--color-text, #18132a); }
.ps-editor__pictures[hidden] { display: none; }
.ps-editor__set { font-size: 0.75rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--color-text-muted, #443c54); margin-right: 0.4rem; }
.ps-editor__group { display: flex; gap: 0.6rem; align-items: center; }
.ps-editor__draw { flex: none; display: flex; gap: 0.4rem; align-items: center; }
.ps-editor__draw select { flex: none; }
.ps-editor__draw input { width: 15rem; padding: 0.45rem 0.6rem; border: 2px solid currentColor; background: transparent;
  color: var(--color-text, #18132a); font: 500 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__draw button:disabled { opacity: 0.5; cursor: progress; }
/* Drawing is free with an email: the ask stands beside the draw box. */
.ps-editor__access { flex: none; display: flex; flex-direction: column; gap: 0.3rem; max-width: 26rem;
  padding: 0.5rem 0.7rem; border: 2px solid currentColor; background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__access[hidden] { display: none; }
.ps-editor__access-title { margin: 0; font-weight: 700; font-size: 0.9rem; }
.ps-editor__access-ask { display: flex; gap: 0.4rem; }
.ps-editor__access-ask input { flex: 1; min-width: 0; padding: 0.45rem 0.6rem; border: 2px solid currentColor;
  background: var(--color-bg, #f4ede0); color: var(--color-text, #18132a); font: 500 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__access-ask button:disabled { opacity: 0.5; cursor: progress; }
.ps-editor__access-note { margin: 0; font-size: 0.75rem; color: var(--color-text-muted, #443c54); }
.ps-editor__access-note label { white-space: nowrap; margin-left: 0.3rem; }
.ps-editor__access .ps-editor__said { max-width: none; margin: 0; }
.ps-editor__said { max-width: 14rem; font-size: 0.8rem; color: var(--color-text-muted, #443c54); }
.ps-editor__said:empty { display: none; }
.ps-editor__writer textarea { flex: 1 1 22rem; min-width: 0; max-width: 44rem; resize: vertical; padding: 0.45rem 0.6rem;
  border: 2px solid currentColor; background: transparent; color: var(--color-text, #18132a);
  font: 500 0.95rem/1.35 var(--font-sans, system-ui, sans-serif); }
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
.ps-editor__start { font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); padding: 0.45rem 0.6rem;
  border: 2px solid currentColor; background: transparent; color: var(--color-text, #18132a); cursor: pointer; }
.ps-editor__start[hidden] { display: none; }
.ps-editor__effect { flex: none; cursor: pointer; padding: 0.5rem 0.8rem; border: 2px solid transparent;
  background: var(--color-bg-muted, #ebe2cb); color: inherit; font: 600 0.85rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__effect:hover, .ps-editor__effect:focus-visible { border-color: var(--color-accent, #b8410c); }
.ps-editor__look { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem;
  color: var(--color-text-muted, #443c54); }
.ps-editor__look select { font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif); padding: 0.45rem 0.6rem;
  border: 2px solid currentColor; background: transparent; color: var(--color-text, #18132a); cursor: pointer; }
.ps-editor__make { cursor: pointer; border: 0; padding: 0.7rem 1.2rem;
  font: 700 0.95rem/1 var(--font-sans, system-ui, sans-serif);
  background: var(--color-accent, #b8410c); color: var(--color-on-accent, #fff); }
.ps-editor__make:hover { filter: brightness(1.08); }
.ps-editor__notice { grid-area: notice; margin: 0; padding: 0.7rem clamp(1rem, 2.5vw, 1.75rem);
  border-bottom: 2px solid var(--color-error, #8f2f2f); background: var(--color-bg-subtle, #faf4e6); }
.ps-editor__write { grid-area: write; display: flex; flex-direction: column; min-height: 0;
  border-right: 2px solid var(--color-text, #18132a); }
.ps-editor__label { padding: 0.6rem clamp(1rem, 2.5vw, 1.75rem) 0; font-size: 0.75rem;
  font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted, #443c54); }
.ps-editor__write textarea { flex: 1; min-height: 0; width: 100%; resize: none; border: 0; outline: 0;
  padding: 0.75rem clamp(1rem, 2.5vw, 1.75rem) 2rem; background: transparent; color: inherit;
  font: 400 0.95rem/1.65 var(--font-mono, ui-monospace, monospace); tab-size: 2;
  font-variant-ligatures: none; }
.ps-editor__write:focus-within .ps-editor__label { color: var(--color-accent, #b8410c); }
.ps-editor__watch { grid-area: watch; position: relative; min-height: 0; min-width: 0; }
.ps-editor__stage { position: absolute; inset: 0; contain: strict; overflow: hidden; }
.ps-editor__fallback { margin: 0; padding: 2rem; color: var(--color-text-muted, #443c54); }
.ps-editor__frame.is-live .ps-editor__fallback { display: none; }
.ps-editor__frame.is-broken .ps-editor__stage { opacity: 0.35; }
.ps-editor__trap { position: absolute; left: -10000px; }
/* The starter: over the empty editor until the visitor picks how to begin.
   Without the script there is nothing to pick, so it shows only once live. */
.ps-editor__starter { display: none; }
.ps-editor__frame.is-live .ps-editor__starter:not([hidden]) { position: fixed; inset: 0; z-index: 20; display: grid;
  place-items: start center; overflow-y: auto; padding: clamp(1rem, 6vh, 4.5rem) clamp(1rem, 4vw, 2.5rem);
  background: color-mix(in srgb, var(--color-bg, #f4ede0) 86%, transparent); backdrop-filter: blur(6px); }
.ps-editor__starter-sheet { width: min(100%, 54rem); padding: clamp(1.25rem, 4vw, 2.75rem);
  background: var(--color-bg, #f4ede0); border: 2px solid var(--color-text, #18132a);
  box-shadow: 10px 10px 0 var(--color-text, #18132a); }
.ps-editor__starter-title { margin: 0 0 1.1rem; font-family: var(--font-heading, Georgia, serif);
  font-size: clamp(1.9rem, 4.5vw, 3rem); line-height: 1.05; letter-spacing: -0.015em; }
.ps-editor__starter-ask { display: flex; gap: 0.75rem; align-items: stretch; }
.ps-editor__starter-ask textarea { flex: 1; min-width: 0; resize: none; padding: 0.75rem 0.9rem;
  border: 2px solid var(--color-text, #18132a); background: var(--color-bg-subtle, #faf4e6); color: inherit;
  font: 500 1.1rem/1.4 var(--font-sans, system-ui, sans-serif); }
.ps-editor__starter-ask textarea:focus { outline: 3px solid var(--color-accent, #b8410c); outline-offset: 2px; }
.ps-editor__starter-go { flex: none; cursor: pointer; border: 0; padding: 0 1.3rem;
  font: 700 1rem/1.1 var(--font-sans, system-ui, sans-serif);
  background: var(--color-accent, #b8410c); color: var(--color-on-accent, #fff); }
.ps-editor__starter-go:hover { filter: brightness(1.08); }
.ps-editor__starter-said { min-height: 1.3em; margin: 0.5rem 0 0; font-size: 0.9rem; color: var(--color-text-muted, #443c54); }
.ps-editor__starter-or { display: none; margin: 1.6rem 0 0.9rem; font-size: 0.75rem; font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-text-muted, #443c54); }
.ps-editor__starter.has-samples .ps-editor__starter-or { display: block; }
.ps-editor__samples { --thumb: 238; display: grid; gap: 1.1rem 1.15rem; grid-template-columns: repeat(auto-fill, calc(var(--thumb) * 1px));
  justify-content: space-between; }
.ps-editor__sample { display: flex; flex-direction: column; gap: 0.45rem; padding: 0; border: 0; background: none;
  color: inherit; text-align: left; cursor: pointer; font: 600 0.9rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-editor__sample:disabled { cursor: progress; opacity: 0.6; }
.ps-editor__thumb { position: relative; display: block; overflow: hidden;
  width: calc(var(--thumb) * 1px); height: calc(var(--thumb) * 0.625px);
  border: 2px solid var(--color-text, #18132a); background: var(--color-bg-muted, #ebe2cb);
  transition: transform 140ms ease, box-shadow 140ms ease; }
.ps-editor__thumb iframe { position: absolute; inset: 0 auto auto 0; width: 1280px; height: 800px; border: 0;
  transform: scale(calc(var(--thumb) / 1280)); transform-origin: 0 0; pointer-events: none; }
.ps-editor__sample:hover .ps-editor__thumb, .ps-editor__sample:focus-visible .ps-editor__thumb {
  transform: translate(-3px, -3px); box-shadow: 5px 5px 0 var(--color-accent, #b8410c); }
.ps-editor__sample:focus-visible { outline: none; }
.ps-editor__sample:focus-visible .ps-editor__sample-name { text-decoration: underline; }
.ps-editor__starter-own { display: block; margin: 1.6rem 0 0 auto; padding: 0.3rem 0; cursor: pointer; border: 0;
  border-bottom: 2px solid var(--color-accent, #b8410c); background: none; color: inherit;
  font: 600 1rem/1.2 var(--font-sans, system-ui, sans-serif); }
@media (max-width: 760px) {
  .ps-editor__frame.is-live .ps-editor__starter:not([hidden]) { padding: 0; place-items: stretch; background: var(--color-bg, #f4ede0); }
  .ps-editor__starter-sheet { border: 0; box-shadow: none; padding: 1.4rem 1rem calc(1.4rem + env(safe-area-inset-bottom)); }
  .ps-editor__starter-ask { flex-direction: column; }
  .ps-editor__starter-ask textarea { font-size: 1rem; }
  .ps-editor__starter-go { padding: 0.8rem 1rem; }
  /* Two samples side by side, as wide as the screen allows. */
  .ps-editor__samples { --thumb: 168; gap: 0.9rem 0.7rem; grid-template-columns: repeat(2, calc(var(--thumb) * 1px)); justify-content: space-between; }
  .ps-editor__starter-own { margin: 1.4rem auto 0; }
}
/* A phone writes and watches at once: the stage a 16:9 strip under the bar,
   the outline below it, and three tools along the bottom, which open their
   panel over the outline and never over the stage. The editor is as tall as
   what the keyboard leaves visible. Controls use 1rem so iOS does not zoom. */
@media (max-width: 760px) {
  .ps-editor { inset: var(--ps-editor-top, 0px) 0 auto; height: var(--ps-editor-h, 100dvh); }
  .ps-editor__frame { position: relative;
    grid-template: "home make" auto "notice notice" auto "watch watch" auto "layers layers" auto "write write" minmax(0, 1fr) "tools tools" auto / minmax(0, 1fr) auto; }
  .ps-editor__bar { display: contents; }
  .ps-editor__home { grid-area: home; align-self: center; padding: 0.55rem 0.9rem; font-size: 1.2rem; }
  .ps-editor__make { grid-area: make; align-self: center; margin-right: 0.9rem; padding: 0.6rem 0.9rem; }
  .ps-editor__hint { display: none; }
  .ps-editor__notice { padding: 0.6rem 0.9rem; }
  .ps-editor__stage { inset: 0 auto auto 0; width: 640px; height: 360px;
    transform: scale(var(--ps-preview-scale, 0.6)); transform-origin: 0 0; }
  .ps-editor__watch { aspect-ratio: 16 / 9; overflow: hidden; border-top: 2px solid var(--color-text, #18132a); border-bottom: 2px solid var(--color-text, #18132a); }
  .ps-editor__write { border-right: 0; }
  .ps-editor__write textarea { font-size: 1rem; line-height: 1.5; padding: 0.5rem 0.9rem 1.5rem; }
  .ps-editor__label { padding: 0.5rem 0.9rem 0; }
  .ps-editor__tools { grid-area: tools; display: flex; gap: 0.5rem; padding: 0.5rem 0.9rem calc(0.5rem + env(safe-area-inset-bottom));
    border-top: 2px solid var(--color-text, #18132a); background: var(--color-bg, #f4ede0); }
  .ps-editor__tools .ps-editor__toggle { flex: 1; display: block; font-size: 1rem; padding: 0.5rem 0.4rem; }
  /* The panels: over the foot of the outline, full width, scrolling down. */
  .ps-editor__pictures, .ps-editor__looks { grid-area: write; align-self: end; z-index: 5; max-height: 100%;
    overflow: hidden auto; display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.8rem 0.9rem 1rem;
    background: var(--color-bg, #f4ede0); border-top: 2px solid var(--color-text, #18132a); border-bottom: 0;
    box-shadow: 0 -18px 30px -18px rgba(0, 0, 0, 0.35); }
  .ps-editor__pictures[hidden], .ps-editor__looks:not(.is-open) { display: none; }
  .ps-editor__pictures > *, .ps-editor__looks > * { flex: 1 1 100%; min-width: 0; }
  .ps-editor__effects > .ps-editor__effect { flex: 1 1 calc(50% - 0.3rem); }
  .ps-editor__effects > .ps-editor__set { flex-basis: 100%; }
  .ps-editor__start, .ps-editor__look select, .ps-editor__draw input { font-size: 1rem; padding: 0.5rem 0.6rem; }
  .ps-editor__look { justify-content: space-between; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
  .ps-editor__look select { flex: 1; max-width: 70%; }
  .ps-editor__group { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
  .ps-editor__group[hidden] { display: none; }
  .ps-editor__piece { width: auto; }
  .ps-editor__draw { order: 2; }
  .ps-editor__draw select { flex: 1 1 100%; }
  .ps-editor__access { order: 3; max-width: none; }
  .ps-editor__access-ask input { font-size: 1rem; }
  .ps-editor__draw input { flex: 1; width: auto; min-width: 0; }
  .ps-editor__said { flex-basis: 100%; max-width: none; }
  .ps-editor__writer .ps-editor__said { max-width: none; }
  .ps-editor__writer textarea { flex-basis: 100%; max-width: none; font-size: 1rem; }
  .ps-editor__draw { flex-wrap: wrap; }
}
`;

/**
 * The starter over an empty outline: describe the talk and the brain writes
 * it, or start from a published sample (the script adds them as pictures of
 * their opening), or start blank.
 */
function starter(): string {
  return `<section class="ps-editor__starter" data-starter role="dialog" aria-modal="true" aria-labelledby="ps-editor-starter-title"><div class="ps-editor__starter-sheet"><h2 class="ps-editor__starter-title" id="ps-editor-starter-title">What's your talk about?</h2><div class="ps-editor__starter-ask"><textarea data-starter-ask rows="2" maxlength="600" placeholder="A lesson on why the sky is dark" aria-label="Your talk in a sentence or two"></textarea><button type="button" class="ps-editor__starter-go" data-starter-write>Write it for me</button></div><p class="ps-editor__starter-said" data-starter-status aria-live="polite"></p><h3 class="ps-editor__starter-or">or start from one of these</h3><div class="ps-editor__samples" data-starter-examples></div><button type="button" class="ps-editor__starter-own" data-starter-own>or write your own →</button></div></section>`;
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
  return `<div class="ps-editor__pictures ps-editor__writer" id="ps-editor-writer" data-writer hidden><span class="ps-editor__set">Write it for me</span><textarea rows="2" maxlength="600" placeholder="Your talk in a sentence or two: what it argues, and for whom" aria-label="Describe your talk"></textarea><button type="button" class="ps-editor__toggle" data-writer-go>Write the outline</button><span class="ps-editor__said" data-writer-status aria-live="polite"></span><button type="button" class="ps-editor__toggle" data-writer-undo hidden>Put mine back</button></div>`;
}

/** The button that opens the drawer of effects. */
function effectsToggle(): string {
  return `<button class="ps-editor__toggle" type="button" data-effects-toggle aria-expanded="false" aria-controls="ps-editor-effects">Effects</button>`;
}

/** What each effect does, for the screen the caret is in. */
const EFFECTS = [
  ["counter", "Turn over", "This screen turns: its back says the other side"],
  ["context", "Context", "This screen sets the scene"],
  ["detail", "Detail", "Detail behind this screen, opened on request"],
  ["keep", "Keep in view", "The next words stay on the stage"],
] as const;

/** The drawer of effects: each acts on the screen being written. */
function effectsDrawer(): string {
  const buttons = EFFECTS.map(
    ([id, label, title]) =>
      `<button class="ps-editor__effect" type="button" data-effect="${id}" title="${escapeHtml(title)}">${escapeHtml(label)}</button>`,
  ).join("");
  const moves = SCREEN_MOVES.filter((move) => move !== "open")
    .map((move) => `<option value="${move}">${move.replace("-", " ")}</option>`)
    .join("");
  return `<div class="ps-editor__pictures ps-editor__effects" id="ps-editor-effects" data-effects hidden><span class="ps-editor__set">This screen</span>${buttons}<select class="ps-editor__start" data-effect="move" aria-label="How this screen arrives"><option value="">Arrives by…</option>${moves}</select></div>`;
}

/** The button that opens the drawer of drawn cut-outs. */
function picturesToggle(): string {
  return `<button class="ps-editor__toggle" type="button" data-pictures-toggle aria-expanded="false" aria-controls="ps-editor-pictures">Pictures</button>`;
}

/**
 * The drawer: one set of pieces at a time, each piece putting itself on the
 * screen being written. The drawn sets are here; the script adds the
 * brain's own sets before them.
 */
function pictures(): string {
  const options = CUTOUT_SETS.map(
    (set) =>
      `<option value="${escapeHtml(set.id)}">${escapeHtml(set.name)}</option>`,
  ).join("");
  const sets = CUTOUT_SETS.map(
    (set, index) =>
      `<div class="ps-editor__group" data-set="${escapeHtml(set.id)}"${index === 0 ? "" : " hidden"}>` +
      set.pieces
        .map(
          (piece) =>
            `<button class="ps-editor__piece" type="button" data-piece="${piece.id}" data-actor="${escapeHtml(piece.actor)}"><img src="${cutoutUrl(undefined, piece.id)}" data-src="${piece.id}" alt="">${escapeHtml(piece.name)}</button>`,
        )
        .join("") +
      "</div>",
  ).join("");
  const kinds = `<select class="ps-editor__start" data-draw-kind aria-label="What to draw"><option value="piece">A piece</option><optgroup label="A layer of scenery">${STRIP_DEPTHS.map((depth) => `<option value="strip ${depth}">Scenery, ${DEPTH_NAMES[depth]}</option>`).join("")}</optgroup></select>`;
  const draw = `<span class="ps-editor__draw" data-draw>${kinds}<input type="text" maxlength="300" placeholder="Or describe one to draw" aria-label="Describe a piece to draw"><button type="button" class="ps-editor__toggle">Draw it</button><span class="ps-editor__said" data-draw-status aria-live="polite"></span></span>`;
  const access = `<div class="ps-editor__access" data-draw-access hidden><p class="ps-editor__access-title">Drawing is free with your email.</p><span class="ps-editor__access-ask"><input type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" aria-label="Your email"><button type="button" class="ps-editor__toggle" data-access-send>Send me a link</button></span><p class="ps-editor__access-note">${escapeHtml(CONSENT_NOTICE.text)} <label><input type="checkbox" data-access-quiet> No news, thanks</label></p><p class="ps-editor__said" data-access-status aria-live="polite"></p></div>`;
  const drawn = `<div class="ps-editor__group" data-drawn hidden></div>`;
  return `<div class="ps-editor__pictures" id="ps-editor-pictures" data-pictures hidden><select class="ps-editor__start" data-set-pick aria-label="Which set of pieces">${options}</select>${draw}${access}${drawn}${sets}</div>`;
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
  const options = PICKABLE_STAGES.map(
    (stage) =>
      `<option value="${stage}">${stage[0]?.toUpperCase()}${stage.slice(1)}</option>`,
  ).join("");
  return `<label class="ps-editor__look">Stage <select data-stage-pick>${options}</select></label>`;
}

/** The paper it plays on: its stage's own, or one the format ships. */
function paperPicker(): string {
  const options = PAPERSTAGE_PAPERS.map(
    (paper) =>
      `<option value="${paper}">${paper[0]?.toUpperCase()}${paper.slice(1)}</option>`,
  ).join("");
  return `<label class="ps-editor__look">Paper <select data-paper-pick><option value="">The stage's own</option>${options}</select></label>`;
}

/**
 * The try page as an editor: the outline on the left, the stage playing it
 * on the right, and the one button that makes it a paperstage. It posts the
 * paste form's field, token and honeypot, so the forms engine handles the
 * post as it would its own.
 */
/** The scripts the editor runs, in order: the player, the live renderer, the editor. */
function editorScripts(): [string, string][] {
  return [
    ["paperstage.js", paperstageScript],
    ["live.js", paperstageLiveScript],
    ["editor.js", EDITOR_SCRIPT],
  ];
}

export function renderEditor(
  form: FormDefinition,
  options: FormRenderOptions,
): string {
  const draft = options.draft?.["markdown"];
  const text = typeof draft === "string" ? draft : "";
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
<form class="ps-editor__frame" method="post" action="${escapeHtml(form.path)}" accept-charset="UTF-8">
<header class="ps-editor__bar"><a class="ps-editor__home" href="/">Paperstage</a><p class="ps-editor__hint">Write on the left; it plays on the right. <code>##</code> starts a screen, <code>###</code> puts detail behind it.</p><div class="ps-editor__tools">${writerToggle()}${picturesToggle()}${effectsToggle()}${lookToggle()}</div><div class="ps-editor__looks" id="ps-editor-look" data-look>${stagePicker()}${paperPicker()}</div><button class="ps-editor__make" type="submit">${escapeHtml(form.submitLabel)}</button></header>
${notice}${text === "" ? starter() : ""}${writerDrawer()}${pictures()}${effectsDrawer()}<input type="hidden" name="token" value="${escapeHtml(options.token)}">
<label class="ps-editor__write"><span class="ps-editor__label">Your outline, in markdown</span><textarea name="markdown" required maxlength="${PASTE_MAX_LENGTH}" spellcheck="true">${escapeHtml(text)}</textarea></label>${inspectorPanel()}
<section class="ps-editor__watch" aria-label="How it plays"><div class="ps-editor__stage" data-paperstage-preview></div><p class="ps-editor__fallback">The stage plays here as you write.</p></section>${onStageStrip()}
<div class="ps-editor__trap" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off" value=""></label></div>
</form>${scripts}</div>`;
}
