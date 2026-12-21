const SHEET_PANELS =
  ".ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector";

export const MODES_CSS: string = `
/* A sheet holds the focus as a whole when it opens: its own edge, not a ring, shows it. */
[data-sheet-focus]:focus { outline: none; }
.ps-where, .ps-stagehead, .ps-modes, .ps-editor__menu, .ps-editor__scrim,
.ps-sheet__close, .ps-sheet__head--phone, .ps-sets, .ps-draw__title, .ps-step, .ps-stage__part, .ps-editor__hit,
.ps-screen__pic, .ps-onstage__when { display: none; }
.ps-editor__info { display: contents; }
@media (max-width: 700px) {
  /* The editor is as tall as what the keyboard leaves visible. Controls use 1rem so iOS does not zoom. */
  .ps-editor { inset: var(--ps-editor-top, 0px) 0 auto; height: var(--ps-editor-h, 100dvh); }
  .ps-editor__notice { padding: 0.6rem 0.9rem; }
  .ps-editor__frame, .ps-editor__frame[data-mode] { position: relative;
    grid-template: "bar" auto "notice" auto "where" auto "write" minmax(0, 1fr) "modes" auto / minmax(0, 1fr); }
  .ps-editor__frame[data-mode="stage"] {
    grid-template: "bar" auto "notice" auto "head" auto "watch" auto "info" minmax(0, 1fr) "modes" auto / minmax(0, 1fr); }
  /* The stage keeps its size while Write hides it, so the player lays it out as it will show. */
  .ps-editor__frame[data-mode="write"] .ps-editor__watch { position: absolute; top: 0; left: 0; width: 100%; opacity: 0;
    clip-path: inset(50%); pointer-events: none; }
  .ps-editor__frame[data-mode="write"] :is(.ps-stagehead, .ps-editor__info, .ps-editor__inspector),
  .ps-editor__frame[data-mode="stage"] :is(.ps-where, .ps-editor__write) { display: none; }

  /* The compact bar keeps Gallery and Mine in the menu. */
  .ps-editor__frame > .ps-bar :is(.ps-editor__tools, .ps-bar__nav, .ps-bar__primary), .ps-editor__looks, .ps-editor__looks.is-open { display: none; }
  .ps-editor__frame > .ps-bar { gap: 0.25rem; padding-right: 0.4rem; }

  /* Write: the screen being written, then the outline. */
  .ps-editor__write { border-right: 0; }
  .ps-editor__write textarea, .ps-editor__mirror { font-size: 0.95rem; line-height: 1.75; padding: 0.75rem 1.1rem 2.5rem; }
  /* Typing: the keyboard is up, so only the outline shows above it. */
  .ps-editor__frame.is-typing { grid-template: "write" minmax(0, 1fr) / minmax(0, 1fr); }
  .ps-editor__frame.is-typing :is(.ps-editor__frame > .ps-bar, .ps-editor__notice, .ps-where, .ps-modes) { display: none; }

  /* Stage: the screen large, its name above, what it holds below. */
  /* The stage is a miniature of its 16:9 self, played at a fixed size and scaled to the width. */
  .ps-editor__watch { aspect-ratio: 16 / 9; overflow: hidden; border: 0; touch-action: none; }
  .ps-editor__stage { inset: 0 auto auto 0; width: 640px; height: 360px; transform: scale(var(--ps-preview-scale, 0.6)); transform-origin: 0 0; }
  .ps-editor .ps-editor__stage .paperstage.is-live .ps-controls { display: none; }
  .ps-editor__info { grid-area: info; display: block; min-height: 0; overflow: auto; padding: 0.8rem 0 1rem; scrollbar-width: none; }

  /* The switch. */
  .ps-modes { grid-area: modes; display: block; padding: 0.6rem 1.1rem calc(0.7rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--ps-line); background: var(--color-bg, #f4ede0); }
  .ps-modes__track { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; border: 1px solid var(--ps-line-strong);
    border-radius: var(--ps-r-control); background: var(--ps-field); }
  .ps-modes button { display: flex; align-items: center; justify-content: center; gap: 0.45rem; height: 2.6rem; border: 0;
    border-radius: 7px; background: none; color: var(--ps-soft); cursor: pointer; font: 600 1rem/1 var(--font-sans, system-ui, sans-serif);
    transition: color 0.2s, background-color 0.2s, box-shadow 0.2s; }
  .ps-modes button[aria-checked="true"] { background: var(--color-bg, #f4ede0); color: var(--color-text, #18132a);
    box-shadow: inset 0 -2px var(--ps-accent), 0 1px 3px rgb(0 0 0 / 0.1); }
  .ps-modes svg { width: 1.15rem; height: 1.15rem; }

  /* Sheets: each panel rises from the bottom over a scrim. */
  .ps-editor__frame :is(${SHEET_PANELS}) { grid-area: auto; position: absolute; left: 0; right: 0; bottom: 0; top: auto; z-index: 31; margin: 0;
    max-height: calc(100% - 6.5rem); overflow: hidden auto; overscroll-behavior: contain; display: flex; flex-direction: column; flex-wrap: nowrap;
    align-items: stretch; gap: 0; padding: 0 1.1rem calc(1.25rem + env(safe-area-inset-bottom)); background: var(--ps-sheet);
    border: 0; border-top: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-sheet) var(--ps-r-sheet) 0 0; box-shadow: 0 -20px 50px -10px rgb(0 0 0 / 0.6);
    animation: ps-sheet-up 0.28s cubic-bezier(0.2, 0.8, 0.2, 1); }
  .ps-editor__frame :is(${SHEET_PANELS})::before { content: ""; flex: none; align-self: center; width: 2.4rem; height: 5px; margin: 0.45rem 0 0.2rem;
    border-radius: 3px; background: var(--ps-line-strong); order: -3; }
  .ps-editor__frame :is(.ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector)[hidden] { display: none; }
  .ps-editor__frame :is(${SHEET_PANELS}) > * { flex: none; min-width: 0; }
  .ps-editor__frame .ps-editor__inspector { max-height: calc(100% - var(--ps-stage-bottom, 6.5rem)); }
  @keyframes ps-sheet-up { from { transform: translateY(40%); opacity: 0; } }
  .ps-editor__scrim { position: absolute; inset: 0; z-index: 30; background: rgb(5 4 15 / 0.55); }
  .ps-editor__frame.has-sheet .ps-editor__scrim { display: block; }
  /* Over a picture's sheet the stage stays live: another picture is picked, the stage elsewhere closes it. */
  .ps-editor__frame.has-sheet.is-light .ps-editor__scrim { bottom: auto; height: var(--ps-stage-bottom, 0); pointer-events: none; background: transparent; }
  .ps-editor__frame.is-watching .ps-editor__effects { max-height: calc(100% - var(--ps-stage-bottom, 6.5rem)); }
}
.ps-editor__frame.has-sheet.is-watching .ps-editor__scrim { background: none; }
.ps-num { flex: none; font: 600 0.8rem/1 var(--font-mono, ui-monospace, monospace); color: var(--color-accent, #b8410c); }
.ps-where { grid-area: where; display: flex; align-items: center; gap: 0.55rem; width: 100%; height: 2.6rem; padding: 0 0.4rem 0 1.1rem;
  border: 0; border-bottom: 1px solid var(--ps-line); background: var(--ps-sheet); color: inherit; text-align: left;
  font: 600 0.95rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-where__toggle { flex: none; margin: 0 0.5rem 0 auto; padding: 0.2rem 0; border: 0; background: none; color: var(--color-text, #18132a);
  cursor: pointer; font: 500 0.85rem/1 var(--font-sans, system-ui, sans-serif); white-space: nowrap; text-decoration: underline;
  text-underline-offset: 3px; text-decoration-color: var(--ps-line-strong); }
.ps-where__toggle:hover, .ps-where__toggle:focus-visible { text-decoration-color: currentColor; }
.ps-where__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-editor__label { display: none; }
.ps-editor__hit { position: absolute; left: 0; right: 0; z-index: 0; pointer-events: none;
  background: color-mix(in srgb, var(--color-accent, #b8410c) 18%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent, #b8410c) 50%, transparent); }
.ps-editor__hit:not([hidden]) { display: block; }
.ps-stagehead { grid-area: head; display: block; padding: 0.5rem 0.75rem; }
.ps-stagehead__screen { display: flex; align-items: center; gap: 0.5rem; width: 100%; height: 2.75rem; padding: 0 0.9rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field); color: inherit; cursor: pointer;
  text-align: left; font: 600 1rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-stagehead__screen[aria-expanded="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 3px var(--ps-accent-soft); }
.ps-stagehead__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-stagehead__kind { flex: none; color: var(--ps-soft); font-weight: 500; white-space: nowrap; }
.ps-stagehead__kind:not(:empty)::before { content: "· "; }
.ps-stagehead__screen svg { flex: none; width: 1rem; height: 1rem; margin-left: auto; color: var(--ps-soft); }
.ps-step { display: flex; align-items: center; gap: 0.7rem; padding: 0 0.9rem 0 1.1rem; min-height: 3.2rem; color: var(--ps-soft); }
.ps-step__label b { color: var(--color-text, #18132a); }
.ps-step__go { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: var(--ps-r-control); border: 0;
  background: none; color: inherit; cursor: pointer; }
.ps-step__go svg { width: 0.95rem; height: 0.95rem; }
.ps-step__go:disabled { opacity: 0.3; cursor: default; }
.ps-step__add { display: grid; place-items: center; width: 3rem; height: 3rem; margin-left: auto; border: 0; border-radius: 50%;
  background: var(--ps-accent); color: var(--ps-on-accent); cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--ps-accent) 35%, transparent); }
.ps-step__add svg { width: 1.5rem; height: 1.5rem; }
.ps-stage__part { display: block; padding: 1.1rem 1.1rem 0; }
.ps-stage__part[hidden] { display: none; }
.ps-stage__label { margin: 0 0 0.5rem; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.09em;
  text-transform: uppercase; color: var(--ps-soft); }
.ps-stage__said { margin: 0; padding: 0.6rem 0.75rem; border-left: 3px solid var(--color-status-info-text, #7db3e8);
  border-radius: 0 0.6rem 0.6rem 0; background: color-mix(in srgb, var(--color-status-info-text, #7db3e8) 10%, transparent);
  color: var(--color-status-info-text, #7db3e8); font-size: 0.95rem; }
.ps-film { display: flex; gap: 0.5rem; overflow-x: auto; scrollbar-width: none; margin: 0 -1.1rem; padding: 0.15rem 1.1rem 0.25rem; }
.ps-film button { flex: none; width: 6.9rem; margin: 2px 0; padding: 0; overflow: hidden; border: 1px solid var(--ps-line);
  border-radius: var(--ps-r-card); background: var(--ps-sheet); color: var(--color-text, #18132a); text-align: left; cursor: pointer;
  font: 500 0.75rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-film__mini { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; }
.ps-film__mini .ps-poster__title { font-size: 0.62rem; }
.ps-film__name { display: block; padding: 0.35rem 0.5rem 0.45rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-film__name b { margin-right: 0.25rem; font: 500 0.7rem/1 var(--font-mono, ui-monospace, monospace); color: var(--ps-accent); }
.ps-film button[aria-current="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }

/* On this screen, as chips to pick. */
.ps-editor__info .ps-editor__onstage { display: block; padding: 1.1rem 1.1rem 0; border: 0; background: none; }
.ps-editor__info .ps-editor__onstage[hidden] { display: none; }
.ps-editor__info .ps-onstage__label { display: block; margin: 0 0 0.5rem; font-size: 0.72rem; letter-spacing: 0.09em; color: var(--ps-soft); }
.ps-editor__info .ps-editor__onstage ul { gap: 0.5rem; margin: 0 -1.1rem; padding: 0 1.1rem; scrollbar-width: none; }
.ps-editor__info .ps-editor__onstage li, .ps-editor__info .ps-editor__onstage li.is-kept { border: 1px solid var(--ps-line-strong);
  border-radius: var(--ps-r-control); background: var(--ps-field); }
.ps-editor__info .ps-editor__onstage li.is-picked { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-editor__info .ps-onstage__pick { display: grid; grid-template: "thumb name" auto "thumb when" auto / 2.5rem auto; column-gap: 0.55rem;
  align-items: center; min-height: 3.25rem; padding: 0.35rem 0.8rem 0.35rem 0.4rem; max-width: 15rem; text-align: left; }
.ps-editor__info .ps-onstage__pick img { grid-area: thumb; width: 2.5rem; height: 2.5rem; padding: 0.2rem; border-radius: 0.5rem;
  background: #f3e8d0; }
.ps-editor__info .ps-onstage__pick span { grid-area: name; min-width: 0; font-size: 0.9rem; }
.ps-editor__info .ps-onstage__pick small { display: none; }
.ps-editor__info .ps-onstage__when { grid-area: when; display: block; font: 500 0.76rem/1.2 var(--font-sans, system-ui, sans-serif);
  color: var(--ps-soft); white-space: nowrap; }
.ps-editor__info .ps-onstage__off { display: none; }
.ps-details { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ps-details button { height: 2.1rem; padding: 0 0.85rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control);
  background: var(--ps-field); color: inherit; cursor: pointer; font: 500 0.9rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-details button::before { content: "↓ "; color: var(--ps-soft); }
.ps-details button[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-details button[aria-pressed="true"]::before { content: "↑ "; color: var(--ps-accent); }
.ps-sheet__head, .ps-editor__inspector header { display: flex; align-items: center; gap: 0.75rem; margin: 0 -1.1rem 0.25rem;
  padding: 0.25rem 0.6rem 0.7rem 1.1rem; border-bottom: 1px solid var(--ps-line); }
.ps-sheet__head p { margin: 0; display: grid; min-width: 0; }
.ps-sheet__eyebrow, .ps-editor__inspector .ps-insp__kicker, .ps-screen__name span { font: 600 0.7rem/1.3 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-accent, #b8410c); }
.ps-sheet__head strong, .ps-editor__inspector header strong, .ps-screen__name strong { font: 700 1.25rem/1.2 var(--font-heading, Georgia, serif);
  color: var(--color-text, #18132a); }
.ps-sheet__close, .ps-editor__inspector .ps-insp__close { display: grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem;
  margin-left: auto; padding: 0; border: 0; border-radius: var(--ps-r-control); background: none; color: inherit; cursor: pointer; font-size: 1.6rem; }
.ps-sheet__close svg { width: 1.4rem; height: 1.4rem; }
.ps-sheet__label { display: flex; justify-content: space-between; margin: 1rem 0 0.5rem; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.09em; text-transform: uppercase; color: var(--ps-soft); }
.ps-sheet__label em { font-style: normal; text-transform: none; letter-spacing: 0; font-size: 0.9rem; font-weight: 500; color: var(--color-text, #18132a); }
/* ⋯: how it looks, then what to do with it. */
.ps-menu__stages { display: grid; grid-template-columns: auto 1fr; gap: 0.45rem 0.6rem; align-items: center; }
.ps-menu__family { font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--ps-soft); white-space: nowrap; }
.ps-menu__pills { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.ps-menu__stage { min-height: 2rem; padding: 0.2rem 0.65rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control);
  background: var(--ps-field); color: inherit; cursor: pointer; white-space: nowrap; font: 500 0.84rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-menu__stage[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-menu__swatch[hidden] { display: none; }
.ps-menu__papers { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.ps-menu__paper { width: 2.6rem; height: 2.6rem; border-radius: 50%; border: 3px solid var(--ps-line-strong); cursor: pointer;
  background: var(--swatch, linear-gradient(90deg, #e0cda6 50%, #f6ecd6 50%)); }
.ps-menu__paper[aria-pressed="true"] { border-color: var(--color-accent, #b8410c); box-shadow: inset 0 0 0 3px var(--ps-sheet); }
.ps-menu__rows { display: grid; margin-top: 0.8rem; }
a.ps-menu__row { color: inherit; text-decoration: none; }
.ps-menu__row { display: flex; align-items: center; gap: 1rem; padding: 0.75rem 0; border: 0; border-bottom: 1px solid var(--ps-line);
  background: none; color: inherit; text-align: left; cursor: pointer; }
.ps-menu__row b { display: block; font: 600 1.05rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-menu__row small { display: block; color: var(--ps-soft); font-size: 0.88rem; }
.ps-menu__icon { display: grid; place-items: center; flex: none; width: 2.6rem; height: 2.6rem; border-radius: 0.6rem; background: var(--color-bg-muted, #ebe2cb); }
.ps-menu__icon svg { width: 1.25rem; height: 1.25rem; }
.ps-menu__make { margin-top: 1.1rem; }
.ps-menu__site { display: grid; margin: 0.2rem 0 0.4rem; }
.ps-menu__site a { display: flex; align-items: center; min-height: 2.9rem; border-bottom: 1px solid var(--ps-line); color: inherit;
  text-decoration: none; font: 500 1.02rem/1.2 var(--font-sans, system-ui, sans-serif); }

/* Add a picture: the shelves as pills, the pieces in a grid, Draw it below. */
.ps-editor__pictures .ps-sheet__head { order: -2; }
.ps-sets { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.9rem 0 0.75rem; }
.ps-sets button { height: 2.1rem; padding: 0 0.85rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control);
  background: var(--ps-field); color: inherit; cursor: pointer; font: 500 0.9rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-sets button[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-editor__pictures .ps-editor__group { order: 1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.ps-editor__pictures .ps-editor__group[hidden] { display: none; }
.ps-editor__pictures [data-drawn]:not([hidden]) { margin-bottom: 0.5rem; }
.ps-editor__pictures .ps-editor__piece { width: auto; padding: 0.35rem 0.35rem 0.45rem; border: 1px solid var(--ps-line); border-radius: var(--ps-r-card);
  background: var(--color-bg, #f4ede0); color: var(--ps-soft); font-size: 0.8rem; }
.ps-editor__pictures .ps-editor__piece img { height: 3.4rem; padding: 0.3rem; border-radius: 0.5rem; background: #f3e8d0; }
.ps-editor__pictures .ps-editor__draw { order: 2; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-top: 1.1rem; padding: 0.9rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-card); background: var(--ps-sheet); }
.ps-draw__title { display: flex; align-items: baseline; justify-content: space-between; margin: 0; font: 700 1.1rem/1.2 var(--font-heading, Georgia, serif); }
.ps-draw__title small { font: 500 0.8rem/1.2 var(--font-sans, system-ui, sans-serif); color: var(--ps-soft); }
.ps-editor__pictures .ps-editor__access { order: 3; margin-top: 0.75rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-card); background: none; padding: 0.9rem; }
.ps-editor__access-ask { flex-direction: column; }
.ps-editor__writer .ps-editor__set { display: none; }
.ps-editor__writer { gap: 0.7rem; }


/* This screen: each kind a row with its picture and a tick. */
.ps-editor__effects .ps-sheet__head { display: none; }
.ps-screen__name { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; max-width: none; margin: 0 -1.1rem 0.25rem;
  padding: 0.25rem 0.6rem 0.7rem 1.1rem; border-bottom: 1px solid var(--ps-line); }
.ps-screen__name span { flex: 1 0 100%; }
.ps-screen__name strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-screen__name .ps-sheet__close { display: grid; margin-top: -1.2rem; }
.ps-screen__cards, .ps-editor__effects .ps-screen__cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; margin-top: 0.8rem; }
.ps-screen__card { grid-template: "pic name" auto / 4rem minmax(0, 1fr); column-gap: 0.75rem; align-items: center;
  padding: 0.5rem 0.75rem 0.5rem 0.5rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field); }
.ps-screen__card::after { content: none; }
.ps-screen__card[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-screen__card[aria-pressed="true"] b::after { content: none; }
.ps-screen__card b { grid-area: name; font-size: 1.02rem; }
.ps-screen__pic { grid-area: pic; display: block; width: 4rem; height: 2.5rem; border-radius: 0.4rem; }
.ps-screen__views { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; margin-top: 0.4rem; }
.ps-screen__views::before { content: "Look"; grid-column: 1 / -1; padding: 0.5rem 0; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.09em; text-transform: uppercase; color: var(--ps-soft); }
.ps-screen__views .ps-screen__card { display: block; height: 2.6rem; padding: 0; text-align: center; }
.ps-screen__views .ps-screen__pic { display: none; }
.ps-screen__views .ps-screen__card b { font-size: 0.92rem; font-weight: 500; }

/* This picture: when it leaves up front; how far back and how it comes in behind More. */
.ps-editor__frame .ps-editor__inspector { gap: 0; font-size: 0.9rem; }
.ps-insp__back { display: grid; place-items: center; flex: none; width: 2rem; height: 2.75rem; margin-right: -0.5rem; padding: 0; border: 0;
  background: none; color: inherit; cursor: pointer; font: 500 1.6rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-insp__label { display: block; margin: 0.85rem 0 0.45rem; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.09em;
  text-transform: uppercase; color: var(--ps-soft); }
.ps-insp__choice { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 0.4rem; }
.ps-insp__choice button { min-height: 2.6rem; padding: 0.4rem 0.5rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control);
  background: var(--ps-field); color: inherit; cursor: pointer; font: 500 0.92rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-insp__choice button[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-insp__rows { display: grid; margin-top: 0.7rem; border-top: 1px solid var(--ps-line); }
.ps-insp__row { display: flex; align-items: center; gap: 0.6rem; min-height: 2.9rem; padding: 0; border: 0; border-bottom: 1px solid var(--ps-line);
  background: none; color: inherit; text-align: left; cursor: pointer; font: 600 0.95rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-insp__row span { flex: 1; }
.ps-insp__row small { font: 500 0.8rem/1.2 var(--font-sans, system-ui, sans-serif); color: var(--ps-soft); }
.ps-insp__row::after { content: "›"; color: var(--ps-soft); font-size: 1.2rem; }
.ps-insp__row.ps-insp__remove { border-bottom: 0; color: var(--color-accent, #b8410c); }
.ps-insp__row.ps-insp__remove::after { content: none; }
.ps-insp__press { display: inline-flex; align-items: center; align-self: start; height: 2.6rem; margin-top: 0.7rem; padding: 0 0 0 0.75rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field); color: var(--ps-soft); white-space: nowrap; }
.ps-editor__inspector .ps-insp__press input { width: 1.8rem; height: auto; padding: 0; border: 0; background: none; text-align: center;
  font: 600 1rem/1 var(--font-sans, system-ui, sans-serif); color: var(--color-text, #18132a); -moz-appearance: textfield; appearance: textfield; }
.ps-insp__press input::-webkit-inner-spin-button, .ps-insp__press input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.ps-stepper { display: grid; place-items: center; width: 2.2rem; height: 100%; padding: 0; border: 0; background: none; color: var(--color-text, #18132a);
  cursor: pointer; font: 600 1.15rem/1 var(--font-sans, system-ui, sans-serif); }

/* Pictures later on a screen show faint until stepped to, and can be picked. */
.ps-editor__stage .paperstage.is-live .ps-actor.is-later img { pointer-events: auto; cursor: pointer; }
@media (min-width: 701px) {
  /* Side by side: the outline on the left, the stage on the right, the same screen in both. */
  .ps-editor__frame, .ps-editor__frame[data-mode] { position: relative;
    grid-template: "bar bar" auto "notice notice" auto "where head" auto "write watch" auto "write info" minmax(0, 1fr)
      / minmax(18rem, min(36rem, 38%)) minmax(0, 1fr); }
  .ps-editor__frame > .ps-bar .ps-editor__tools, .ps-editor__looks, .ps-editor__looks.is-open, .ps-editor__look-toggle { display: none; }
  /* The bar has Gallery, Mine and sharing here; ⋯ keeps the talk's own settings. */
  .ps-editor__menu :is(.ps-menu__site, .ps-menu__make) { display: none; }

  /* The outline: the screen being written above it. */
  .ps-where { height: 100%; min-height: 2.75rem; padding: 0 0.9rem 0 1.6rem; border-right: 1px solid var(--ps-line); }
  .ps-editor__write { border-right: 1px solid var(--ps-line); }

  /* The stage: its screen's name, the screen, then its steps, what stands on it, its note and every screen. */
  .ps-stagehead { padding: 0.9rem 2.5rem 0.75rem; }
  .ps-stagehead__screen { width: auto; min-width: min(100%, 26rem); max-width: 100%; }
  .ps-editor__watch { justify-self: start; width: min(calc(100% - 5rem), calc((100dvh - 26rem) * 16 / 9)); min-width: 18rem;
    aspect-ratio: 16 / 9; margin: 0 2.5rem; overflow: hidden; border-radius: 4px; box-shadow: 0 24px 50px -20px rgb(0 0 0 / 0.8); }
  .ps-editor .ps-editor__watch:not(:fullscreen) .ps-editor__stage .paperstage.is-live .ps-controls { display: none; }
  .ps-editor__watch:fullscreen { width: 100%; height: 100%; margin: 0; border-radius: 0; aspect-ratio: auto; background: #000; }
  .ps-editor__info { grid-area: info; display: grid; grid-template-columns: minmax(0, max-content) minmax(14rem, 1fr); gap: 0 2.2rem; align-content: start;
    min-height: 0; overflow: auto; padding: 0.9rem 2.5rem 1.5rem; }
  .ps-step { grid-column: 1 / -1; padding: 0; margin-bottom: 0.6rem; }
  .ps-step__add { width: 2.75rem; height: 2.75rem; }
  .ps-step__add svg { width: 1.3rem; height: 1.3rem; }
  .ps-stage__part, .ps-editor__info .ps-editor__onstage { padding: 0 0 1rem; }
  .ps-editor__info .ps-editor__onstage { grid-area: auto; grid-column: 1; min-width: 0; max-width: 34rem; }
  .ps-stage__note, .ps-stage__details { grid-column: 2; }
  .ps-stage__part:last-child { grid-column: 1 / -1; }
  .ps-editor__info .ps-editor__onstage ul { margin: 0; padding: 0; flex-wrap: wrap; overflow: visible; }
  .ps-film { margin: 0; padding: 0.15rem 0.15rem 0.4rem; }
  .ps-film button { width: 7.5rem; }

  /* Popovers: each panel opens beside what opened it, set where the script measures,
     and ends above the bottom of the screen however much it grows: it scrolls. */
  .ps-editor__frame :is(${SHEET_PANELS}) { grid-area: auto; position: absolute; z-index: 31; left: var(--ps-pop-x, 50%); top: var(--ps-pop-y, 5rem);
    width: 23rem; max-height: calc(100% - var(--ps-pop-y, 5rem) - 1rem); margin: 0; overflow: hidden auto; overscroll-behavior: contain;
    display: flex; flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 0; padding: 0.9rem 1.1rem 1.1rem;
    background: var(--ps-sheet); border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-card); box-shadow: 0 30px 60px -12px rgb(0 0 0 / 0.75);
    animation: ps-pop 0.18s ease-out; }
  .ps-editor__frame .ps-editor__pictures[data-pictures] { width: 27rem; }
  .ps-editor__frame .ps-editor__menu[data-menu] { width: 25rem; }
  .ps-editor__frame .ps-editor__inspector { gap: 0.8rem; }
  .ps-editor__frame :is(.ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector)[hidden] { display: none; }
  .ps-editor__frame :is(${SHEET_PANELS}) > * { flex: none; min-width: 0; }
  .ps-sheet__head, .ps-editor__inspector header, .ps-screen__name { padding-top: 0; }
  @keyframes ps-pop { from { opacity: 0; transform: scale(0.97); } }
  .ps-editor__scrim { position: absolute; inset: 0; z-index: 30; background: rgb(5 4 15 / 0.2); }
  .ps-editor__frame.has-sheet .ps-editor__scrim { display: block; }
}
/* A short landscape phone has room beside the miniature, not below it. */
@media (max-height: 500px) and (orientation: landscape) {
  .ps-editor__frame [data-example-copy] { display: none; }
  .ps-editor__frame .ps-editor__info { padding: 0.25rem 0 1rem; }
  .ps-editor__frame .ps-step { gap: 0.4rem; padding: 0 0.6rem; flex-wrap: wrap; }
  .ps-editor__frame [data-undo-move] { font-size: 0.8rem; }
  .ps-editor__frame .ps-editor__watch { align-self: start; }
}
@media (max-width: 700px) and (max-height: 500px) and (orientation: landscape) {
  .ps-editor__frame[data-mode="stage"] {
    grid-template: "bar bar" auto "notice notice" auto "watch head" auto "watch info" minmax(0, 1fr) "modes modes" auto
      / min(56%, calc((100dvh - 8rem) * 16 / 9)) minmax(0, 1fr); }
  .ps-editor__frame[data-mode="stage"] .ps-editor__watch { width: 100%; }
  .ps-editor__frame .ps-modes { padding: 0.25rem 0.6rem; }
  .ps-editor__frame .ps-stagehead { padding: 0.25rem 0.6rem 0; }
  .ps-editor__frame .ps-stagehead__kind { display: none; }
  .ps-editor__frame .ps-editor__inspector, .ps-editor__frame.is-watching .ps-editor__effects { left: min(56%, calc((100dvh - 8rem) * 16 / 9)); max-height: 100%; }
}
@media (min-width: 701px) and (max-height: 500px) {
  .ps-editor__frame .ps-stagehead { padding: 0.25rem 1rem; }
  .ps-editor__frame .ps-editor__watch { margin: 0 1rem; min-width: 0; width: min(calc(100% - 2rem), calc((100dvh - 11rem) * 16 / 9)); }
  .ps-editor__frame .ps-editor__stage { inset: 0 auto auto 0; width: 640px; height: 360px; transform: scale(var(--ps-preview-scale, 0.6)); transform-origin: 0 0; }
}
@media (max-width: 700px), (max-height: 500px) {
  /* Thread paths are measured in screen pixels, already scaled by the miniature. */
  .ps-editor__stage .paperstage .ps-thread svg { transform-origin: 0 0; transform: scale(calc(1 / var(--ps-preview-scale, 0.6))); }
}
.ps-editor__frame .ps-editor__writer { gap: 0.7rem; }
/* Asked for less motion, a sheet is simply there: it neither rises nor grows. */
@media (prefers-reduced-motion: reduce) {
  .ps-editor__frame :is(${SHEET_PANELS}) { animation: none; }
  .ps-modes button { transition: none; }
}
/* On a touch screen every control takes a finger: 44px. */
@media (pointer: coarse) {
  .ps-editor :is(.ps-step__go, .ps-step__add) { width: 2.75rem; height: 2.75rem; }
  .ps-editor .ps-modes button { height: 2.75rem; }
  .ps-editor :is(.ps-screen__card, .ps-menu__stage, .ps-insp__choice button, .ps-sets button, .ps-where__toggle, .ps-onstage__off, .ps-stepper) { min-height: 2.75rem; }
  .ps-editor .ps-menu__paper { width: 2.75rem; height: 2.75rem; }
  .ps-editor .ps-stepper { min-width: 2.75rem; }
  .ps-editor__frame .ps-editor__play { width: 2.75rem; }
}
`;
