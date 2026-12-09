import type { JSX } from "react";
import { STAGE_FONTS, renderPaperstage } from "paperstage";

/** The stage a paperstage states, if it states one. */
function stageOf(props: unknown): string | undefined {
  if (typeof props !== "object" || props === null || !("stage" in props))
    return undefined;
  return typeof props.stage === "string" ? props.stage : undefined;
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
        dangerouslySetInnerHTML={{ __html: renderPaperstage(props) }}
      />
    </>
  );
}
