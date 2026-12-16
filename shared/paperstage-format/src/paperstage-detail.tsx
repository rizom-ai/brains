import type { JSX } from "react";
import { CUTOUT_SETS, renderPaperstage } from "paperstage";
import { z } from "@brains/utils/zod";
import { STAGE_FONTS, stageFontPreloads } from "./stage-fonts";
import { pieceArt, piecePalette } from "./piece-art";

/** The stage a paperstage states, if it states one. */
function stageOf(props: unknown): string | undefined {
  if (typeof props !== "object" || props === null || !("stage" in props))
    return undefined;
  return typeof props.stage === "string" ? props.stage : undefined;
}

/**
 * The drawn cut-outs as inline images in `stage`'s inks, so a paperstage
 * that puts a piece on a screen shows it wherever the page is served.
 */
function pieceImages(stage: string | undefined): Record<string, string> {
  return Object.fromEntries(
    CUTOUT_SETS.flatMap((set) => set.pieces).map((piece) => [
      piece.id,
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pieceArt(piece.id, piecePalette(stage)) ?? "")}`,
    ]),
  );
}

/** The images a paperstage names, the brain's own over the drawn pieces. */
function withPieces(props: unknown, stage: string | undefined): unknown {
  if (typeof props !== "object" || props === null) return props;
  const own =
    "images" in props &&
    typeof props.images === "object" &&
    props.images !== null
      ? props.images
      : {};
  return { ...props, images: { ...pieceImages(stage), ...own } };
}

/**
 * Ways out under the player's ⋯, for a reader in an app with no back
 * button: the list the site keeps this paperstage in, as the site builder
 * addressed its entry, and home.
 */
function withWaysOut(props: unknown): unknown {
  if (typeof props !== "object" || props === null) return props;
  const {
    entry,
    action,
    embed,
    ...rest
  }: { entry?: unknown; action?: unknown; embed?: unknown } = props;
  // The player takes an action and an embed or none: a page without one
  // leaves it out (a draft names no embed, as no other site may play it).
  const acting = {
    ...(action !== null && action !== undefined && { action }),
    ...(embed !== null && embed !== undefined && { embed }),
  };
  // A page that names its ways out, a frame on another site naming none.
  if ("links" in rest && Array.isArray(rest.links))
    return { ...rest, ...acting };
  const list =
    typeof entry === "object" &&
    entry !== null &&
    "listUrl" in entry &&
    "listLabel" in entry &&
    typeof entry.listUrl === "string" &&
    typeof entry.listLabel === "string"
      ? [
          {
            label: `All ${entry.listLabel.toLowerCase()}`,
            href: entry.listUrl,
          },
        ]
      : [];
  return {
    ...rest,
    ...acting,
    links: [...list, { label: "Home", href: "/" }],
  };
}

/** What loading order reads of a page: its pictures and its opening screen's actors. */
const loadingSchema = z.object({
  images: z.record(z.string(), z.string()).catch({}),
  model: z
    .object({
      screens: z.array(
        z.object({
          faces: z.array(
            z.object({
              parts: z.array(
                z.object({ kind: z.string(), src: z.string().optional() }),
              ),
            }),
          ),
        }),
      ),
    })
    .catch({ screens: [] }),
});

/**
 * The page's pictures in the order a reader needs them: the opening
 * screen's first, every later screen's after, so a slow connection paints
 * the first screen before it fetches the rest.
 */
function inLoadingOrder(html: string, props: unknown): string {
  const page = loadingSchema.safeParse(props);
  if (!page.success) return html;
  const { images, model } = page.data;
  const first = new Set(
    (model.screens[0]?.faces ?? [])
      .flatMap((face) => face.parts)
      .flatMap((part) => {
        const url =
          part.kind === "actor" && part.src ? images[part.src] : undefined;
        return url ? [url] : [];
      }),
  );
  return html.replace(
    /<img src="([^"]*)"/g,
    (img, src: string) =>
      `${img} fetchpriority="${first.has(src.replace(/&amp;/g, "&")) ? "high" : "low"}"`,
  );
}

/**
 * The paperstage page as a brain template: the paperstage library's outline,
 * which the paperstage script turns into the live presentation, with the
 * typefaces its stage is set in. The wrapper takes no box of its own, so the
 * page's layout sees the paperstage itself.
 */
export function PaperstageDetail(props: unknown): JSX.Element {
  const stage = stageOf(props);
  const fonts = stage ? STAGE_FONTS[stage] : undefined;
  return (
    <>
      {fonts && <link rel="stylesheet" href={fonts} />}
      {stage &&
        stageFontPreloads(stage).map((href) => (
          <link
            key={href}
            rel="preload"
            href={href}
            as="font"
            type="font/woff2"
            crossOrigin=""
          />
        ))}
      <div
        style={{ display: "contents" }}
        dangerouslySetInnerHTML={{
          __html: inLoadingOrder(
            renderPaperstage(withPieces(withWaysOut(props), stage)),
            props,
          ),
        }}
      />
    </>
  );
}
