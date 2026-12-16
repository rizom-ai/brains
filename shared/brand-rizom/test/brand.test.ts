import { describe, expect, it } from "bun:test";
import { CONSOLE_THEME_CSS } from "@brains/console-theme";
import { withThemeBase } from "@brains/theme-base";
import { RIZOM_CONSOLE_CSS } from "../src/console";
import postcss, { type Root } from "postcss";
import {
  RIZOM_BRAND_ASSETS,
  RIZOM_CLIMATE_BACKGROUNDS,
  RIZOM_BRAND_CSS,
  RIZOM_BRAND_FONTS_CSS,
  RIZOM_GLYPHS,
} from "../src";

const root = postcss.parse(RIZOM_BRAND_CSS);
const brandSelector = ':root[data-brand="rizom"]';
type Mode = "light" | "dark";

function declarations(
  css: Root,
  selectors: readonly string[],
): Map<string, string> {
  const values = new Map<string, string>();
  css.walkRules((rule) => {
    // Motion overrides are checked separately, not applied unconditionally.
    if (rule.parent?.type === "atrule" && rule.parent.name === "media") return;
    if (!selectors.includes(rule.selector)) return;
    rule.walkDecls((declaration) => {
      values.set(declaration.prop, declaration.value);
    });
  });
  return values;
}

function tokens(mode: Mode, console = false): Map<string, string> {
  return declarations(
    postcss.parse(
      `${withThemeBase(RIZOM_BRAND_CSS)}\n${console ? CONSOLE_THEME_CSS : ""}`,
    ),
    [
      `[data-theme="${mode}"]`,
      brandSelector,
      ...(mode === "dark" ? [`${brandSelector}[data-theme="dark"]`] : []),
      ...(console
        ? [
            `[data-climate="${mode === "dark" ? "instrument" : "paper"}"]`,
            "[data-climate]",
          ]
        : []),
    ],
  );
}

function resolve(
  values: Map<string, string>,
  name: string,
  trail: string[] = [],
): string {
  if (trail.includes(name))
    throw new Error(`Cyclic token: ${[...trail, name].join(" → ")}`);
  const value = values.get(name);
  if (!value) throw new Error(`Missing token: ${name}`);
  return value.replace(/var\((--[\w-]+)\)/g, (_match, target: string) =>
    resolve(values, target, [...trail, name]),
  );
}

function luminance(hex: string): number {
  if (!/^#[a-f0-9]{6}$/i.test(hex))
    throw new Error(`Expected a hex colour, received ${hex}`);
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return (
    (channels[0] ?? 0) * 0.2126 +
    (channels[1] ?? 0) * 0.7152 +
    (channels[2] ?? 0) * 0.0722
  );
}

function contrast(a: string, b: string): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
    (a, b) => a - b,
  );
  return (high + 0.05) / (low + 0.05);
}

describe("opt-in Rizom primitives", () => {
  it("exposes the same climate backgrounds outside CSS", () => {
    expect(resolve(tokens("light", true), "--console-bg")).toBe(
      RIZOM_CLIMATE_BACKGROUNDS.paper,
    );
    expect(resolve(tokens("dark", true), "--console-bg")).toBe(
      RIZOM_CLIMATE_BACKGROUNDS.instrument,
    );
  });

  it("is scoped to an explicitly branded document, with no element styling", () => {
    root.walkRules((rule) => {
      expect(rule.selector.startsWith(brandSelector)).toBe(true);
      rule.walkDecls((declaration) => {
        expect(
          declaration.prop.startsWith("--") ||
            declaration.prop === "color-scheme",
        ).toBe(true);
      });
    });
    expect(RIZOM_BRAND_CSS).not.toMatch(/@import|@font-face|url\(|@theme\b/);
    expect(RIZOM_BRAND_CSS).not.toContain("--console-");
  });

  it("keeps raw colours in the immutable palette, not in semantic roles", () => {
    root.walkDecls((declaration) => {
      if (declaration.value.includes("#"))
        expect(declaration.prop.startsWith("--palette-rizom-")).toBe(true);
      if (declaration.prop.startsWith("--palette-")) {
        expect(
          declaration.parent?.type === "rule" && declaration.parent.selector,
        ).toBe(brandSelector);
        expect(declaration.value).toMatch(/^#[a-f0-9]{6}$/);
      }
    });
    const light = tokens("light");
    expect(resolve(light, "--palette-rizom-chalk")).toBe("#f5f3eb");
    expect(resolve(light, "--palette-rizom-carbon")).toBe("#20231f");
    expect(resolve(light, "--rizom-artwork")).toBe("#ef4627");
    expect(resolve(light, "--rizom-highlight")).toBe("#daed73");
  });

  it("has no missing or cyclic brand token references when composed with theme-base", () => {
    for (const mode of ["light", "dark"] as const) {
      const values = tokens(mode);
      for (const name of declarations(root, [
        brandSelector,
        `${brandSelector}[data-theme="dark"]`,
      ]).keys()) {
        expect(resolve(values, name)).not.toContain("var(");
      }
    }
  });

  it("distinguishes its light and dark grounds without changing the pigments", () => {
    const light = tokens("light");
    const dark = tokens("dark");
    expect(resolve(light, "--color-bg")).toBe("#f5f3eb");
    expect(resolve(dark, "--color-bg")).toBe("#20231f");
    for (const role of [
      "--rizom-artwork",
      "--rizom-highlight",
      "--rizom-on-artwork",
      "--rizom-on-highlight",
    ]) {
      expect(resolve(light, role)).toBe(resolve(dark, role));
    }
  });

  it("aliases into the existing console contract, without inventing another one", () => {
    for (const mode of ["light", "dark"] as const) {
      const values = tokens(mode, true);
      for (const [consoleRole, semanticRole] of [
        ["--console-bg", "--color-bg"],
        ["--console-card", "--color-bg-card"],
        ["--console-text", "--color-text"],
        ["--console-accent", "--color-accent"],
        ["--console-on-accent", "--color-on-accent"],
        ["--console-ok", "--color-status-success-text"],
        ["--console-warn", "--color-status-warning-text"],
        ["--console-err", "--color-status-danger-text"],
      ] as const)
        expect(resolve(values, consoleRole)).toBe(
          resolve(values, semanticRole),
        );
    }
  });

  it("makes fonts a separate opt-in, with no hidden network-loading rules", () => {
    const fonts = postcss.parse(RIZOM_BRAND_FONTS_CSS);
    expect(RIZOM_BRAND_FONTS_CSS).not.toMatch(/@import|url\(["']?https?:/);
    expect(RIZOM_BRAND_FONTS_CSS).toContain("SIL OPEN FONT LICENSE");
    const faces: string[] = [];
    fonts.walkAtRules("font-face", (rule) => {
      const fields = new Map<string, string>();
      rule.walkDecls((decl) => {
        fields.set(decl.prop, decl.value);
      });
      expect(fields.get("font-display")).toBe("swap");
      expect(fields.get("src")).toMatch(
        /^url\("data:font\/woff2;base64,d09GMg/,
      );
      faces.push(
        [
          fields.get("font-family"),
          fields.get("font-style"),
          fields.get("font-weight"),
        ].join(" "),
      );
    });
    expect(faces.sort()).toEqual([
      '"Bricolage Grotesque" normal 400 800',
      '"IBM Plex Mono" normal 400',
      '"IBM Plex Mono" normal 500',
      '"Source Sans 3" italic 400 700',
      '"Source Sans 3" normal 400 700',
    ]);
    expect(RIZOM_BRAND_CSS).not.toContain("fonts.googleapis.com");
    expect(resolve(tokens("light"), "--font-sans")).toContain("system-ui");
  });

  it("lets consumers honour reduced motion through a zero duration token", () => {
    const durations: string[] = [];
    root.walkAtRules("media", (rule) => {
      expect(rule.params).toBe("(prefers-reduced-motion: reduce)");
      rule.walkDecls("--rizom-motion-duration", (declaration) => {
        durations.push(declaration.value);
      });
    });
    expect(durations).toEqual(["0ms"]);
  });
});

describe("console accents", () => {
  const sheet = postcss.parse(RIZOM_CONSOLE_CSS);
  for (const mode of ["dark", "light"]) {
    it(`${mode}: all profile inks contrast with text and surfaces`, () => {
      for (const accent of ["vermilion", "pine", "ocean", "plum", "ochre"]) {
        const values = declarations(sheet, [
          ":root",
          `:root[data-theme="${mode}"]`,
          `[data-profile-accent="${accent}"]`,
        ]);
        expect(values.get("--color-accent")).toBe(`var(--profile-${accent})`);
        const ink = resolve(values, "--color-accent");
        for (const token of [
          "--color-on-accent",
          "--color-bg",
          "--color-bg-subtle",
          "--color-bg-muted",
        ]) {
          expect(contrast(ink, resolve(values, token))).toBeGreaterThanOrEqual(
            4.5,
          );
        }
      }
    });
  }
});

describe("readable semantic pairs", () => {
  for (const mode of ["light", "dark"] as const) {
    const values = tokens(mode);
    for (const surface of [
      "--color-bg",
      "--color-bg-card",
      "--color-bg-muted",
      "--color-bg-deep",
    ]) {
      for (const text of [
        "--color-text",
        "--color-text-muted",
        "--color-text-light",
        "--color-accent-text",
        "--color-secondary-text",
      ]) {
        it(`${mode}: ${text} reads at 4.5:1 on ${surface}`, () => {
          expect(
            contrast(resolve(values, text), resolve(values, surface)),
          ).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
    for (const fill of ["--color-accent", "--color-brand-hover"]) {
      it(`${mode}: button ink reads on ${fill}`, () => {
        expect(
          contrast(resolve(values, "--color-on-accent"), resolve(values, fill)),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
    for (const [ink, fill] of [
      ["--color-selection-text", "--color-selection-bg"],
      ["--rizom-on-artwork", "--rizom-artwork"],
      ["--rizom-on-highlight", "--rizom-highlight"],
    ] as const) {
      it(`${mode}: ${ink} reads on ${fill}`, () => {
        expect(
          contrast(resolve(values, ink), resolve(values, fill)),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("SVG master assets", () => {
  it("exports the seven reusable masters as SVG source", () => {
    expect(Object.keys(RIZOM_BRAND_ASSETS)).toEqual([
      "mark",
      "markInverse",
      "markMono",
      "wordmark",
      "wordmarkInverse",
      "favicon",
      "socialCard",
    ]);
    expect(Object.isFrozen(RIZOM_BRAND_ASSETS)).toBe(true);
  });

  for (const [name, svg] of Object.entries(RIZOM_BRAND_ASSETS)) {
    it(`${name} is a self-contained, named vector with no font dependency`, () => {
      expect(svg).toMatch(/<svg\b[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
      expect(svg).toMatch(/\bviewBox="[\d. -]+"/);
      expect(svg).toMatch(/\bwidth="\d+"/);
      expect(svg).toMatch(/\bheight="\d+"/);
      expect(svg).toMatch(/\baria-label="Rizom[^"<>]*"/);
      expect(svg).toMatch(/<title>Rizom[^<>]*<\/title>/);
      expect(svg).toContain("<path");
      expect(svg).not.toMatch(
        /<(?:script|foreignObject|image|text|style)\b|\bon\w+\s*=|\b(?:href|font-family)\s*=|url\(/i,
      );
      const palette = [...declarations(root, [brandSelector]).values()].filter(
        (value) => /^#[a-f0-9]{6}$/i.test(value),
      );
      for (const pigment of svg.match(/#[a-f0-9]{6}\b/gi) ?? [])
        expect(palette).toContain(pigment.toLowerCase());
    });
  }

  it("retains the approved open-joint geometry, gap, and line weight", () => {
    for (const svg of [
      RIZOM_BRAND_ASSETS.mark,
      RIZOM_BRAND_ASSETS.markInverse,
      RIZOM_BRAND_ASSETS.markMono,
      RIZOM_BRAND_ASSETS.favicon,
    ]) {
      expect(svg).toContain(
        'd="M58 20H32A12 12 0 0 0 20 32V64A12 12 0 0 0 32 76H58"',
      );
      expect(svg).toContain(
        'd="M62 44H88A12 12 0 0 1 100 56V88A12 12 0 0 1 88 100H62"',
      );
      expect(svg.match(/stroke-width="18"/g)).toHaveLength(2);
    }
    expect(
      RIZOM_BRAND_ASSETS.markMono.match(/stroke="currentColor"/g),
    ).toHaveLength(2);
  });

  it("shares one set of custom letterforms across light, dark and social masters", () => {
    const { wordmark, wordmarkInverse, socialCard } = RIZOM_BRAND_ASSETS;
    expect(wordmarkInverse).toBe(wordmark.replaceAll("#20231f", "#f5f3eb"));
    const paths = wordmarkInverse.match(/\bd="[^"]+"/g) ?? [];
    expect(paths).toHaveLength(7);
    for (const path of paths) expect(socialCard).toContain(path);
  });

  it("exports two paths per pictogram without hard-coded colours or markup", () => {
    for (const paths of Object.values(RIZOM_GLYPHS)) {
      expect(paths).toHaveLength(2);
      for (const d of paths) expect(d).toMatch(/^M[MLHVQAZ\d .-]+$/i);
    }
  });

  it("provides a recognisable small icon and a standard social-card canvas", () => {
    expect(RIZOM_BRAND_ASSETS.favicon).toContain('width="32" height="32"');
    expect(RIZOM_BRAND_ASSETS.socialCard).toContain('viewBox="0 0 1200 630"');
  });
});
