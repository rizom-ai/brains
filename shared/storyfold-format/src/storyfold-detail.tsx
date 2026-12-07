import type { JSX } from "react";
import { STAGE_FONTS, renderStoryfold } from "storyfold";

/** The stage a storyfold states, if it states one. */
function stageOf(props: unknown): string | undefined {
  if (typeof props !== "object" || props === null || !("stage" in props))
    return undefined;
  return typeof props.stage === "string" ? props.stage : undefined;
}

/**
 * The storyfold page as a brain template: the storyfold library's outline,
 * which the storyfold script turns into the live presentation, with the
 * typefaces its stage is set in. The wrapper takes no box of its own, so the
 * page's layout sees the storyfold itself.
 */
export function StoryfoldDetail(props: unknown): JSX.Element {
  const stage = stageOf(props);
  const fonts = stage ? STAGE_FONTS[stage] : undefined;
  return (
    <>
      {fonts && <link rel="stylesheet" href={fonts} />}
      <div
        style={{ display: "contents" }}
        dangerouslySetInnerHTML={{ __html: renderStoryfold(props) }}
      />
    </>
  );
}
