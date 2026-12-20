import { ICONS, MODES_LOGIC } from "./modes";

/**
 * The script that runs the modes inside the editor's own, after the
 * inspector, the strip and the Screen panel: it uses their outline field,
 * stage, picking and sheets.
 */
export const MODES_SCRIPT: string = String.raw`
${MODES_LOGIC}
  const narrow = window.matchMedia?.("(max-width: 700px)");
  const onPhone = () => narrow?.matches ?? false;
  const mode = () => form.dataset.mode;
  // A wide screen shows the stage beside the outline; a phone, in Stage.
  const stageShown = () => !onPhone() || mode() === "stage";
  // While Play has the window, its player is not the editor's to move.
  const player = () => (playing ? null : window.paperstage);
  const talk = form.querySelector("[data-talk]");
  const talkEyebrow = form.querySelector("[data-talk-eyebrow]");
  const where = form.querySelector("[data-where]");
  const whereNum = form.querySelector("[data-where-num]");
  const whereName = form.querySelector("[data-where-name]");
  const stageScreen = form.querySelector("[data-stage-screen]");
  const stageNum = form.querySelector("[data-stage-num]");
  const stageName = form.querySelector("[data-stage-name]");
  const stageKind = form.querySelector("[data-stage-kind]");
  const stepLabel = form.querySelector("[data-step-label]");
  const stepGo = form.querySelector("[data-step-go]");
  const addPicture = form.querySelector("[data-add-picture]");
  const noteBox = form.querySelector("[data-stage-note]");
  const noteText = form.querySelector("[data-stage-note-text]");
  const film = form.querySelector("[data-film]");
  const detailsBox = form.querySelector("[data-stage-details]");
  const detailsList = form.querySelector("[data-details]");
  // The detail open on stage, if one is.
  let detailOpen = null;
  const menu = form.querySelector("[data-menu]");
  const menuToggle = form.querySelector("[data-menu-toggle]");
  const scrim = form.querySelector("[data-scrim]");
  const code = form.querySelector(".ps-editor__code");
  const KIND_NAMES = { claim: "Plain", context: "Sets the scene", counter: "Two sides" };
  const playIcon = stepGo?.innerHTML ?? "";
  const replayIcon = ${JSON.stringify(ICONS.replay)};
  // The step shown on the stage's screen, counted from its first.
  let press = 0;
  // Where the writer was when they went to the stage.
  let writeCaret = null;
  const current = () => screenAt(text.value, here()).screen;
  const labelOf = (screen) => {
    const label = player()?.screens?.[screen]?.label;
    if (label) return label;
    return screen === 0 ? talkTitle() : screenSettings(text.value, screenHome(text.value, screen)).label;
  };
  const talkTitle = () => {
    const front = FRONT.exec(text.value);
    const named = front && /^title:\s*["']?(.+?)["']?\s*$/m.exec(front[1]);
    if (named) return named[1];
    const heading = /^#[ \t]+(.+)$/m.exec(text.value);
    return heading ? heading[1].trim() : "";
  };

  // Sheets: on a phone every panel rises from the bottom, one at a time.
  const panels = [...drawers.map(([, panel]) => panel), menu].filter(Boolean);
  const toggles = new Map(drawers.map(([button, panel]) => [panel, button]));
  toggles.set(effects, stageScreen);
  toggles.set(drawer, addPicture);
  toggles.set(menu, menuToggle);
  const isOpen = (panel) => (panel === menu ? !menu.hidden : shown(panel));
  // On a wide screen a panel opens beside what opened it: a picture beside
  // itself on the stage, else beside its chip; a panel below or beside its button.
  const anchorOf = (panel) => {
    if (panel === inspector) {
      const actor = stage.querySelector(".ps-actor.is-picked img");
      const box = actor?.getBoundingClientRect();
      if (box && box.width > 0) return actor;
      return form.querySelector(".ps-editor__onstage li.is-picked") ?? watch;
    }
    if (panel === effects) return stageScreen;
    if (panel === drawer) return addPicture;
    return menuToggle;
  };
  const placePopover = (panel) => {
    if (onPhone() || !panel || !isOpen(panel)) return;
    const anchor = anchorOf(panel);
    if (!anchor) return;
    const frame = form.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const box = { x: a.left - frame.left, y: a.top - frame.top, w: a.width, h: a.height };
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const gap = 14;
    let x;
    let y;
    if (panel === effects || panel === inspector) {
      // Keep the whole drawing and its neighboring handles accessible.
      x = (panel === inspector ? watch.getBoundingClientRect().left - frame.left : box.x) - gap - width;
      y = box.y;
    } else if (panel === menu || panel === writer) {
      x = box.x + box.w - width;
      y = box.y + box.h + gap;
    } else {
      x = box.x + box.w + gap + width < frame.width - 12 ? box.x + box.w + gap : box.x - gap - width;
      y = box.y + box.h / 2 - height / 2;
    }
    x = Math.max(12, Math.min(x, frame.width - width - 12));
    y = Math.max(64, Math.min(y, frame.height - height - 16));
    panel.style.setProperty("--ps-pop-x", Math.round(x) + "px");
    panel.style.setProperty("--ps-pop-y", Math.round(y) + "px");
  };
  const placeAll = () => {
    for (const panel of panels) placePopover(panel);
    if (inspector && !inspector.hidden) placePopover(inspector);
  };
  window.addEventListener("resize", placeAll);
  const syncSheets = () => {
    const open = panels.some(isOpen);
    const picture = onPhone() && mode() === "stage" && inspector && !inspector.hidden;
    form.classList.toggle("has-sheet", open || picture);
    form.classList.toggle("is-light", !open && picture);
    // The Screen sheet leaves the stage in sight, to show what it changes.
    const watching = Boolean(effects) && isOpen(effects);
    form.classList.toggle("is-watching", watching);
    if (watching && onPhone() && watch)
      form.style.setProperty("--ps-stage-bottom", Math.round(watch.getBoundingClientRect().bottom - form.getBoundingClientRect().top) + "px");
    placeAll();
    for (const panel of panels) {
      const button = toggles.get(panel);
      if (button) button.setAttribute("aria-expanded", String(isOpen(panel)));
    }
    if (drawers.length) for (const [button, panel] of drawers) button.setAttribute("aria-expanded", String(isOpen(panel)));
    if (stageScreen) stageScreen.setAttribute("aria-expanded", String(effects ? isOpen(effects) : false));
    if (addPicture) addPicture.setAttribute("aria-expanded", String(form.querySelector('#ps-cues')?.open ?? false));
  };
  const closePicture = () => {
    if (!picked) return;
    inspector.querySelector("[data-insp-close]")?.click();
  };
  const closeSheets = () => {
    for (const panel of panels) {
      if (panel === menu) menu.hidden = true;
      else show(panel, false);
    }
    syncSheets();
  };
  // A sheet opened takes the focus, unless something in it has it already;
  // closed by hand, it gives the focus back to what opened it.
  let sheetFrom = null;
  const focusSheet = (panel) => {
    if (!panel || panel.contains(document.activeElement)) return;
    if (!panel.hasAttribute("tabindex")) panel.tabIndex = -1;
    panel.dataset.sheetFocus = "";
    panel.focus({ preventScroll: true });
  };
  const inSheet = (node) => [...panels, inspector].some((panel) => panel && panel.contains(node));
  const giveFocusBack = () => {
    const from = sheetFrom;
    sheetFrom = null;
    const active = document.activeElement;
    if (active && active !== document.body && !inSheet(active) && active.getClientRects().length > 0) return;
    const back = from && from.isConnected && from.getClientRects().length > 0 ? from : null;
    (back ?? (mode() === "stage" ? stageScreen : fieldNow()))?.focus({ preventScroll: true });
  };
  const openSheet = (panel) => {
    if (!panel) return;
    const open = isOpen(panel);
    closeSheets();
    if (open) return giveFocusBack();
    closePicture();
    if (panel === menu) menu.hidden = false;
    else show(panel, true);
    if (panel === effects) fillScreen();
    panel.scrollTop = 0;
    syncSheets();
    sheetFrom = toggles.get(panel) ?? anchorOf(panel);
    requestAnimationFrame(() => focusSheet(panel));
  };
  for (const [button] of drawers) button.addEventListener("click", syncSheets);
  menuToggle?.addEventListener("click", () => openSheet(menu));
  stageScreen?.addEventListener("click", () => openSheet(effects));
  scrim?.addEventListener("click", () => {
    closeSheets();
    closePicture();
    giveFocusBack();
  });
  form.addEventListener("click", (event) => {
    const close = event.target.closest && event.target.closest("[data-sheet-close]");
    if (!close) return;
    closeSheets();
    giveFocusBack();
  });
  // On a phone a sheet stands over the editor: Tab goes round inside it.
  const FOCUSABLE = "a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])";
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !onPhone()) return;
    const panel = panels.find(isOpen) ?? (picked && inspector && !inspector.hidden ? inspector : null);
    if (!panel) return;
    const items = [...panel.querySelectorAll(FOCUSABLE)].filter((one) => one.getClientRects().length > 0);
    // A picture's sheet goes round by its frame on the stage too, to place it by key.
    const frame = panel === inspector ? form.querySelector("[data-handles]") : null;
    if (frame && !frame.hidden) items.push(frame);
    const inside = (node) => panel.contains(node) || node === frame;
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!inside(active) || (event.shiftKey ? active === first || active === panel : active === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
  // The stage stays in sight above a picture's sheet.
  const measureStage = () => {
    if (!watch) return;
    const top = form.getBoundingClientRect().top;
    form.style.setProperty("--ps-stage-bottom", Math.round(watch.getBoundingClientRect().bottom - top) + "px");
  };
  afterInspect.push(() => {
    if (onPhone() && mode() === "stage" && picked) measureStage();
    syncSheets();
    // A picture picked where the focus had nowhere to stay, once what picked
    // it has closed: its sheet takes it.
    const lost = () => {
      const active = document.activeElement;
      return !active || active === document.body || active.getClientRects().length === 0;
    };
    const take = () => {
      if (!picked || !inspector || inspector.hidden || !lost()) return;
      sheetFrom = sheetFrom ?? addPicture;
      focusSheet(inspector);
    };
    take();
    requestAnimationFrame(take);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !(form.classList.contains("has-sheet") || picked)) return;
    closeSheets();
    closePicture();
    giveFocusBack();
  });
  // A closed picture leaves the caret on its screen, so it does not open again.
  inspector?.addEventListener("click", (event) => {
    if (!event.target.closest("[data-insp-close]")) return;
    // Beside the outline a picture closed while writing its line stays where the writer is.
    if (onPhone() ? mode() !== "stage" : document.activeElement === text) return;
    placeCaret(screenHome(text.value, current()));
    syncSheets();
  });

  // A press is stepped with − and +.
  inspector?.querySelectorAll('input[type="number"]').forEach((field) => {
    const step = (by, sign) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ps-stepper";
      button.textContent = sign;
      button.setAttribute("aria-label", by < 0 ? "One press earlier" : "One press later");
      button.addEventListener("click", () => {
        const low = Number(field.min) || 0;
        const high = Number(field.max) || 20;
        field.value = String(Math.max(low, Math.min(high, (Number(field.value) || 0) + by)));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      return button;
    };
    field.before(step(-1, "−"));
    field.after(step(1, "+"));
  });
  // The Write strip and the Stage header name the screen both modes are on.
  const fillNames = () => {
    const screen = current();
    const label = labelOf(screen);
    const title = talkTitle();
    if (talk) talk.textContent = title;
    if (talkEyebrow) talkEyebrow.textContent = title;
    if (whereNum) whereNum.textContent = screenNumber(screen);
    if (whereName) whereName.textContent = label;
    if (stageNum) stageNum.textContent = screenNumber(screen);
    if (stageName) stageName.textContent = label;
    if (stageKind) {
      const role = screenSettings(text.value, here()).attrs.role;
      stageKind.textContent = screen === 0 ? "Opening" : KIND_NAMES[typeof role === "string" ? role : "claim"] ?? "";
    }
    const kicker = effects?.querySelector(".ps-screen__name span");
    if (kicker) kicker.textContent = screen === 0 ? "The opening · 00" : "This screen · " + screenNumber(screen);
    const add = drawer?.querySelector("[data-add-eyebrow]");
    if (add) add.textContent = "Screen " + screenNumber(screen);
  };
  // How it looks, on the menu's tiles and swatches.
  const PAPER_NAMES = { "": "The stage's own", cream: "Cream", white: "White", kraft: "Kraft", black: "Black", indigo: "Indigo" };
  const fillLooks = () => {
    const look = named();
    const paper = namedPaper();
    menu?.querySelectorAll("[data-stage-tile]").forEach((tile) => tile.setAttribute("aria-pressed", String(tile.dataset.stageTile === look)));
    menu?.querySelectorAll("[data-paper-swatch]").forEach((swatch) => swatch.setAttribute("aria-pressed", String(swatch.dataset.paperSwatch === paper)));
    const name = menu?.querySelector("[data-paper-name]");
    if (name) name.textContent = PAPER_NAMES[paper] ?? paper;
  };
  menu?.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-stage-tile]");
    const swatch = event.target.closest("[data-paper-swatch]");
    if (tile && pick) {
      pick.value = tile.dataset.stageTile;
      pick.dispatchEvent(new Event("change"));
    } else if (swatch && paperPick) {
      paperPick.value = swatch.dataset.paperSwatch;
      paperPick.dispatchEvent(new Event("change"));
    } else if (event.target.closest("[data-menu-write]")) {
      openSheet(writer);
      writer?.querySelector("textarea")?.focus();
    } else if (event.target.closest("[data-menu-present]")) {
      closeSheets();
      player()?.openPresenter?.();
    } else if (event.target.closest("[data-menu-pdf]")) {
      closeSheets();
      player()?.savePdf?.();
    } else if (event.target.closest("[data-menu-video]")) {
      closeSheets();
      recordPlay();
    } else return;
    fillLooks();
  });

  // Stage: the screen at one of its steps, the later pictures faint.
  const stepsOf = (screen) => {
    const steps = player()?.steps ?? [];
    const out = [];
    steps.forEach((step, i) => {
      if (step.s === screen && step.recall === undefined) out.push(i);
    });
    return out;
  };
  const ghost = (steps) => {
    const p = player();
    if (!p?.layers) return;
    const at = p.position;
    const last = steps[steps.length - 1] ?? at;
    const face = p.step?.face ?? 0;
    for (const layer of p.layers) {
      if (layer.kind !== "actor" || !layer.node || !layer.body) continue;
      const later = layer.on > at && layer.on <= last && layer.face === face;
      layer.node.classList.toggle("is-later", later);
      if (later) layer.body.animate([{ transform: "none", visibility: "visible", opacity: 0.35 }], { duration: 0, fill: "forwards" });
    }
  };
  const fillFilm = () => {
    const p = player();
    if (!film || !p?.screens) return;
    const look = named();
    const poster = menu?.querySelector('[data-stage-tile="' + look + '"] .ps-poster') ?? menu?.querySelector(".ps-poster");
    const screens = p.screens.map((screen, i) => [i, screen]).filter(([, screen]) => screen.arrival !== undefined);
    const key = JSON.stringify([look, screens.map(([i]) => [i, labelOf(i)])]);
    if (film.dataset.key !== key) {
      film.dataset.key = key;
      film.replaceChildren(
        ...screens.map(([i]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.filmScreen = String(i);
          const mini = document.createElement("span");
          mini.className = "ps-film__mini";
          if (poster) {
            const copy = poster.cloneNode(true);
            const words = copy.querySelector(".ps-poster__title");
            if (words) words.textContent = labelOf(i);
            mini.append(copy);
          }
          const name = document.createElement("span");
          name.className = "ps-film__name";
          const number = document.createElement("b");
          number.textContent = screenNumber(i);
          name.append(number, labelOf(i));
          button.append(mini, name);
          return button;
        }),
      );
    }
    const screen = current();
    film.querySelectorAll("[data-film-screen]").forEach((button) => {
      const on = Number(button.dataset.filmScreen) === screen;
      button.setAttribute("aria-current", String(on));
      // Center horizontally without scrolling the step controls out of view.
      if (on && mode() === "stage") {
        const box = button.getBoundingClientRect();
        film.scrollLeft += box.left - film.getBoundingClientRect().left + (box.width - film.clientWidth) / 2;
      }
    });
  };
  const fillNote = () => {
    if (!noteBox || !noteText) return;
    const notes = player()?.screens?.[current()]?.node?.querySelector(":scope > .ps-notes");
    const said = notes ? notes.textContent.replace(/\s+/g, " ").trim() : "";
    noteText.textContent = said;
    noteBox.hidden = said === "";
  };
  // The details behind the screen, each opened on stage from here.
  const fillDetails = () => {
    if (!detailsBox || !detailsList) return;
    const list = player()?.screens?.[current()]?.details ?? [];
    detailsBox.hidden = list.length === 0;
    detailsList.replaceChildren(
      ...list.map((detail, d) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.detail = String(d);
        button.setAttribute("aria-pressed", String(detailOpen === d));
        button.textContent = detail.label || "More";
        return button;
      }),
    );
  };
  detailsList?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-detail]");
    const p = player();
    if (!button || !p) return;
    const d = Number(button.dataset.detail);
    if (detailOpen === d) {
      detailOpen = null;
      p.closeOverlays?.();
    } else {
      detailOpen = d;
      p.openDetail?.(d);
    }
    fillDetails();
  });
  const showStage = (animate) => {
    fillNames();
    const p = player();
    if (!stageShown() || !p?.steps) return;
    let screen = current();
    let steps = stepsOf(screen);
    if (steps.length === 0) {
      // An opening with nothing on it plays no step: the first screen that does.
      const first = p.screens.findIndex((one) => one.arrival !== undefined);
      if (first < 0) return;
      placeCaret(screenHome(text.value, first));
      screen = first;
      steps = stepsOf(first);
      fillNames();
    }
    press = Math.max(0, Math.min(press, steps.length - 1));
    if (detailOpen !== null && detailOpen >= (p.screens[screen]?.details?.length ?? 0)) detailOpen = null;
    if (p.position !== steps[press] || p.detail !== detailOpen) {
      p.go(steps[press], { animate: Boolean(animate) });
      if (detailOpen !== null) p.openDetail?.(detailOpen);
    }
    ghost(steps);
    if (stepLabel) stepLabel.innerHTML = "Step <b>" + (press + 1) + "</b> of " + steps.length;
    if (stepGo) {
      const last = press >= steps.length - 1;
      const arrival = steps.length === 1 && p.position > 0 && p.detail == null;
      stepGo.disabled = steps.length < 2 && !arrival;
      stepGo.innerHTML = last && !stepGo.disabled ? replayIcon : playIcon;
      stepGo.title = arrival ? "Replay the transition" : last ? "From the first step" : "Next step";
      stepGo.setAttribute("aria-label", stepGo.title);
    }
    fillNote();
    fillDetails();
    fillFilm();
    updateTools();
  };
  // Beside the outline the stage follows the caret: its step is the one the
  // stage was taken to.
  const pressShown = () => {
    if (onPhone()) return;
    const at = stepsOf(current()).indexOf(player()?.position ?? -1);
    if (at >= 0) press = at;
    detailOpen = player()?.detail ?? null;
  };
  afterPlay.push(() => {
    fillLooks();
    pressShown();
    showStage(false);
  });
  afterInspect.push(() => {
    if (onPhone()) return;
    pressShown();
    showStage(false);
  });
  stepGo?.addEventListener("click", () => {
    closePicture();
    detailOpen = null;
    const steps = stepsOf(current());
    if (steps.length === 1) return previewArrival();
    if (press >= steps.length - 1) {
      press = 0;
      showStage(false);
    } else {
      press += 1;
      showStage(true);
    }
  });
  const goTo = (screen, position) => {
    closeSheets();
    closePicture();
    placeCaret(screenHome(text.value, screen));
    press = Math.max(0, stepsOf(screen).indexOf(position));
    detailOpen = null;
    showStage(false);
    afterInspect.forEach((run) => run());
    // Beside the stage the outline shows the screen gone to.
    if (!onPhone()) reveal(screenHome(text.value, screen));
  };
  const goBy = (delta) => {
    const list = (player()?.screens ?? []).map((one, i) => (one.arrival !== undefined ? i : -1)).filter((i) => i >= 0);
    const next = list[list.indexOf(current()) + delta];
    if (next !== undefined) goTo(next);
  };
  // A Screen setting shown at once: the stage plays the step it changes,
  // then comes back to where the writer was. A look tilts the scenery.
  // The stage says it; the sheet says nothing.
  let showing = [];
  const stopShowing = () => {
    showing.forEach(clearTimeout);
    showing = [];
  };
  const playStep = (from, to) => {
    const p = player();
    stopShowing();
    p.go(from, { animate: false });
    showing.push(setTimeout(() => player() === p && p.go(to, { animate: true }), 450));
    showing.push(setTimeout(() => {
      if (player() !== p) return;
      p.go(stepsOf(current())[press] ?? from, { animate: false });
      showStage(false);
    }, 3400));
  };
  screenSet.push((button, was) => {
    const p = player();
    const screen = current();
    const steps = stepsOf(screen);
    if (!p?.steps || !steps.length) return;
    stopShowing();
    const view = button.dataset.screenView;
    if (view) {
      const now = p.screens?.[screen]?.viewIs ?? "level";
      if (!p.hasViews || !p.setView || was === now) return;
      p.setView(was, false);
      requestAnimationFrame(() => requestAnimationFrame(() => player() === p && p.setView(now, true)));
      return;
    }
    const all = p.steps;
    if (button.hasAttribute("data-screen-clear")) {
      const before = steps[0] - 1;
      if (before < 0 || all[before].s === screen) return;
      return playStep(before, steps[0]);
    }
    const kind = button.dataset.screenKind;
    if (kind === "counter") {
      const back = steps.find((i) => all[i].face === 1);
      const front = steps.filter((i) => all[i].face === 0).pop();
      if (back === undefined || front === undefined) return;
      return playStep(front, back);
    }
    if (!kind) return;
    const last = steps[steps.length - 1];
    const next = all.findIndex((step, i) => i > last && step.s !== screen && step.recall === undefined);
    if (next >= 0) playStep(last, next);
  });
  film?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-film-screen]");
    if (button) goTo(Number(button.dataset.filmScreen));
  });

  // Write: the outline, the line from the stage marked until it is touched.
  const hit = form.querySelector("[data-hit]");
  // The field the writer sees, and a place in it: the words alone while the
  // stage directions are hidden.
  const fieldNow = () => (wordsOn ? wordsField : text);
  const placeIn = (at) => (wordsOn ? toWords(text.value, at) : at);
  const measure = (at) => {
    const field = fieldNow();
    const mirror = document.createElement("div");
    const style = getComputedStyle(field);
    for (const name of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingLeft", "paddingRight", "tabSize"])
      mirror.style[name] = style[name];
    mirror.style.position = "absolute";
    mirror.style.visibility = "hidden";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.overflowWrap = "break-word";
    mirror.style.boxSizing = "border-box";
    mirror.style.width = field.clientWidth + "px";
    mirror.textContent = field.value.slice(0, at) + "\u200b";
    document.body.append(mirror);
    const bottom = mirror.scrollHeight;
    mirror.remove();
    return { bottom, line: parseFloat(style.lineHeight) || 24 };
  };
  let hitAt = null;
  const placeHit = () => {
    if (!hit || hitAt === null) return;
    const field = fieldNow();
    const at = placeIn(hitAt);
    const start = field.value.lastIndexOf("\n", at - 1) + 1;
    const newline = field.value.indexOf("\n", at);
    const end = newline === -1 ? field.value.length : newline;
    const first = measure(start);
    const top = first.bottom - first.line;
    const bottom = measure(end).bottom;
    hit.style.top = top - field.scrollTop + "px";
    hit.style.height = bottom - top + "px";
    hit.hidden = false;
  };
  const clearHit = () => {
    hitAt = null;
    if (hit) hit.hidden = true;
  };
  text.addEventListener("scroll", placeHit);
  text.addEventListener("focus", clearHit);
  text.addEventListener("input", clearHit);

  const setMode = (next) => {
    form.dataset.mode = next;
    form.querySelectorAll(".ps-modes [data-mode-to]").forEach((button) => {
      button.setAttribute("aria-checked", String(button.dataset.modeTo === next));
      button.tabIndex = button.dataset.modeTo === next ? 0 : -1;
    });
  };
  const toStage = () => {
    if (mode() === "stage") return;
    const sameScreen = writeCaret !== null && screenAt(text.value, writeCaret).screen === current();
    writeCaret = here();
    clearHit();
    if (typingIn()) document.activeElement.blur();
    closeSheets();
    setMode("stage");
    // A caret on a picture's line would open its sheet: the stage opens on the screen.
    if (actorAt(text.value, here())) placeCaret(screenHome(text.value, current()));
    if (!sameScreen) press = 0;
    detailOpen = null;
    inspect();
    showStage(false);
  };
  const toWrite = (at, mark) => {
    const screen = current();
    closeSheets();
    closePicture();
    setMode("write");
    const back = writeCaret !== null && screenAt(text.value, writeCaret).screen === screen ? writeCaret : screenHome(text.value, screen);
    const target = at ?? back;
    writeCaret = target;
    placeCaret(target);
    fillNames();
    requestAnimationFrame(() => {
      reveal(target);
      if (mark) {
        hitAt = target;
        placeHit();
      } else clearHit();
    });
  };
  form.addEventListener("click", (event) => {
    const button = event.target.closest && event.target.closest("[data-mode-to]");
    if (!button) return;
    if (button.dataset.modeTo === "stage") toStage();
    else if (mode() !== "write") toWrite(null, false);
  });
  // The switch is one choice of two: an arrow key picks the other, and the focus goes with it.
  form.querySelector(".ps-modes")?.addEventListener("keydown", (event) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const other = form.querySelector('.ps-modes [data-mode-to="' + (mode() === "stage" ? "write" : "stage") + '"]');
    other?.click();
    other?.focus();
  });

  // On the stage a swipe goes to the next or previous screen; a tap on its
  // words writes them. A picture is picked as before.
  let swipe = null;
  // The words tapped: written once the tap's click has landed, so it never
  // lands on the outline and brings the keyboard up.
  let tapped = null;
  const onStage = (event) =>
    stageShown() && !document.fullscreenElement && !(event.target.closest && event.target.closest(".ps-actor img, button, a, summary, textarea"));
  watch?.addEventListener("pointerdown", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    swipe = { x: event.clientX, y: event.clientY };
  }, true);
  watch?.addEventListener("pointerup", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return goBy(dx < 0 ? 1 : -1);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 10) return;
    tapped = "";
    const block = event.target.closest && event.target.closest("h1, h2, h3, h4, p, li, blockquote, figcaption, td, th");
    if (!block || !stage.contains(block) || block.closest(".ps-notes")) return;
    tapped = block.textContent || "";
  }, true);
  watch?.addEventListener("click", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    if (tapped === null) return;
    const words = tapped;
    tapped = null;
    if (picked) return closePicture();
    if (words !== "") {
      const block = event.target.closest('h1,h2,h3,h4,p,li,figcaption');
      if (block && onPhone()) editLine(block);
      else if (event.detail < 2) toWrite(wordsAt(text.value, current(), words), true);
    }
  }, true);

  // While the keyboard is up, only the outline shows, the caret's line in it.
  const keepCaret = () => {
    if (!typingIn()) return;
    const field = fieldNow();
    const box = measure(field.selectionStart);
    const top = box.bottom - box.line;
    if (top < field.scrollTop || box.bottom > field.scrollTop + field.clientHeight)
      field.scrollTop = Math.max(0, box.bottom - field.clientHeight / 2);
  };
  const typing = () => {
    const up = onPhone() && mode() === "write" && typingIn() && Boolean(viewport) && viewport.height < window.innerHeight - 120;
    if (form.classList.contains("is-typing") === up) return;
    form.classList.toggle("is-typing", up);
    requestAnimationFrame(keepCaret);
  };
  viewport?.addEventListener("resize", typing);
  text.addEventListener("focus", () => setTimeout(typing, 300));
  text.addEventListener("blur", typing);
  // Writing in Write follows the caret into its screen.
  document.addEventListener("selectionchange", () => {
    if (typingIn() && mode() === "write") fillNames();
  });
  // A form sent from the stage with no outline shows the outline to fill.
  form.addEventListener("invalid", () => {
    if (mode() === "stage") toWrite(null, false);
  }, true);
  // The stage's own keys, and presenting, move it without the editor: the
  // editor then takes up the screen and step the stage stands at.
  const followPlayer = () => {
    const p = player();
    const step = p?.steps?.[p.position];
    if (!step || !stageShown() || document.fullscreenElement) return;
    if (step.s !== current()) {
      closePicture();
      placeCaret(screenHome(text.value, step.s));
      if (!onPhone()) reveal(screenHome(text.value, step.s));
    }
    const at = stepsOf(step.s).indexOf(p.position);
    if (at >= 0) press = at;
    detailOpen = p.detail ?? null;
    showStage(false);
    afterInspect.forEach((run) => run());
  };
  const STAGE_KEYS = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", " ", "PageDown", "PageUp", "Home", "End"];
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || "")) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (STAGE_KEYS.includes(event.key) || /^[0-9]$/.test(event.key)) setTimeout(followPlayer, 0);
  });
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement) return;
    if (player()?.mode === "present") player().setMode?.("reading");
    followPlayer();
  });
  // A screen with a detail already has one: its card goes to it.
  effects?.addEventListener("click", (event) => {
    const card = event.target.closest && event.target.closest("[data-screen-detail]");
    if (!card || card.getAttribute("aria-pressed") !== "true") return;
    event.stopPropagation();
    const bounds = screenBounds(text.value, current());
    const first = bounds && headings(text.value).find((h) => h.level === 3 && h.at > bounds.start && h.at < bounds.end);
    if (first) toWrite(first.at, true);
  }, true);
  narrow?.addEventListener?.("change", () => {
    closeSheets();
    showStage(false);
  });
  setMode("write");
  fillLooks();
  fillNames();
`;
