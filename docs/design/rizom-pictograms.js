// Both studies open directly from disk. Build the local sprite without a
// module server, cross-document SVG references or a request to a Brain.
(() => {
  // Path pairs from shared/brand-rizom/src/glyphs.ts (ink, signal).
  const glyphs = {
    brain: [
      "M11 3H6a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h5",
      "M13 8h5a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5",
    ],
    file: [
      "M13 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-7M8 16h7M8 12h4",
      "M14 3v3a3 3 0 0 0 3 3h3z",
    ],
    calendar: [
      "M4 9h16M12 21H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4M8 2v5M16 2v5",
      "M15 15h6v6h-6z",
    ],
    answer: [
      "M15 3H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h2v3l5-4h5a3 3 0 0 0 3-3v-5M7 9h6M7 13h9",
      "M17 3h4v4",
    ],
    person: [
      "M3 21v-3a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v3",
      "M8 6.5a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
    ],
    team: [
      "M2 21v-3a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v3M5 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0",
      "M15 3.5a3.5 3.5 0 0 1 0 7M17 14a4 4 0 0 1 4 4v3",
    ],
    network: [
      "M9 3h6v6H9zM3 16h5v5H3zM16 16h5v5h-5z",
      "M5.5 14v-1a2 2 0 0 1 2-2h1M18.5 14v-1a2 2 0 0 0-2-2h-1M10 18.5h4",
    ],
    terminal: [
      "M21 11V7a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-2",
      "M7 9l3 3-3 3M13 15h4",
    ],
    site: [
      "M21 10V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h4M3 9h15M8 10v8",
      "M13 21l8-8M14 13h7v7",
    ],
    link: ["M10 16H8A5 5 0 0 1 8 6h3M14 8h2a5 5 0 0 1 0 10h-3", "M8 12h8"],
  };
  const symbols = Object.entries(glyphs).map(
    ([key, [ink, signal]]) =>
      `<symbol id="joint-${key}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="butt" stroke-linejoin="miter"><path d="${ink}"/><path stroke="var(--signal, currentColor)" d="${signal}"/></symbol>`,
  );
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${symbols.join("")}</defs></svg>`,
  );
  const strip = document.querySelector(".pictograms");
  for (const key of Object.keys(glyphs)) {
    strip.insertAdjacentHTML(
      "beforeend",
      `<li><svg width="36" height="36" aria-hidden="true"><use href="#joint-${key}"/></svg>${key}</li>`,
    );
  }
  const toggle = document.querySelector("[data-ink]");
  toggle.addEventListener("click", () => {
    const mono = strip.classList.toggle("mono");
    toggle.setAttribute("aria-pressed", String(mono));
  });
})();
