import { POSE_LOGIC } from "./pose";

/** Plain browser JavaScript, run after OUTLINE_LOGIC. */
export const PLACING_LOGIC: string = String.raw`
${POSE_LOGIC}
// A picture put on the caret's screen leaves with it, unless the screen
// sets the scene: whatever its set kept is let go.
function newPicture(text, at, actor) {
  if (!/^<!--\s*\.actor\b/.test(actor)) return actor;
  if (screenSettings(text, at).attrs.role === "context") return actor;
  return readActor(actor).keep ? writeActor(actor, { keep: null }) : actor;
}
`;

/** The frame round the picked picture, its corners to pull, and how to move it. */
export function placingHandles(): string {
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"]
    .map(
      (corner) =>
        `<button type="button" class="ps-handles__corner" data-handle="${corner}" aria-label="Pull to size" tabindex="-1"></button>`,
    )
    .join("");
  return `<div class="ps-handles" data-handles tabindex="0" role="group" aria-label="The picture's place: arrow keys move it, + and − size it" hidden>${corners}<button type="button" data-tie aria-label="Connect this picture" title="Drag to another picture, or click to connect">○─○</button></div><img alt="" class="ps-ghost" data-ghost hidden><span class="ps-wire" data-wire hidden></span><p class="ps-handles__how" data-handles-how hidden>Drag to move · pull a corner to size</p>`;
}

export const PLACING_CSS = `
.ps-handles { position: absolute; z-index: 4; pointer-events: none; border: 2px solid var(--color-accent, #b8410c); border-radius: 2px; }
.ps-handles[hidden], .ps-handles__how[hidden] { display: none; }
.ps-handles:focus-visible { outline: 2px solid var(--color-accent, #b8410c); outline-offset: 3px; box-shadow: 0 0 0 5px var(--ps-accent-soft, transparent); }
.ps-handles__corner { position: absolute; width: 1.5rem; height: 1.5rem; margin: -0.75rem; padding: 0; border: 0; background: none;
  pointer-events: auto; cursor: nwse-resize; touch-action: none; }
.ps-handles__corner::after { content: ""; position: absolute; inset: 0.3rem; border-radius: 50%; background: #fff;
  border: 2px solid var(--color-accent, #b8410c); box-shadow: 0 1px 3px rgb(0 0 0 / 0.35); }
.ps-handles__corner[data-handle="top-left"] { left: 0; top: 0; }
.ps-handles__corner[data-handle="top-right"] { right: 0; top: 0; cursor: nesw-resize; }
.ps-handles__corner[data-handle="bottom-left"] { left: 0; bottom: 0; cursor: nesw-resize; }
.ps-handles__corner[data-handle="bottom-right"] { right: 0; bottom: 0; }
.ps-handles__how { position: absolute; z-index: 5; left: 50%; top: 0.6rem; transform: translateX(-50%); margin: 0; pointer-events: none;
  padding: 0.3rem 0.7rem; border-radius: 999px; background: rgb(24 19 42 / 0.82); color: #fff; white-space: nowrap;
  font: 500 0.75rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__stage .paperstage.is-live .ps-actor > .ps-body > img { cursor: grab; touch-action: none; }
.ps-editor__frame.is-placing .ps-editor__stage .paperstage.is-live .ps-actor.is-picked > .ps-body > img { cursor: grabbing; }
.ps-step [data-undo-move] { background: none; border: 0; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
`;

/** Preview a gesture on the existing layer. Only release writes Markdown. */
export const PLACING_SCRIPT: string = String.raw`
  const handles = form.querySelector('[data-handles]');
  const handlesHow = form.querySelector('[data-handles-how]');
  const imprint = watch.querySelector('[data-ghost]');
  const leaveImprint = (actor) => {
    const image=actor.querySelector(':scope > .ps-body > img:not([hidden])');
    if(!image || !imprint.hidden)return;
    const r=image.getBoundingClientRect(), b=watch.getBoundingClientRect();
    imprint.src=image.currentSrc || image.src;
    Object.assign(imprint.style,{width:r.width+'px',height:r.height+'px',left:r.left-b.left+'px',top:r.top-b.top+'px'});
    imprint.hidden=false;
  };
  const undoMove = form.querySelector('[data-undo-move]');
  const pickedActor = () => picked && stage.querySelector('.ps-actor.is-picked:is(.is-on,.is-later)');
  let gesture = null, previousMove = null;
  const frameHandles = () => {
    const actor = pickedActor();
    const box = actor?.getBoundingClientRect();
    handles.hidden = !box?.width || !stageShown() || player()?.detail != null;
    handlesHow.hidden = handles.hidden || Boolean(previousMove && !gesture);
    if (handles.hidden) return;
    const frame = watch.getBoundingClientRect();
    // Leave a draggable center even on the smallest touch targets.
    const width = Math.max(46, box.width), height = Math.max(46, box.height);
    handles.style.left = box.left - frame.left + (box.width - width) / 2 + 'px';
    handles.style.top = box.top - frame.top + (box.height - height) / 2 + 'px';
    handles.style.width = width + 'px';
    handles.style.height = height + 'px';
    handles.querySelector('[data-tie]').classList.toggle('on-left',box.right>frame.right-48);
    if (!gesture) handlesHow.textContent = 'Drag to move · pull a corner to size';
  };
  const settleHandles = () => {
    frameHandles();
    requestAnimationFrame(frameHandles);
    setTimeout(frameHandles, 350);
    setTimeout(frameHandles, 900);
  };
  // Remounting after every edit must not replay a set's opening animation
  // or measure threads against a half-entered cutout. Step and Play still animate.
  const settleStage = (p = player()) => {
    if (!p) return;
    for (const a of p.root.getAnimations({ subtree: true })) {
      if (a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
    }
    p.routeThreads();
  };
  afterInspect.push(settleHandles);
  afterPlay.push(() => {
    settleStage();
    if (previousMove?.after !== text.value) previousMove = null;
    undoMove.hidden = !previousMove;
    settleHandles();
  });
  stage.addEventListener('load', frameHandles, true);
  window.addEventListener('resize', settleHandles);

  // Transparent margins (especially a full-stage foreground) must not
  // steal a smaller picture behind them. Foreign images may taint canvas.
  const probe = document.createElement('canvas');
  probe.width = probe.height = 11;
  const ink = probe.getContext('2d', { willReadFrequently: true });
  const pictureAt = (x, y) => {
    for (const img of document.elementsFromPoint(x, y)) {
      if (!img.matches('.ps-actor:is(.is-on,.is-later) > .ps-body > img:not([hidden])') || !stage.contains(img) || !img.naturalWidth) continue;
      const box = img.getBoundingClientRect();
      try {
        ink.clearRect(0, 0, 11, 11);
        ink.drawImage(img, 5 + box.left - x, 5 + box.top - y, box.width, box.height);
        const pixels = ink.getImageData(0, 0, 11, 11).data;
        if (!pixels.some((v, i) => i % 4 === 3 && v > 48)) continue;
      } catch { probe.width = 11; }
      return img.closest('.ps-actor');
    }
    return null;
  };
  // Coordinates are relative to the level stage, or to the actual drawing
  // supporting a nested cutout. Both boxes include the phone preview scale.
  const placement = () => {
    const p = player(), actor = pickedActor();
    if (!actor || !p?.step || p.detail != null) return null;
    settleStage();
    const parent = actor.parentElement.closest('.ps-actor');
    const space = (parent || p.stage).getBoundingClientRect();
    const box = actor.getBoundingClientRect();
    if (!space.width || !space.height || !box.width) return null;
    const [px, py] = picturePivot(actor.dataset.pivot);
    const pinX = box.left + box.width * px / 100, pinY = box.top + box.height * py / 100;
    const [x, y] = actor.dataset.at ? actor.dataset.at.split(' ').map(parseFloat) :
      [100 * (pinX - space.left) / space.width, 100 * (pinY - space.top) / space.height - (parent ? 0 : 100 * p.viewNow() / p.stage.clientHeight)];
    const bottom = parseFloat(getComputedStyle(p.stage).getPropertyValue('--ps-words-bottom')) || 0;
    const minY = actor.hasAttribute('data-fit') ? Math.min(y, 100 * (bottom + 32 - p.viewTarget) / p.stage.clientHeight) : 0;
    const visible = 100 * box.width / space.width;
    const width = actor.style.width.endsWith('%') ? parseFloat(actor.style.width) : visible;
    return { actor, space, parent, pinX, pinY, px, py, x, y, minY, width, visible,
      step: p.step, line: picked, text: text.value, original: actor.style.cssText, at: actor.dataset.at };
  };
  const moveFields = (g, dx, dy) => ({ at: percent(g.x + dx) + '% ' + percent(g.y + dy, Math.max(0, g.minY)) + '%' });
  const sizeFields = (g, factor) => ({ width: percent((factor < 1 ? g.visible : g.width) * factor, 1) + '%' });
  const commitMove = (g, fields) => {
    if (text.value !== g.text || picked?.start !== g.line.start || player()?.step !== g.step) return;
    const next = placePose(g.text, g.line, g.step, fields);
    if (!next || next.text === g.text) return;
    previousMove = { before: g.text, after: next.text, start: g.line.start, caret: here(), position: player().position };
    const later = screenAt(g.text,g.line.start).screen !== g.step.s || g.step.beat > (Number(readActor(g.line.source).beat)||0);
    stagePick = next.actorStart;
    rewrite(next.text, next.caret);
    guideMoved(later);
    reveal(next.caret);
    handles.focus({ preventScroll: true });
  };
  undoMove.addEventListener('click', () => {
    if (previousMove?.after !== text.value) return;
    const last = previousMove;
    previousMove = null;
    if (player()?.position !== last.position) goTo(player().steps[last.position].s, last.position);
    stagePick = last.start;
    rewrite(last.before, last.caret);
    handles.focus({ preventScroll: true });
  });
  const fingers = new Map();
  const apart = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const restorePose = (g) => {
    g.actor.style.cssText = g.original;
    if (g.at) g.actor.dataset.at = g.at;
    else delete g.actor.dataset.at;
    player()?.routeThreads();
  };
  const finishMove = (save) => {
    const g = gesture;
    if (!g) return;
    gesture = null;
    resumePreview();
    for (const id of fingers.keys()) if (watch.hasPointerCapture(id)) watch.releasePointerCapture(id);
    fingers.clear();
    form.classList.remove('is-placing');
    imprint.hidden=true;
    restorePose(g);
    if (save && g.fields) commitMove(g, g.fields);
    else if (save && !g.corner && !g.span && !g.moved) {
      justPlacing = false;
      inspect();
    }
    settleHandles();
  };
  form.addEventListener('pointerdown', (event) => {
    if (!watch.contains(event.target) || !stageShown() || event.button !== 0 || playing || player()?.detail != null) return;
    if(!gesture && event.target.closest('[data-tie],textarea'))return;
    const corner = event.target.closest('[data-handle]');
    if (!gesture) {
      if (!corner && !event.target.closest('.ps-actor img')) return;
      event.stopPropagation();
      const node = corner ? pickedActor() : pictureAt(event.clientX, event.clientY);
      const layer = player()?.layers.find((one) => one.node === node);
      const found = layer && sourceFor(layer);
      if (!found) return;
      pickPicture(found, true);
      const g = placement();
      if (!g) return;
      gesture = { ...g, x0: event.clientX, y0: event.clientY, corner };
      handles.focus({ preventScroll: true });
    } else if (fingers.size >= 2) return;
    event.stopPropagation();
    event.preventDefault();
    watch.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) gesture.span = apart() || 1;
  }, true);
  watch.addEventListener('pointermove', (event) => {
    const g = gesture;
    if (!g || !fingers.has(event.pointerId)) return;
    if (!g.actor.isConnected || player()?.step !== g.step) return finishMove(false);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const dx = event.clientX - g.x0, dy = event.clientY - g.y0;
    const vx = g.x0 - g.pinX, vy = g.y0 - g.pinY;
    const factor = g.span ? apart() / g.span : 1 + (dx * vx + dy * vy) / Math.max(1, vx * vx + vy * vy);
    if (g.span ? Math.abs(1 - factor) < 0.02 : Math.hypot(dx, dy) < 3) {
      if (g.fields) { g.fields = null; imprint.hidden=true; restorePose(g); frameHandles(); }
      return;
    }
    leaveImprint(g.actor);
    g.moved = true;
    form.classList.add('is-placing');
    const style = g.actor.style;
    if (g.corner || g.span) {
      if (g.fields?.at) restorePose(g);
      g.fields = sizeFields(g, factor);
      style.width = g.fields.width;
      handlesHow.textContent = 'Width ' + g.fields.width;
    } else {
      g.fields = moveFields(g, dx * 100 / g.space.width, dy * 100 / g.space.height);
      const [x, y] = g.fields.at.split(' ');
      style.inset = 'auto';
      style.left = x;
      style.top = g.parent ? y : 'calc(var(--ps-frame-top,0px) + var(--ps-stage-h,100%) * ' + parseFloat(y) / 100 + ')';
      style.transform = 'translate(-' + g.px + '%, -' + g.py + '%)';
      g.actor.dataset.at = handlesHow.textContent = g.fields.at;
    }
    if (g.actor.hasAttribute('data-fit')) player().markWords();
    player().routeThreads();
    frameHandles();
  });
  watch.addEventListener('pointerup', (event) => {
    if (!fingers.has(event.pointerId)) return;
    event.stopPropagation();
    finishMove(true);
  }, true);
  for (const kind of ['pointercancel', 'lostpointercapture']) watch.addEventListener(kind, (event) => {
    if (fingers.has(event.pointerId)) finishMove(false);
  });
  window.addEventListener('blur', () => finishMove(false));
  window.addEventListener('resize', () => finishMove(false));
  window.addEventListener('keydown', (event) => {
    if (!gesture) return;
    finishMove(false);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  handles.addEventListener('keydown', (event) => {
    if (gesture || event.altKey) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key === 'z' && !event.shiftKey && previousMove) { event.preventDefault(); undoMove.click(); }
      return;
    }
    const by = event.shiftKey ? 5 : 1;
    const dir = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[event.key];
    if (!dir && !['+', '=', '-', '−'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const g = placement();
    if (g) commitMove(g, dir ? moveFields(g, ...dir) : sizeFields(g, ['+', '='].includes(event.key) ? 1.1 : 0.9));
  });
`;
