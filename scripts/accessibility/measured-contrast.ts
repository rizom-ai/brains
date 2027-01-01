import type axe from "axe-core";
import { PNG } from "pngjs";
import { evaluatePageWith } from "../console-visual/page";

/**
 * Contrast that axe leaves undecided — text over gradients, images, glyphs
 * outside the basic plane — measured as drawn: the text is hidden, the page
 * is captured, and its color is compared with every background pixel under
 * it.
 */

export type Rgba = readonly [number, number, number, number];
type Rgb = readonly [number, number, number];

const RGB =
  /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/;

// Chromium returns color-mix(in srgb, …) as normalized sRGB channels.
const SRGB =
  /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)$/;

/** A computed CSS color as RGBA, or undefined for a color space it cannot read. */
export function parseCssColor(value: string): Rgba | undefined {
  if (value === "transparent") return [0, 0, 0, 0];
  const input = value.trim();
  const normalized = SRGB.exec(input);
  const match = normalized ?? RGB.exec(input);
  if (!match) return undefined;
  const scale = normalized ? 255 : 1;
  const alpha = match[4] ?? "1";
  const color: Rgba = [
    Number(match[1]) * scale,
    Number(match[2]) * scale,
    Number(match[3]) * scale,
    alpha.endsWith("%") ? Number(alpha.slice(0, -1)) / 100 : Number(alpha),
  ];
  return color.every((value, i) => value >= 0 && value <= (i === 3 ? 1 : 255))
    ? color
    : undefined;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast between two opaque colors. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgb): Rgb {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];
}

/** The lowest contrast the text color makes with any of the pixels. */
export function worstContrast(text: Rgba, pixels: readonly Rgb[]): number {
  return pixels.reduce(
    (worst, pixel) => Math.min(worst, contrastRatio(over(text, pixel), pixel)),
    Number.POSITIVE_INFINITY,
  );
}

/**
 * AA asks 4.5:1 of body text and 3:1 of large text (24px, or 18.66px bold).
 * A glyph hidden from assistive technology is a graphic: 3:1.
 */
export function requiredContrast(text: {
  fontSize: number;
  fontWeight: number;
  hidden: boolean;
}): number {
  const large =
    text.fontSize >= 24 || (text.fontSize >= 18.66 && text.fontWeight >= 700);
  return large || text.hidden ? 3 : 4.5;
}

/** Undecided because something covers the text: its pixels are not its own. */
const COVERED = new Set(["elmPartiallyObscured", "elmPartiallyObscuring"]);

export interface MeasuredContrast {
  target: string;
  ratio: number;
  required: number;
  /** Where it was read, in CSS pixels of the viewport. */
  boxes: { x: number; y: number; width: number; height: number }[];
  color: string;
}

export interface ContrastMeasurement {
  measured: MeasuredContrast[];
  /** Covered, off screen, or with a color it cannot read. */
  skipped: string[];
}

interface Probe {
  target: string;
  color: string;
  /** An SVG label drawn over its own halo: its background is the halo. */
  halo?: string | undefined;
  fontSize: number;
  fontWeight: number;
  hidden: boolean;
  /** The text's boxes, in CSS pixels of the viewport. */
  boxes: { x: number; y: number; width: number; height: number }[];
}

/**
 * Measures every color-contrast node axe left incomplete on the current page,
 * then puts the page back as it was.
 */
export async function measureUndecidedContrast(
  page: Bun.WebView,
  incomplete: readonly axe.Result[],
  capture: () => Promise<Buffer>,
): Promise<ContrastMeasurement> {
  const nodes = incomplete
    .filter((rule) => rule.id === "color-contrast")
    .flatMap((rule) => rule.nodes);
  const covered = nodes
    .filter((node) =>
      node.any.some((check) =>
        COVERED.has(
          String((check.data as { messageKey?: string } | null)?.messageKey),
        ),
      ),
    )
    .map((node) => node.target.join(" "));
  const targets = nodes
    .filter((node) => node.target.length === 1)
    .map((node) => String(node.target[0]))
    .filter((target) => !covered.includes(target));
  if (targets.length === 0) return { measured: [], skipped: covered };

  const probes = await evaluatePageWith(
    page,
    (selectors: string[]) => {
      // Every color is read before any text is hidden.
      const found = selectors.flatMap((target) => {
        const element = document.querySelector<HTMLElement>(target);
        if (!element) return [];
        const computed = getComputedStyle(element);
        // SVG text paints with fill; a stroke painted first is its halo.
        const svg = element instanceof SVGElement;
        const halo =
          svg &&
          computed.stroke !== "none" &&
          Number.parseFloat(computed.strokeWidth) > 0 &&
          computed.paintOrder.startsWith("stroke")
            ? computed.stroke
            : undefined;
        const range = document.createRange();
        const texts = Array.from(element.childNodes).filter(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const boxes = texts.length
          ? texts.flatMap((node) => {
              range.selectNodeContents(node);
              return Array.from(range.getClientRects());
            })
          : ((): DOMRect[] => {
              // A control draws its text inside its padding.
              const rect = element.getBoundingClientRect();
              const px = (value: string): number =>
                Number.parseFloat(value) || 0;
              const left =
                px(computed.borderLeftWidth) + px(computed.paddingLeft);
              const top = px(computed.borderTopWidth) + px(computed.paddingTop);
              const right =
                px(computed.borderRightWidth) + px(computed.paddingRight);
              const bottom =
                px(computed.borderBottomWidth) + px(computed.paddingBottom);
              return [
                new DOMRect(
                  rect.x + left,
                  rect.y + top,
                  rect.width - left - right,
                  rect.height - top - bottom,
                ),
              ];
            })();
        // Text clipped by its element (an ellipsis) is not drawn past it.
        const own = element.getBoundingClientRect();
        const visible = boxes
          .map((box) => {
            const left = Math.max(0, box.x, own.left);
            const top = Math.max(0, box.y, own.top);
            return {
              x: left,
              y: top,
              width: Math.min(innerWidth, box.right, own.right) - left,
              height: Math.min(innerHeight, box.bottom, own.bottom) - top,
            };
          })
          .filter((box) => box.width >= 1 && box.height >= 1)
          // Text under a scrim, a card or a sheet, even in part, is not what
          // anyone reads there: like axe, leave it to the person checking.
          .filter((box) =>
            [
              [0.5, 0.5],
              [0.1, 0.2],
              [0.9, 0.2],
              [0.1, 0.8],
              [0.9, 0.8],
            ].every(([dx = 0, dy = 0]) => {
              const top = document.elementFromPoint(
                box.x + box.width * dx,
                box.y + box.height * dy,
              );
              return (
                top !== null && (element.contains(top) || top.contains(element))
              );
            }),
          );
        if (!visible.length || !element.checkVisibility()) return [];
        return [
          {
            element,
            target,
            color: svg ? computed.fill : computed.color,
            halo,
            fontSize: Number.parseFloat(computed.fontSize),
            fontWeight: Number.parseFloat(computed.fontWeight) || 400,
            hidden: element.closest('[aria-hidden="true"]') !== null,
            boxes: visible,
          },
        ];
      });
      // A stylesheet on axe's own selectors, not a mark on each element: an
      // editor redraws any line whose attributes change under it.
      const hidden = found.flatMap(({ target }) => [
        target,
        `${target} *`,
        `${target}::before`,
        `${target}::after`,
      ]);
      const style = document.createElement("style");
      style.setAttribute("data-contrast-probe", "");
      style.textContent = `${hidden.join(",")}{fill:transparent!important;stroke:transparent!important;color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}`;
      document.head.append(style);
      return found.map(({ element: _element, ...probe }) => probe);
    },
    targets,
  );

  let image: Buffer;
  try {
    image = await capture();
  } finally {
    await evaluatePageWith(
      page,
      () => {
        document.querySelector("style[data-contrast-probe]")?.remove();
        return true;
      },
      null,
    );
  }

  const png = PNG.sync.read(image);
  const viewportWidth = await evaluatePageWith(page, () => innerWidth, null);
  const scale = png.width / viewportWidth;
  const pixelsIn = (box: Probe["boxes"][number]): Rgb[] => {
    const x0 = Math.floor(box.x * scale);
    const y0 = Math.floor(box.y * scale);
    const x1 = Math.min(png.width, Math.ceil((box.x + box.width) * scale));
    const y1 = Math.min(png.height, Math.ceil((box.y + box.height) * scale));
    return Array.from(
      { length: Math.max(0, y1 - y0) },
      (_, dy) => y0 + dy,
    ).flatMap((y) =>
      Array.from({ length: Math.max(0, x1 - x0) }, (_, dx) => {
        const offset = (y * png.width + x0 + dx) * 4;
        return [
          png.data[offset] ?? 0,
          png.data[offset + 1] ?? 0,
          png.data[offset + 2] ?? 0,
        ] as const;
      }),
    );
  };

  // A halo lies over what the map draws behind the label.
  const haloed = (halo: string | undefined, pixels: Rgb[]): Rgb[] => {
    const color = halo === undefined ? undefined : parseCssColor(halo);
    return color ? pixels.map((pixel) => over(color, pixel)) : pixels;
  };
  const measured = (probes as Probe[]).flatMap((probe) => {
    const color = parseCssColor(probe.color);
    if (!color) return [];
    return [
      {
        target: probe.target,
        ratio: worstContrast(
          color,
          haloed(probe.halo, probe.boxes.flatMap(pixelsIn)),
        ),
        required: requiredContrast(probe),
        boxes: probe.boxes,
        color: probe.color,
      },
    ];
  });
  const measuredTargets = new Set(measured.map((entry) => entry.target));
  return {
    measured,
    skipped: [
      ...covered,
      ...targets.filter((target) => !measuredTargets.has(target)),
    ],
  };
}
