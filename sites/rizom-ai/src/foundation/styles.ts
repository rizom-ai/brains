/**
 * The Foundation's own styles, served as /styles/foundation.css: the reading
 * pages (one body column, set for reading rather than scanning) and the
 * large figures in the story. Only the theme's variables are used, so light
 * and dark follow the site's toggle.
 */
export const FOUNDATION_STYLESHEET_PATH = "/styles/foundation.css";

export const foundationStyles = `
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
`;
