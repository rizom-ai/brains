/**
 * A flat drawing is traced in four tones, each a CSS variable with the flat
 * stage's own color as its fallback (`var(--ps-flat-ink, #18132A)`). A
 * picture shown as an `<img>` cannot see the page's variables, so on any
 * stage but Flat a page script fills them in from the stage: a theme may
 * set `--ps-flat-ink`, `--ps-flat-mid`, `--ps-flat-accent` and
 * `--ps-flat-light` on `.paperstage`; otherwise they come from the stage's
 * ink, soft ink and accent, and its paper tinted with the accent.
 */

import { FLAT_TONES } from "./piece-art";

/** The path a site serves the script at, beside the paperstage script. */
export const FLAT_INK_SCRIPT_SRC = "/scripts/paperstage-flat.js";

/** A flat drawing's SVG with its tone variables filled in from `tones`; a tone not given keeps its fallback. */
export function inkFlatSvg(
  text: string,
  tones: Readonly<Record<string, string>>,
): string {
  return text.replace(
    /var\((--ps-flat-[a-z]+),\s*(#[0-9A-Fa-f]{3,8})\)/g,
    (_match: string, name: string, fallback: string) => tones[name] ?? fallback,
  );
}

/**
 * A flat drawing's SVG with today's tones as its fallbacks: a drawing traced
 * before a tone changed shows the new one wherever no stage sets it.
 */
export function withCurrentFlatTones(text: string): string {
  return text.replace(
    /var\((--ps-flat-[a-z]+),\s*#[0-9A-Fa-f]{3,8}\)/g,
    (match: string, name: string) => {
      const tone = FLAT_TONES.find((one) => one.variable === name);
      return tone ? `var(${name}, ${tone.hex})` : match;
    },
  );
}

/**
 * The browser side, as a statement: `inkFlat(root, from?)` colors every
 * flat drawing under `root` for the stage it stands on, or for `from`
 * when it stands on none. A drawing's own file is
 * fetched once; its colored copy is kept per stage colors, so a stage that
 * plays again shows it at once.
 */
export const FLAT_INK_LOGIC: string = `
  const inkFlatSvg = ${inkFlatSvg.toString()};
  const FLAT_DRAWING = /\\/paperstage\\/drawn\\/[^/?#]+--flat\\.svg$/;
  const flatTexts = new Map();
  const flatInked = new Map();
  const flatTone = (stage, value) => {
    const probe = document.createElement("i");
    probe.style.color = value;
    probe.style.display = "none";
    stage.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  };
  const flatTones = (stage) => {
    const css = getComputedStyle(stage);
    const own = (name) => css.getPropertyValue(name).trim();
    const pick = (name, from) => own(name) || own(from);
    return {
      "--ps-flat-ink": flatTone(stage, pick("--ps-flat-ink", "--ps-ink")),
      "--ps-flat-mid": flatTone(stage, pick("--ps-flat-mid", "--ps-ink-soft")),
      "--ps-flat-accent": flatTone(stage, pick("--ps-flat-accent", "--ps-accent")),
      "--ps-flat-light": flatTone(
        stage,
        own("--ps-flat-light") ||
          "color-mix(in srgb, " + (own("--ps-paper") || "#fff") + " 80%, " + (own("--ps-accent") || "#888") + ")",
      ),
    };
  };
  const inkFlat = (root, from) => {
    for (const img of root.querySelectorAll("img")) {
      const src = img.dataset.psFlat || img.getAttribute("src") || "";
      let path = "";
      try {
        path = new URL(src, location.href).pathname;
      } catch {}
      if (!FLAT_DRAWING.test(path)) continue;
      // A picture shown off its stage, as a thumbnail, takes the stage it is from.
      const stage = img.closest(".paperstage") || from;
      if (!stage) continue;
      img.dataset.psFlat = src;
      // On the flat stage a drawing shows its own colors.
      if (getComputedStyle(stage).getPropertyValue("--ps-stage").trim() === "flat") {
        if (img.getAttribute("src") !== src) img.setAttribute("src", src);
        continue;
      }
      const tones = flatTones(stage);
      const key = src + " " + Object.values(tones).join(" ");
      const ready = flatInked.get(key);
      if (ready) {
        if (img.getAttribute("src") !== ready) img.setAttribute("src", ready);
        continue;
      }
      if (!flatTexts.has(src))
        flatTexts.set(
          src,
          fetch(src).then((response) => (response.ok ? response.text() : "")),
        );
      flatTexts.get(src).then((text) => {
        if (!text) return;
        const inked = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(inkFlatSvg(text, tones));
        flatInked.set(key, inked);
        if (img.dataset.psFlat === src) img.setAttribute("src", inked);
      }).catch(() => {});
    }
  };
`;

/** The page script: colors the flat drawings once the page is read. */
export const flatInkScript: string = `(() => {${FLAT_INK_LOGIC}
  const run = () => document.querySelectorAll(".paperstage").forEach((root) => inkFlat(root));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", run);
})();
`;
