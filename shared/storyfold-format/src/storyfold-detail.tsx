import type { JSX } from "react";
import { renderStoryfold } from "storyfold";

/**
 * The storyfold page as a brain template: the storyfold library's outline,
 * which the storyfold script turns into the live presentation. The wrapper
 * takes no box of its own, so the page's layout sees the storyfold itself.
 */
export function StoryfoldDetail(props: unknown): JSX.Element {
  return (
    <div
      style={{ display: "contents" }}
      dangerouslySetInnerHTML={{ __html: renderStoryfold(props) }}
    />
  );
}
