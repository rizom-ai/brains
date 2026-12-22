/**
 * The Foundation's own styles, served as /styles/foundation.css: the reading
 * pages (one body column, set for reading rather than scanning) and the
 * large figures in the story. Only the theme's variables are used, so light
 * and dark follow the site's toggle.
 */
export const FOUNDATION_STYLESHEET_PATH = "/styles/foundation.css";

export const foundationStyles = `
/* One question to a Brain, its answer, and where to check it. */
.asked-once { margin: 1.9rem 0 0; max-width: 33rem; border: 1px solid color-mix(in srgb, var(--color-text) 26%, transparent); padding: 1.15rem 1.35rem 1.25rem; }
.asked-once figcaption { color: var(--color-text-muted); font: 400 0.95rem/1.3 var(--font-body); }
.asked-once__question { margin-top: 0.7rem; color: var(--color-text); font: 560 1.22rem/1.3 var(--font-display); text-wrap: balance; }
.asked-once blockquote { margin: 0.75rem 0 0; padding: 0; border: 0; color: var(--color-text); font: 400 1.08rem/1.5 var(--font-body); font-style: normal; text-wrap: pretty; }
.asked-once__source { margin-top: 0.9rem; color: var(--color-accent-text); font: 400 0.98rem/1.4 var(--font-body); }
/* The opening: the name's two halves, each in one bracket of the mark. */
#foundation-opening.chapter { border: none; display: flex; flex-direction: column; justify-content: center; min-height: calc(100svh - var(--bar-height, 4.6rem)); padding-block: 2rem; }
#foundation-opening h1 { container-type: inline-size; font-weight: 560; line-height: 1.055; letter-spacing: -0.014em; }
#foundation-opening h1 :is(span, em) { display: block; position: relative; font-style: normal; font-size: min(14.55cqi, clamp(2.65rem, 8.65svh, 5.4rem)); padding-inline-start: 0.76em; inline-size: min-content; min-inline-size: min(6.15em, 100%); max-inline-size: 100%; overflow-wrap: break-word; }
#foundation-opening h1 em { margin-top: 0.26em; padding-inline-end: 0.8em; }
#foundation-opening h1 span::before, #foundation-opening h1 span + em::after { content: ""; position: absolute; inset: 0.035em auto 0.035em 0; width: 0.53em; border: solid currentColor; border-width: 0.13em 0 0.13em 0.13em; border-radius: 0.41em 0 0 0.41em; }
#foundation-opening h1 span + em::after { inset-inline: auto 0; transform: rotate(180deg); border-color: var(--rizom-artwork); }
#foundation-opening .lede { margin-top: 1.8rem; max-width: 26rem; color: var(--color-text); font: 400 clamp(1.08rem, min(5.05vw, 3.65svh), 1.375rem)/1.415 var(--font-body); text-wrap: pretty; }
#foundation-opening .doors-in a { display: inline-flex; min-height: 44px; align-items: center; color: var(--color-text); text-decoration: none; border-bottom: 2px solid var(--rizom-artwork); font: 520 1.1rem/1.2 var(--font-display); }
#foundation-opening .doors-in a:hover { color: var(--color-accent-text); }
#foundation-hero .eyebrow { color: var(--color-heading); }
#foundation-hero h1 { font-size: clamp(1.9rem, min(5.1cqi, 8.8svh), 4.6rem); font-weight: 540; line-height: 1.055; letter-spacing: -0.016em; }
#foundation-hero h1 span { display: block; }
#foundation-hero .lede { color: var(--color-text); font: 400 clamp(1.2rem, 1.75cqi, 1.56rem)/1.4 var(--font-body); }
#foundation-hero .doors-in a { display: inline-flex; min-height: 44px; align-items: center; font: 550 1.125rem/1.35 var(--font-body); text-decoration: underline; text-underline-offset: 0.25em; }
.story:has(#foundation-hero) .chapter h2 { font-weight: 520; letter-spacing: -0.014em; text-wrap: pretty; }
@media (width <= 60rem) and (height > 30rem), (width < 38rem) {
  #foundation-hero h1 { font-size: min(10.5cqi, 3.25rem); }
  #foundation-hero .lede { font-size: clamp(1.14rem, 4.9cqi, 1.35rem); }
  .story:has(#foundation-hero) .chapter { width: 100%; max-width: 36rem; margin-inline: auto; }
  .story:has(#foundation-hero) .chapter h2 { font-size: min(11.5cqi, clamp(2rem, 3.4vw, 3rem)); }
}

/* A ruled register takes the full measure once the drawing has finished. */
:is(#board, #follow, #newsletter).chapter { min-height: 0; padding-block: clamp(2.65rem, 8.5svh, 6rem); border-top: 1px solid var(--color-border); }
#board .people { gap: 0; }
#board .people li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.2rem 1.25rem; padding-block: 1rem; border-bottom: 1px solid var(--color-border); }
#board .people li:last-child { border: 0; padding-bottom: 0; }
@media (width < 24rem) {
  #board .people li { flex-direction: column; }
}
#board .people b { font: 510 clamp(1.24rem, 1.59cqi, 1.55rem)/1.2 var(--font-display); }
#board .people span { margin: 0; font: 400 clamp(1.04rem, 1.36cqi, 1.22rem)/1.35 var(--font-body); color: var(--color-text-muted); }
#board .board__words h2 { margin-bottom: 0; }
#board .board__words p { margin-top: 1rem; }
#newsletter .signup--chapter { max-width: 30rem; }
#follow .follow { display: flex; flex-wrap: wrap; gap: 0.5rem 1.55rem; }
#follow .follow a { display: flex; align-items: center; min-height: 44px; font: 560 1.2rem/1.3 var(--font-body); text-decoration: underline; text-underline-offset: 0.22em; text-decoration-thickness: 1px; color: var(--color-accent-text); border: none; }
#follow .follow a:hover { text-decoration-thickness: 2px; }
#follow .follow a::after { content: "\\00a0↗" / ""; }
@supports (grid-template-rows: subgrid) {
  :is(#board, #follow, #newsletter).chapter { max-width: none; }
  @media (width > 60rem) {
    :is(#board, #follow, #newsletter).chapter { display: grid; grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr); column-gap: clamp(2.8rem, 6cqi, 6rem); grid-template-rows: auto 1fr; align-items: start; }
    .story :is(#board, #follow, #newsletter).chapter h2 { font-size: clamp(2.1rem, 3.2cqi, 3.25rem); line-height: 1.1; text-wrap: balance; }
    :is(#board, #follow, #newsletter) :is(.people, .follow, .signup--chapter) { grid-area: 1 / 2 / -1 / 3; margin: 0; }
    #board .people li:first-child { padding-top: 0; }
    #follow .follow, #newsletter .signup--chapter { align-self: center; }
  }
}

.reading-page { padding: 0 clamp(1rem, 5vw, 5rem); }
.reading-page--head { padding-top: clamp(3.5rem, 8vw, 6.5rem); }
.reading-page--close { padding-bottom: 6rem; }
.reading {
  max-width: 38rem;
  margin: 0 auto;
  font-family: var(--font-body);
  font-weight: 400;
  font-size: 19px;
  line-height: 1.75;
  color: var(--color-text);
}
.reading__head { margin-bottom: 3rem; padding-bottom: 2rem; border-bottom: 1px solid var(--color-text); }
.reading__head::before { content: ""; display: block; width: 4.5rem; height: 0.65rem; background: var(--rizom-highlight); margin-bottom: 1.6rem; }
.reading h1 {
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: -0.023em;
  font-size: clamp(2.6rem, 6vw, 5rem);
  line-height: 1;
  color: var(--color-text);
  overflow-wrap: anywhere;
  margin: 0;
}
.reading__sub { margin: 0.8rem 0 0; font-style: italic; font-size: 1.35rem; color: var(--color-accent-text); }
.reading h2 {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 1.85rem;
  line-height: 1.15;
  color: var(--color-text);
  letter-spacing: -0.015em;
  margin: 3.2rem 0 0.9rem;
  scroll-margin-top: calc(var(--bar-height, 4.75rem) + 1.5rem);
}
.reading h3 { font-family: var(--font-display); font-weight: 500; font-size: 1.2rem; color: var(--color-text); margin: 1.8rem 0 0.4rem; }
.reading p { margin: 0 0 1.1rem; }
.reading strong { font-weight: 650; color: var(--color-text); }
.reading p a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.reading .reading__mission { font-size: 1.3rem; line-height: 1.6; color: var(--color-text); border-left: 2px solid var(--color-accent); padding-left: 1.2rem; }
/* The assumptions, numbered large: each is a claim that gets its own test. */
.reading__assumptions { list-style: none; margin: 0 0 1.2rem; padding: 0; counter-reset: assumption; }
.reading__assumptions li { counter-increment: assumption; display: grid; grid-template-columns: 2.6rem minmax(0, 1fr); gap: 0.4rem; margin: 0; padding: 0.9rem 0; border-top: 1px solid var(--color-border); color: var(--color-text); }
.reading__assumptions li::before { content: counter(assumption); font-size: 1.9rem; line-height: 1; color: var(--color-accent); font-variation-settings: "SOFT" 70, "opsz" 96; }
.reading__assumptions li:last-child { border-bottom: 1px solid var(--color-border); }
/* The goals as a ledger: what is promised on the left, what would show it on the right. */
.reading__goals { margin: 0 0 1.1rem; }
.reading__goals dt { margin-top: 1.2rem; font-weight: 500; color: var(--color-text); }
.reading__goals dd { margin: 0.2rem 0 0; }
@media (min-width: 48rem) {
  .reading__goals { display: grid; grid-template-columns: 11rem minmax(0, 1fr); column-gap: 1.6rem; }
  .reading__goals dt, .reading__goals dd { margin: 0; padding: 0.9rem 0; border-top: 1px solid var(--color-border); }
}
.reading .reading__close { margin-top: 3.2rem; padding-top: 1.6rem; border-top: 1px solid var(--color-border); font-style: italic; }
.reading__doors { display: flex; flex-wrap: wrap; gap: 0.6rem 1.8rem; margin-top: 2rem; font-style: italic; }
.reading__doors a { color: var(--color-accent-text); text-decoration: none; }
.reading__doors a:hover, .reading__doors a:focus-visible { text-decoration: underline; text-underline-offset: 3px; }

/* Figures that carry a claim: the number in the display face, what it counts beside it. */
.figures { margin: 2rem 0 0; display: grid; gap: 1.1rem; }
.figures div { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: baseline; gap: 1.1rem; padding-top: 1.1rem; border-top: 1px solid var(--color-border); }
@supports (grid-template-rows: subgrid) {
  .figures { grid-template-columns: max-content minmax(0, 1fr); }
  .figures div { grid-column: 1/-1; grid-template-columns: subgrid; }
}
.figures dt { font-family: var(--font-display); font-weight: 400; font-size: clamp(1.6rem, 3.18vw, 2.9rem); line-height: 1; color: var(--color-accent); font-variation-settings: "SOFT" 70, "opsz" 96; }
.figures dd { margin: 0; font-family: var(--font-body); font-size: 15px; line-height: 1.55; color: var(--color-text-muted); }
.figures dd b { display: block; font-family: var(--font-display); font-weight: 500; font-size: 1.15rem; color: var(--color-text); }
@media (width < 24rem), (38rem <= width < 49rem) and (height <= 30rem) {
  .figures div { grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
}

/* The founding-supporters page: the ask beside the opening, the promises as a row, then heading left and content right. */
.sup-hero, .sup-goals, .sup-sec, .sup-pledge { max-width: 72rem; margin-inline: auto; padding-inline: clamp(1.25rem, 5vw, 4rem); }
.sup-hero { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); gap: clamp(2rem, 6vw, 5rem); align-items: center; padding-block: clamp(3rem, 10svh, 7rem) clamp(3rem, 8svh, 5.5rem); }
.sup-eyebrow { margin: 0 0 1.1rem; font: 500 0.74rem/1.3 var(--font-label, ui-monospace, monospace); letter-spacing: 0.18em; text-transform: uppercase; color: var(--color-accent-text); }
.sup-hero h1 { margin: 0 0 1.6rem; font: 560 clamp(2.9rem, 6.4vw, 5.2rem)/1.02 var(--font-display); letter-spacing: -0.023em; color: var(--color-heading); text-wrap: balance; overflow-wrap: anywhere; }
.sup-hero__words p:not(.sup-eyebrow) { max-width: 34rem; margin: 0 0 1rem; font: 400 1.08rem/1.5 var(--font-body); color: var(--color-text-muted); }
.sup-hero__words p.sup-lede { font-size: 1.32rem; line-height: 1.4; color: var(--color-text); }
/* The ask sits in the mark's open joint: one corner in the text color, one in the accent. */
.sup-ask { position: relative; padding: clamp(1.6rem, 3vw, 2.6rem); }
.sup-ask::before, .sup-ask::after { content: ""; position: absolute; top: 0; left: 0; width: 2.6rem; height: 2.6rem; border: solid var(--color-text); border-width: 3px 0 0 3px; border-radius: 0.9rem 0 0 0; }
.sup-ask::after { top: auto; left: auto; right: 0; bottom: 0; transform: rotate(180deg); border-color: var(--color-accent); }
.sup-ask p { margin: 0 0 1.4rem; font: 400 1.12rem/1.45 var(--font-body); color: var(--color-text); }
.sup-ask p.sup-eyebrow { margin: 0 0 1.1rem; font: 500 0.74rem/1.3 var(--font-label, ui-monospace, monospace); color: var(--color-accent-text); }
.sup-ask p.sup-ask__sum { margin: 0 0 0.6rem; font: 600 clamp(3.6rem, 8vw, 6.4rem)/0.95 var(--font-display); letter-spacing: -0.03em; color: var(--color-accent-text); }
.sup-ask p.sup-ask__note { margin: 1.1rem 0 0; font-size: 0.95rem; color: var(--color-text-muted); }
.sup-ask__note a { color: var(--color-accent-text); }
.sup-button { display: inline-flex; align-items: center; min-height: 44px; padding: 0.85rem 1.25rem; border: 0; border-radius: 3px; background: var(--color-accent); color: var(--color-on-accent); font: 560 1.05rem/1.2 var(--font-body); text-decoration: none; cursor: pointer; }
.sup-button:hover { filter: brightness(1.1); }
.sup-button:disabled { cursor: wait; opacity: 0.7; }
:is(.sup-hero, .sup-goals, .sup-sec, .sup-pledge) :focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
.sup-goals { padding-block: clamp(2.5rem, 7svh, 4.5rem); border-top: 1px solid var(--color-border); scroll-margin-top: var(--bar-height, 4.6rem); }
:is(.sup-goals, .sup-sec, .sup-pledge) h2 { margin: 0 0 1rem; font: 560 clamp(1.9rem, 3.4vw, 2.9rem)/1.08 var(--font-display); letter-spacing: -0.02em; color: var(--color-heading); text-wrap: balance; }
.sup-goals h2 { margin-bottom: 2.2rem; }
.sup-goals dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; border-top: 1px solid var(--color-border); }
.sup-goal { padding: 1.4rem 1.4rem 1.6rem 0; margin-right: 1.4rem; border-right: 1px solid var(--color-border); }
.sup-goal:last-child { margin-right: 0; border-right: 0; }
.sup-goal span { display: block; margin-bottom: 1.6rem; font: 500 0.8rem/1 var(--font-label, ui-monospace, monospace); letter-spacing: 0.14em; color: var(--color-text-muted); }
.sup-goal:first-child span { color: var(--color-accent-text); }
.sup-goal dt { margin: 0 0 0.7rem; font: 560 1.28rem/1.18 var(--font-display); color: var(--color-heading); }
.sup-goal dd { margin: 0; font: 400 1rem/1.5 var(--font-body); color: var(--color-text-muted); }
.sup-goal dd a { display: block; margin-top: 0.8rem; color: var(--color-accent-text); text-decoration: underline; text-underline-offset: 0.25em; }
.sup-goals__foot { margin: 1.8rem 0 0; font: 400 1.05rem/1.4 var(--font-body); color: var(--color-text); }
.sup-sec { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: clamp(2rem, 6vw, 5rem); align-items: start; padding-block: clamp(2.5rem, 7svh, 4.5rem); border-top: 1px solid var(--color-border); }
.sup-sec__head { position: sticky; top: calc(var(--bar-height, 4.6rem) + 1.4rem); }
.sup-sec p { margin: 0 0 1rem; font: 400 1.08rem/1.55 var(--font-body); color: var(--color-text-muted); }
.sup-sec__head p { color: var(--color-text); }
:is(.sup-sec, .sup-pledge) p.sup-eyebrow { margin: 0 0 1.1rem; font: 500 0.74rem/1.3 var(--font-label, ui-monospace, monospace); color: var(--color-accent-text); }
.sup-sec h3 { margin: 0 0 0.4rem; font: 560 1.28rem/1.2 var(--font-display); color: var(--color-heading); }
.sup-sec p.sup-statement { margin-bottom: 1.4rem; padding-left: 1.2rem; border-left: 3px solid var(--color-accent); font: 520 clamp(1.5rem, 2.6vw, 2.1rem)/1.22 var(--font-display); letter-spacing: -0.01em; color: var(--color-heading); }
.sup-pic { flex: none; width: 2.6rem; height: 2.6rem; color: var(--color-text); stroke-linecap: square; }
.sup-pic .glyph-signal { stroke: var(--color-accent); }
.sup-get ul { list-style: none; margin: 0; padding: 0; }
.sup-get li { display: flex; gap: 1.4rem; padding: 1.3rem 0; border-bottom: 1px solid var(--color-border); }
.sup-get li:first-child { padding-top: 0; }
.sup-get li:last-child { border: 0; }
.sup-get li p { margin: 0; }
.sup-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.4rem; margin-bottom: 2rem; padding-bottom: 2rem; border-bottom: 1px solid var(--color-border); }
.sup-stats b { display: block; font: 600 clamp(2rem, 3.6vw, 3rem)/1 var(--font-display); letter-spacing: -0.02em; color: var(--color-accent-text); }
.sup-stats span { display: block; margin-top: 0.6rem; font: 560 1.05rem/1.25 var(--font-body); color: var(--color-heading); }
.sup-stats small { display: block; margin-top: 0.2rem; font: 400 0.95rem/1.35 var(--font-body); color: var(--color-text-muted); }
.sup-proof { margin-bottom: 1.4rem; }
.sup-sec p.sup-links { display: flex; flex-wrap: wrap; gap: 0.6rem 1.8rem; margin: 1.8rem 0 0; padding-top: 1.4rem; border-top: 1px solid var(--color-border); }
.sup-links a { font: 560 1.08rem/1.3 var(--font-body); color: var(--color-accent-text); text-decoration: underline; text-underline-offset: 0.25em; text-decoration-thickness: 1px; }
.sup-links a:hover { text-decoration-thickness: 2px; }
.sup-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 1.4rem; }
.sup-cards article { padding: 1.6rem; border: 1px solid var(--color-border); border-radius: 3px; }
.sup-cards .sup-pic { margin-bottom: 1.2rem; }
.sup-cards p { margin: 0; font-size: 1rem; }
.sup-pledge { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr); gap: clamp(2rem, 6vw, 5rem); margin-top: clamp(2rem, 6svh, 4rem); padding-block: clamp(2.5rem, 7svh, 4.5rem); border-top: 1px solid var(--color-border); scroll-margin-top: var(--bar-height, 4.6rem); }
.sup-pledge h2 { margin-bottom: 1.2rem; }
.sup-pledge p { margin: 0 0 1rem; font: 400 1.1rem/1.5 var(--font-body); color: var(--color-text); }
.sup-pledge p.sup-pledge__note { font-size: 0.95rem; color: var(--color-text-muted); }
.sup-pledge p a:not(.sup-button) { color: var(--color-accent-text); text-underline-offset: 0.25em; }
.sup-pledge p.sup-pledge__error { margin: 1rem 0 0; }
.sup-field { margin-bottom: 1.1rem; }
.sup-field label { display: block; margin-bottom: 0.45rem; font: 500 0.74rem/1.3 var(--font-label, ui-monospace, monospace); letter-spacing: 0.16em; text-transform: uppercase; color: var(--color-text-muted); }
.sup-field :is(input, select, textarea) { width: 100%; min-height: 44px; padding: 0.65rem 0.8rem; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 3px; color: var(--color-text); font: 400 1.05rem/1.4 var(--font-body); }
.sup-trap { position: absolute; left: -10000px; }

/* The activities page: the way to its parts, then dated entries under each other. */
.act-index { display: grid; }
.act-index a { display: grid; grid-template-columns: 2.6rem minmax(0, 1fr) auto; align-items: center; gap: 1.2rem; padding: 1.1rem 0; border-bottom: 1px solid var(--color-border); color: var(--color-heading); text-decoration: none; }
.act-index a:last-child { border: 0; }
.act-index b { display: block; font: 560 1.45rem/1.15 var(--font-display); }
.act-index a:hover b { color: var(--color-accent-text); }
.act-index small { display: block; margin-top: 0.2rem; font: 400 1rem/1.35 var(--font-body); color: var(--color-text-muted); }
.act-index i { font-style: normal; color: var(--color-accent-text); }
.sup-act { scroll-margin-top: var(--bar-height, 4.6rem); }
.act-group:not(:first-child) { margin-top: 3rem; }
.sup-sec p.act-label { margin: 0; padding-bottom: 0.9rem; border-bottom: 1px solid var(--color-border); font: 560 1.12rem/1.3 var(--font-body); color: var(--color-heading); }
.act-list { list-style: none; margin: 0; padding: 0; }
.act-list li { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr); gap: 1.4rem; padding: 1.4rem 0; border-bottom: 1px solid var(--color-border); }
.act-when { padding-top: 0.2rem; font: 400 1rem/1.4 var(--font-body); color: var(--color-text); }
.act-list li p { margin: 0; }
.act-list li p.act-note { margin-top: 0.5rem; font-size: 0.95rem; }
.act-list h3 a { color: inherit; text-decoration: none; }
.act-list h3 a:hover { color: var(--color-accent-text); }
.act-group--past li { padding: 1rem 0; }
.act-group--past h3 { font-size: 1.12rem; }
.act-group--past .act-when { color: var(--color-text-muted); }
.sup-sec p.act-doors { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem 1.8rem; margin: 1.8rem 0 0; }
.act-doors .sup-button { color: var(--color-on-accent); }
.act-link { font: 560 1.08rem/1.3 var(--font-body); color: var(--color-accent-text); text-decoration: underline; text-underline-offset: 0.25em; }
.sup-ask p.lab-date { margin: 0 0 0.8rem; font: 600 clamp(2.3rem, 4.2vw, 3.6rem)/1 var(--font-display); letter-spacing: -0.02em; color: var(--color-accent-text); }
.lab-when { display: block; margin-bottom: 0.5rem; font-weight: 560; color: var(--color-text); }
.sup-hero ~ .reading-page { max-width: 72rem; margin-inline: auto; padding-inline: clamp(1.25rem, 5vw, 4rem); }
.sup-hero ~ .reading-page .reading { max-width: 40rem; margin: 0; }
@media (max-width: 60rem) {
  .sup-hero, .sup-sec, .sup-pledge, .sup-cards { grid-template-columns: minmax(0, 1fr); }
  .sup-sec__head { position: static; }
  .sup-goals dl { grid-template-columns: 1fr 1fr; }
  .sup-goal { margin-right: 0; border-right: 0; border-bottom: 1px solid var(--color-border); }
}
@media (max-width: 36rem) {
  .sup-goals dl, .sup-stats { grid-template-columns: minmax(0, 1fr); }
  .act-list li { grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
}
`;
