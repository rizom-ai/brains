import { ICONS } from "./modes";

/**
 * Play: the draft plays over the whole window as its made page plays it,
 * from the screen being written, without being made or sent. Closing it
 * leaves the editor on the screen the stage ended on. A fixed overlay rather
 * than the browser's full screen, which an iPhone gives only to video.
 */

/** Play, beside ⋯ in the bar. */
export function playButton(): string {
  return `<button type="button" class="ps-btn ps-btn--secondary ps-editor__play" data-play-open aria-label="Play">${ICONS.play}<span>Play</span></button>`;
}

/** The window-wide stage Play plays in, and its way out. */
export function playOverlay(): string {
  return `<div class="ps-play" data-play role="dialog" aria-modal="true" aria-label="Play" tabindex="-1" hidden><div class="ps-play__stage" data-play-stage></div><button type="button" class="ps-play__close" data-play-close aria-label="Close">${ICONS.close}</button></div>`;
}

/**
 * Where Play starts and where the editor lands after it, over the player's
 * steps. Plain browser JavaScript, so the tests run it as the page does.
 */
export const PLAY_LOGIC: string = String.raw`
// The first press of a screen; a recall plays where it is recalled.
function playStart(steps, screen) {
  const own = steps.findIndex((step) => step.s === screen && step.recall === undefined);
  if (own >= 0) return own;
  const recalled = steps.findIndex((step) => step.recall === screen);
  return recalled >= 0 ? recalled : 0;
}
// The screen a step stands on: a recall's own, not the one it shows again.
function playEnd(steps, position) {
  const step = steps[position];
  if (!step) return 0;
  return step.recall !== undefined ? step.recall : step.s;
}
`;

export const PLAY_CSS = `
/* Play is a secondary in the bar; on a phone, its icon alone. */
@media (max-width: 700px) {
  .ps-editor__frame .ps-editor__play { width: 2.5rem; padding: 0; border-color: transparent; background: none; }
  .ps-editor__play span { display: none; }
  .ps-editor__play svg { width: 1.05rem; height: 1.05rem; }
}
.ps-play { position: fixed; inset: 0; z-index: 1000; overscroll-behavior: none; background: var(--color-bg, #f4ede0); }
.ps-play[hidden] { display: none; }
.ps-play:focus { outline: none; }
/* The stage's own Present: Play is already the whole window. Its bar's one button without a class. */
.ps-play .ps-controls .ps-meta > button:not([class]) { display: none; }
.ps-play__close { position: fixed; z-index: 1001; top: max(0.6rem, env(safe-area-inset-top)); right: max(0.6rem, env(safe-area-inset-right));
  display: grid; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
  background: rgb(5 4 15 / 0.55); color: #fff; }
.ps-play__close svg { width: 1.3rem; height: 1.3rem; }
`;

/**
 * The script that runs Play inside the editor's own, after the modes: it
 * uses the editor's draft and live renderer, and the modes' going to a
 * screen. The preview's player lets go of the keys while Play has them, and
 * plays again once it closes.
 */
export const PLAY_SCRIPT: string = String.raw`
${PLAY_LOGIC}
  const playBox = document.querySelector("[data-play]");
  const playStage = playBox?.querySelector("[data-play-stage]");
  const playOpen = form.querySelector("[data-play-open]");
  // The screen Play started from, and the page's scroll as it was.
  let playFrom = 0;
  let playScroll = ["", ""];
  // The page behind Play, let back once it closes.
  let playBehind = () => {};
  const closePlay = () => {
    if (!playing) return;
    const p = window.paperstage;
    const ended = p ? playEnd(p.steps ?? [], p.position ?? 0) : playFrom;
    p?.destroy?.();
    playStage.replaceChildren();
    playBox.hidden = true;
    [document.documentElement.style.overflow, document.body.style.overflow] = playScroll;
    playing = false;
    playBehind();
    play();
    goTo(ended, p?.position);
    fillNames();
    playOpen?.focus({ preventScroll: true });
  };
  const openPlay = () => {
    if (playing || !playBox || !playStage) return;
    closeSheets();
    closePicture();
    if (typingIn()) document.activeElement.blur();
    playFrom = current();
    const position = stageShown() ? window.paperstage?.position : undefined;
    const drafted = draft();
    window.paperstage?.destroy?.();
    playing = true;
    playScroll = [document.documentElement.style.overflow, document.body.style.overflow];
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    if (playBox.parentElement !== document.body) document.body.append(playBox);
    playBox.hidden = false;
    playBehind = inertAround(playBox);
    try {
      live.render(playStage, drafted.text, drafted.options);
      inkFlat(playStage);
      const p = window.paperstage;
      if (p?.steps) {
        p.go(p.steps[position]?.s === playFrom ? position : playStart(p.steps, playFrom), { animate: false });
        // A fresh mount starts the set's opening animation even on a later
        // step. Measure threads at the resting pose, not midway through it.
        if (p.position > 0) settleStage(p);
      }
    } catch (error) {
      console.warn("Paperstage: the draft could not be played.", error);
      return closePlay();
    }
    playBox.focus({ preventScroll: true });
  };
  // Save as video, from ⋯: the draft plays as Play plays it, and the
  // stage's own Save as video records it from the top; Play closes after.
  const recordPlay = async () => {
    openPlay();
    const p = window.paperstage;
    if (!playing) return;
    if (!p?.saveVideo) return closePlay();
    await p.saveVideo();
    closePlay();
  };
  playOpen?.addEventListener("click", openPlay);
  playBox?.querySelector("[data-play-close]")?.addEventListener("click", closePlay);
  // Escape closes Play, once the stage has closed a detail it had open, a
  // video's panel or a recording, which the stage stops itself.
  document.addEventListener("keydown", (event) => {
    if (!playing || event.key !== "Escape") return;
    const p = window.paperstage;
    if ((p?.detail ?? null) !== null || p?.recording || p?.video) return;
    event.preventDefault();
    closePlay();
  });
`;
