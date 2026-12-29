/**
 * The brain writing an outline in the editor, and the starter over an
 * empty one. Parts of the editor's script, which runs them in its own scope.
 */
import { PHONE_QUERY } from "@brains/paperstage-format";
import { IMPORT_SCRIPT } from "./import";
import { WRITE_PATH } from "./outline";
import { START_SCRIPT } from "./starters";
import { PASTE_PAGE_PATH } from "./state";

/**
 * The brain writing an outline from the talk described, put in as one edit
 * the browser can undo.
 */
export const WRITING_LOGIC: string = `  let edited = false;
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
    spent: "Writing is paused: this site's writing budget is used up for now.",
    unavailable: "Writing is not available here.",
    invalid: "Say in a sentence or two what your talk is about.",
    failed: "That one did not come out. Try describing your talk differently.",
    stalled: "That one is taking too long. Try again later.",
  };
  const writing = (busy, say) => {
    if (writeGo) writeGo.disabled = busy;
    if (writeSay) writeSay.textContent = say;
    if (!busy) stopWriteClock();
  };
  // While it writes, the clock counts every second from the moment it was
  // asked; the answers only say whether it is waiting for a turn.
  let writeClock = 0;
  let writeSince = 0;
  let writeAnswer = { status: "writing" };
  const tickWriting = () => {
    if (writeGo) writeGo.disabled = true;
    if (writeSay) writeSay.textContent = waitSay(writeAnswer, "Writing", writeSince, Date.now(), "about 15 seconds");
  };
  const stopWriteClock = () => {
    clearInterval(writeClock);
    writeClock = 0;
  };
  const startWriteClock = () => {
    stopWriteClock();
    writeSince = Date.now();
    writeAnswer = { status: "writing" };
    tickWriting();
    writeClock = setInterval(tickWriting, 1000);
  };
  // A first draft asked for on the start screen that did not come goes back
  // there, saying why, with the topic still in its field.
  let writeFromStarter = false;
  let backToStarter = () => false;
  const writeFailed = (say) => {
    writing(false, say);
    const to = writeFailTo(writeFromStarter, text.value.trim() !== "");
    writeFromStarter = false;
    if (to === "starter") backToStarter(say);
  };
  // The whole outline replaced as one edit the browser can undo.
  const replaceAll = (outline) => {
    let typed = false;
    if (!wordsOn) {
      text.focus({ preventScroll: true });
      text.select();
      typed = document.execCommand?.("insertText", false, outline);
    }
    if (!typed || text.value !== outline) text.setRangeText(outline, 0, text.value.length, "start");
    placeCaret(0);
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
  // Asks every few seconds while the job is alive, as drawing does.
  const waitWritten = (id, since) =>
    new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => fetch("${WRITE_PATH}/" + id, { cache: "no-store" }))
      .then(
        (response) => (response.ok ? response.json() : { status: "failed" }),
        () => ({ status: "offline" }),
      )
      .then((answer) => {
        if (answer.status === "written" && typeof answer.outline === "string") {
          writeFromStarter = false;
          return written(answer.outline);
        }
        if (answer.status === "failed" || answer.status === "written") return writeFailed(WRITE_SAYS.failed);
        if (Date.now() - since > WAIT_LIMIT_MS) return writeFailed(WRITE_SAYS.stalled);
        // Out of the queue, the clock starts again from when it began.
        if (answer.status === "writing" && writeAnswer.status === "waiting") writeSince = Date.now();
        if (answer.status === "waiting" || answer.status === "writing") writeAnswer = answer;
        return waitWritten(id, since);
      });
  const askWrite = () => {
    const prompt = writeAsk?.value.trim() ?? "";
    if (prompt.length < 10) return writing(false, WRITE_SAYS.invalid);
    startWriteClock();
    fetch("${WRITE_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt, stage: named() }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (!ok) return writeFailed(WRITE_SAYS[answer.error] ?? WRITE_SAYS.failed);
        return waitWritten(answer.id, Date.now());
      })
      .catch(() => writeFailed(WRITE_SAYS.failed));
  };
  writeGo?.addEventListener("click", () => {
    writeFromStarter = false;
    askWrite();
  });`;

/**
 * The starter over an empty outline: the talk described, a sample to start
 * from, or a blank page.
 */
export const STARTER_LOGIC: string = `  // The starter, over an empty outline: the talk described, a sample to
  // start from, or a blank page with a title to type over.
  const starter = form.querySelector("[data-starter]");
  let closeStarter = () => {};
  if (starter) {
    const cards = starter.querySelector("[data-starter-examples]");
    const ask = starter.querySelector("[data-starter-ask]");
    const say = starter.querySelector("[data-starter-status]");
    let letBack = () => {};
    const close = () => {
      starter.hidden = true;
      form.classList.remove("is-starting");
      letBack();
    };
    closeStarter = close;
    // The import sheet and its scrim open over the start screen: they stay
    // within reach, and the start screen goes inert behind them instead.
    const overStarter = [...document.querySelectorAll("[data-import-sheet], [data-import-scrim]")];
    const openStarter = () => {
      starter.hidden = false;
      form.classList.add("is-starting");
      letBack = inertAround(starter, overStarter);
    };
    openStarter();
    backToStarter = (message) => {
      if (!starter.hidden || text.value.trim() !== "") return false;
      if (writer && !writer.hidden) writerToggle?.click();
      openStarter();
      if (say) say.textContent = message;
      ask?.focus({ preventScroll: true });
      return true;
    };
    const from = new URLSearchParams(location.search).get("from");
    const source = from && /^[a-z0-9-]+$/.test(from) ? from : null;
    // An explicit example opens straight into the editor, not the prompt.
    if (!source) requestAnimationFrame(() => ask?.focus({ preventScroll: true }));
    // Each sample is pictured by its poster; a wide screen with a pointer
    // plays its opening over it. A phone never loads one: six live openings
    // at a screen's size closed the tab on an iPhone.
    const phone = window.matchMedia?.(${JSON.stringify(PHONE_QUERY)}).matches ?? true;
    fetch("${PASTE_PAGE_PATH}/examples.json")
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => {
        for (const example of list) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "ps-card ps-editor__sample";
          card.dataset.slug = example.slug;
          // Its poster shows its title; the name is said, not printed twice.
          card.setAttribute("aria-label", example.title);
          const thumb = document.createElement("span");
          thumb.className = "ps-editor__thumb";
          // The card is named by its caption: the poster's title would say it twice.
          thumb.setAttribute("aria-hidden", "true");
          thumb.innerHTML = typeof example.poster === "string" ? example.poster : "";
          if (!phone) {
            const frame = document.createElement("iframe");
            frame.src = "${PASTE_PAGE_PATH}/opening/" + example.slug;
            frame.loading = "lazy";
            frame.tabIndex = -1;
            frame.title = "";
            frame.setAttribute("aria-hidden", "true");
            thumb.append(frame);
          }
          card.append(thumb);
          cards.append(card);
        }
        starter.classList.toggle("has-samples", list.length > 0);
      })
      .catch(() => {});
    let opening = 0;
    const openExample = (slug, card) => {
      const request = ++opening;
      if (card) card.disabled = true;
      if (say) say.textContent = "Opening the example…";
      fetch("${PASTE_PAGE_PATH}/source/" + slug + ".md")
        .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
        .then((outline) => {
          // A slow response must not replace a newer choice or words already typed.
          if (starter.hidden || request !== opening || text.value.trim()) return;
          if (!outline.trim()) throw new Error("Empty example");
          close();
          text.value = outline;
          baseline = outline;
          edited = false;
          placeCaret(0);
          text.scrollTop = 0;
          play();
          const copy = form.querySelector("[data-example-copy]");
          if (copy) copy.hidden = false;
          const address = new URL(location.href);
          const position = Number(address.searchParams.get("step")) - 1;
          const step = !card && player()?.steps?.[position];
          address.searchParams.delete("from");
          address.searchParams.delete("step");
          history.replaceState(null, "", address.pathname + address.search + address.hash);
          if (step) {
            if (onPhone()) toStage();
            goTo(step.s, position);
          } else (wordsOn ? wordsField : text).focus({ preventScroll: true });
          teachFirstEdit();
        })
        .catch(() => {
          if (!starter.hidden && request === opening && say)
            say.textContent = "This example could not be opened. Try again, or choose another way to start.";
        })
        .finally(() => { if (card) card.disabled = false; });
    };
    cards?.addEventListener("click", (event) => {
      const card = event.target.closest("[data-slug]");
      if (card) openExample(card.dataset.slug, card);
    });
${START_SCRIPT}
    if (source) openExample(source);
    const own = () => {
      close();
      const title = "Your talk's title";
      text.value = "# " + title + "\\n\\nWhat it is about, in a line.\\n\\n## The first screen\\n\\nWhat you say on it.\\n";
      baseline = text.value;
      text.focus();
      text.setSelectionRange(2, 2 + title.length);
      text.scrollTop = 0;
      play();
      // With the stage directions hidden the words' own field is the one to type in.
      if (wordsOn) wordsField.focus();
    };
    starter.querySelector("[data-starter-own]")?.addEventListener("click", own);
${IMPORT_SCRIPT}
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
      writeFromStarter = true;
      askWrite();
      // The focus goes with the words, to the drawer that says how the writing goes.
      writeAsk?.focus({ preventScroll: true });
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
  }`;
