/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { layoutStyles as s } from "./operator-layout.styles";
import { panelColumnsStyles as panels } from "./operator-panel-columns.styles";

export function OperatorColumns(props: {
  primary: ReactNode;
  /** None while the rail has made way for something else. */
  aside: ReactNode | undefined;
  density: "compact" | "comfortable";
  /** Children supply their own section spacing and supporting separators. */
  joined?: boolean;
  presentation?: "panels";
}): ReactElement {
  const compact = props.density === "compact";
  const panelLayout = props.presentation === "panels";
  const Aside = panelLayout ? "aside" : "div";
  const root = stylex.props(
    panelLayout
      ? panels.root
      : props.aside === undefined
        ? s.region
        : s.columns,
    !panelLayout && compact && props.aside !== undefined && s.compactColumns,
  );
  const primary = stylex.props(
    s.region,
    props.joined && s.joinedRegion,
    panelLayout && panels.primary,
  );
  const aside = stylex.props(
    s.asideRegion,
    s.region,
    compact && s.compactAside,
    props.joined && s.joinedRegion,
    panelLayout && panels.aside,
  );
  return (
    <div
      {...root}
      data-columns=""
      data-columns-presentation={props.presentation}
    >
      <div {...primary} data-column="primary">
        {props.primary}
      </div>
      {props.aside !== undefined && (
        <Aside {...aside} data-column="aside">
          {props.aside}
        </Aside>
      )}
    </div>
  );
}
