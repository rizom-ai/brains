import { describe, expect, it } from "bun:test";
import defaultThemeCSS from "@rizom/theme-default";
import themeCSS, { themeCSSOnly, FONT_IMPORT_RE } from "../src";

describe("theme-rizom-ai", () => {
  it("layers over theme-default, minus the base's font imports", () => {
    // The base's Barlow/JetBrains/partial-Fraunces imports are its own
    // register; this theme owns its full font set instead.
    const baseWithoutFonts = defaultThemeCSS.replace(FONT_IMPORT_RE, "");
    expect(themeCSS.startsWith(baseWithoutFonts)).toBe(true);
    expect(themeCSS).toContain(themeCSSOnly);
  });

  it("ships exactly the rev-5 font set — no dead font requests", () => {
    // Family names may survive in overridden base var stacks (no request);
    // what must not survive is an @import fetching them.
    expect(themeCSS).not.toMatch(/@import[^\n]*Barlow/);
    expect(themeCSS).not.toMatch(/@import[^\n]*JetBrains/);
    expect(themeCSSOnly).toContain("IBM+Plex+Sans");
    expect(themeCSSOnly).toContain("IBM+Plex+Mono");
    // Fraunces with the full SOFT axis: the brain screens dial SOFT 20,
    // below the 30..100 slice the base theme requests.
    expect(themeCSSOnly).toContain(
      "family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..900,0..100",
    );
  });

  it("keeps the page's texture in the fade behind the chrome", () => {
    // html paints --color-bg with the --bg-noise texture; a fade of plain
    // --color-bg over it showed the bar as a flat band against the page.
    expect(themeCSSOnly).toMatch(
      /\.bg-nav-fade \{\s*background:\s*var\(--bg-noise\),\s*linear-gradient\(/,
    );
  });

  it("defines the rev-5 palette", () => {
    // Deep indigo ground, warm off-white, brass/ruby/moss accents
    expect(themeCSSOnly).toContain("#14132b");
    expect(themeCSSOnly).toContain("#0e0d20");
    expect(themeCSSOnly).toContain("#faf8f3");
    expect(themeCSSOnly).toContain("#d4af37");
    expect(themeCSSOnly).toContain("#e07a6a");
    expect(themeCSSOnly).toContain("#9caf88");
  });

  it("ships light mode as first-class", () => {
    expect(themeCSSOnly).toContain('[data-theme="light"]');
    // Light-mode ink text and adjusted brass
    expect(themeCSSOnly).toContain("#23213a");
    expect(themeCSSOnly).toContain("#a8821c");
  });

  it("scopes per-room accents via data-room", () => {
    expect(themeCSSOnly).toContain('[data-room="work"]');
    expect(themeCSSOnly).toContain('[data-room="foundation"]');
  });

  it("declares the brand utility slots the sections consume", () => {
    for (const slot of [
      "--font-display",
      "--font-body",
      "--font-label",
      "--text-display-lg",
      "--text-body-lg",
      "--text-label-sm",
      "--spacing-section",
    ]) {
      expect(themeCSSOnly).toContain(slot);
    }
  });

  it("styles CTAs with dark ink on brass (rev-5 button contract)", () => {
    // The brand binds the CTA ink; the button token that consumes it is a
    // shared default in @rizom/theme-default, so assert the composed CSS.
    expect(themeCSSOnly).toContain("--color-on-accent: var(--palette-cta-ink)");
    expect(themeCSS).toContain(
      "--rizom-btn-primary-color: var(--color-on-accent)",
    );
  });
});

describe("light mode's call to action", () => {
  const light = themeCSSOnly.slice(
    themeCSSOnly.indexOf('[data-theme="light"] {\n    --palette-brass'),
  );
  const hex = (name: string): string => {
    const value = new RegExp(`--palette-${name}: (#[0-9a-f]{6})`).exec(light);
    if (!value?.[1]) throw new Error(`no light ${name}`);
    return value[1];
  };
  const luminance = (color: string): number => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5]
      .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string): number => {
    const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
      (x, y) => x - y,
    );
    return (high + 0.05) / (low + 0.05);
  };

  it("reads at 4.5:1 on the deep brass, which the plain brass does not reach", () => {
    expect(hex("brass-deep")).toBe("#8a6a12");
    expect(contrast(hex("cta-ink"), hex("brass-deep"))).toBeGreaterThan(4.5);
    expect(contrast(hex("cta-ink"), hex("brass"))).toBeLessThan(4.5);
  });

  // A button on the plain brass (Studio's, the public dashboard's, a form's)
  // takes the night ink; the rooms' ruby and moss keep the pale ink.
  it("sets dark words on the plain brass and pale words in the rooms", () => {
    const nightDeep = /--palette-night-deep: (#[0-9a-f]{6})/.exec(
      themeCSSOnly,
    )?.[1];
    if (!nightDeep) throw new Error("no night-deep");
    expect(light).toMatch(
      /^\[data-theme="light"\] \{[^}]*--color-on-accent: var\(--palette-night-deep\);/,
    );
    expect(contrast(nightDeep, hex("brass"))).toBeGreaterThan(4.6);
    for (const room of ["work", "foundation"]) {
      const block = themeCSSOnly.slice(
        themeCSSOnly.indexOf(`[data-room="${room}"] {`),
      );
      expect(block.slice(0, block.indexOf("}"))).toContain(
        "--color-on-accent: var(--palette-cta-ink);",
      );
    }
    expect(contrast(hex("cta-ink"), hex("ruby-soft"))).toBeGreaterThan(4.6);
    expect(contrast(hex("cta-ink"), hex("moss"))).toBeGreaterThan(4.6);
  });

  it("keeps a hovered button on the brass its words read on", () => {
    const block = light.slice(0, light.indexOf("}"));
    expect(block).toContain(
      "--rizom-btn-primary-hover-bg: var(--color-accent);",
    );
    expect(block).toContain(
      "--rizom-btn-primary-strong-hover-bg: var(--color-accent);",
    );
  });

  it("reads the moss as small text on every paper surface", () => {
    for (const surface of ["#faf8f3", "#f1ede2", "#f4f0e5"])
      expect(contrast(hex("moss"), surface)).toBeGreaterThan(4.6);
  });
});
