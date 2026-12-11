import type { JSX } from "react";
import { CUTOUT_SETS, STAGE_FONTS, renderPaperstage } from "paperstage";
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
      <div
        style={{ display: "contents" }}
        dangerouslySetInnerHTML={{
          __html: renderPaperstage(withPieces(props, stage)),
        }}
      />
    </>
  );
}
