/** @jsxImportSource react */
import type { ComponentProps, ReactElement } from "react";
import { segmentedStyles as s } from "./operator-segmented.styles";
import { styledProps } from "./styled-props";

/** Hosts own roles, selection, counts, and interactions; native ARIA drives paint. */
export function OperatorSegmentedGroup(
  props: ComponentProps<"div"> & {
    flush?: boolean | undefined;
    /** One row on any width, scrolled sideways instead of wrapped. */
    scroll?: boolean | undefined;
  },
): ReactElement {
  const { flush, scroll, ...attributes } = props;
  return (
    <div
      {...styledProps(
        attributes,
        s.group,
        flush === true && s.flush,
        scroll === true && s.scroll,
      )}
    />
  );
}
export function OperatorSegmentedButton(
  props: ComponentProps<"button"> & {
    emphasis?: "attention" | undefined;
    /** In a scrolling group: kept to one line at its own width. */
    scroll?: boolean | undefined;
  },
): ReactElement {
  const { emphasis, scroll, ...attributes } = props;
  return (
    <button
      type="button"
      {...styledProps(
        attributes,
        s.button,
        emphasis === "attention" && s.attention,
        scroll === true && s.scrollButton,
      )}
    />
  );
}
