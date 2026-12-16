/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { selectionStyles as selection } from "./operator-selection.styles";
import { toneText } from "@brains/app-ui-react";
import type { DragEvent, ReactElement, ReactNode } from "react";
import { listStyles as s } from "./operator-list.styles";
type Density = "compact" | "comfortable";
type Tone = "neutral" | "good" | "warn" | "error";
export function OperatorList(props: {
  density: Density;
  presentation?:
    "standard" | "editorial" | "attention" | "activity" | "log" | undefined;
  children: ReactNode;
}): ReactElement {
  const root = stylex.props(
    s.list,
    props.density === "compact" && s.compactList,
  );
  return (
    <ol {...root} data-record-list="" data-presentation={props.presentation}>
      {props.children}
    </ol>
  );
}
/** Historical outcomes remain text/badges, not another active exception stripe. */
export function OperatorRecordRow(props: {
  density: Density;
  /** The item id, so other blocks in the view can point at this row. */
  rowId?: string | undefined;
  tone?: Tone | undefined;
  selected?: boolean | undefined;
  interactive?: boolean | undefined;
  master?: boolean | undefined;
  /** A matrix card, its foot under its copy. */
  card?: boolean | undefined;
  compactCard?: boolean | undefined;
  narrow?: boolean | undefined;
  stacked?: boolean | undefined;
  /** A rail in the row's tone marks it as waiting on the operator. */
  railed?: boolean | undefined;
  children: ReactNode;
  trailing?: ReactNode;
  /** A row that can be picked up and dropped elsewhere. */
  drag?: { onStart: (event: DragEvent) => void; onEnd: () => void } | undefined;
}): ReactElement {
  return (
    <li
      draggable={props.drag ? true : undefined}
      onDragStart={props.drag?.onStart}
      onDragEnd={props.drag?.onEnd}
      {...stylex.props(
        s.row,
        props.density === "compact" && s.compactRow,
        props.master && s.master,
        props.stacked && s.stacked,
        props.compactCard && s.compactCard,
        props.narrow && s.narrow,
        props.narrow && props.tone === "warn" && s.urgent,
        props.railed && s.railed,
        props.interactive && s.interactive,
        props.selected && selection.current,
      )}
      data-row-id={props.rowId}
      data-record-card={props.card ? "true" : undefined}
      data-tone={props.tone ?? "neutral"}
      aria-current={props.selected ? "true" : undefined}
    >
      {props.children}
      {props.trailing && (
        <div
          {...stylex.props(s.trailing, props.stacked && s.stackedTrailing)}
          data-record-trailing="true"
        >
          {props.trailing}
        </div>
      )}
    </li>
  );
}
export function OperatorBadge(props: {
  density: Density;
  tone?: Tone | undefined;
  children: ReactNode;
}): ReactElement {
  const tone = props.tone ?? "neutral";
  const compact = props.density === "compact";
  return (
    <span
      {...stylex.props(
        s.badge,
        compact && s.compactBadge,
        toneText(tone),
        compact && tone === "good" && s.compactGood,
        compact && tone === "warn" && s.compactWarn,
        compact && tone === "error" && s.compactError,
      )}
      data-tone={tone}
      data-record-badge="true"
    >
      {props.children}
    </span>
  );
}
