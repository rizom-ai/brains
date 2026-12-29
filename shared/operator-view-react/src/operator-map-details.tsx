/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { mapDetailsStyles as s } from "./operator-map-details.styles";
import { styledProps } from "./styled-props";
import { disclosureStyles } from "./operator-disclosure.styles";
import {
  OperatorSummaryItem,
  OperatorSummaryList,
  OperatorSummaryMetadata,
  OperatorSummarySeparator,
} from "./operator-summary-list";

export function OperatorMapIndex(
  props: ComponentProps<"aside"> & {
    heading: string;
    description: string;
    remainder?: ReactNode;
    note?: ReactNode;
  },
): ReactElement {
  const { heading, description, remainder, note, children, ...attributes } =
    props;
  return (
    <aside {...styledProps(attributes, s.index)} data-map-index>
      <header {...stylex.props(s.heading)}>
        <h3 {...stylex.props(s.title)}>{heading}</h3>
        <p {...stylex.props(s.description)}>{description}</p>
      </header>
      <ol {...stylex.props(s.list)}>{children}</ol>
      {remainder !== undefined && remainder !== null && remainder !== false && (
        <p {...stylex.props(s.remainder)} data-map-index-remainder>
          {remainder}
        </p>
      )}
      {note !== undefined && note !== null && note !== false && (
        <p {...stylex.props(s.note)} data-map-index-note>
          {note}
        </p>
      )}
    </aside>
  );
}

/** The host owns selection and identifiers; compiled styles read native ARIA state. */
export function OperatorMapIndexItem(
  props: ComponentProps<"button"> & {
    rank: string;
    label: string;
    count: string | number;
  },
): ReactElement {
  const { rank, label, count, ...attributes } = props;
  return (
    <li {...stylex.props(s.item)}>
      <button
        {...styledProps(attributes, s.control)}
        type={attributes.type ?? "button"}
        title={attributes.title ?? label}
      >
        <span {...stylex.props(s.rank)}>{rank}</span>
        <strong {...stylex.props(s.label)}>{label}</strong>
        <b {...stylex.props(s.value)}>{count}</b>
      </button>
    </li>
  );
}

export function OperatorMapLegend(props: ComponentProps<"div">): ReactElement {
  return <div {...styledProps(props, s.legend)} role={props.role ?? "group"} />;
}

/**
 * One legend entry. The host draws the marker as SVG marks in a 14-unit box
 * centered on the origin, with the same mark components its map draws with,
 * so the legend shows exactly what the map shows.
 */
export function OperatorMapLegendItem(
  props: ComponentProps<"span"> & { label: string },
): ReactElement {
  const { label, children, ...attributes } = props;
  return (
    <span {...styledProps(attributes, s.legendItem)}>
      <svg
        {...stylex.props(s.marker)}
        viewBox="-7 -7 14 14"
        aria-hidden="true"
        focusable="false"
      >
        {children}
      </svg>
      {label}
    </span>
  );
}

export function OperatorMapLegendNote(
  props: ComponentProps<"span">,
): ReactElement {
  return <span {...styledProps(props, s.legendNote)} />;
}

export interface OperatorMapListEntry {
  id: string;
  name: string;
  /** What the map shows of the entry: status, distance, group. */
  facts: readonly string[];
}

/**
 * The text equivalent of a map, under it for everyone: a closed disclosure
 * that lists each drawn entry with the facts its mark and place encode.
 */
export function OperatorMapList(
  props: Omit<ComponentProps<"details">, "children"> & {
    label: string;
    entries: readonly OperatorMapListEntry[];
  },
): ReactElement {
  const { label, entries, ...attributes } = props;
  return (
    <details {...styledProps(attributes, s.mapList)} data-map-list="">
      <summary {...stylex.props(disclosureStyles.trigger, s.mapListTrigger)}>
        {`${label} (${entries.length})`}
      </summary>
      <OperatorSummaryList>
        {entries.map((entry) => (
          <OperatorSummaryItem
            key={entry.id}
            data-map-list-item=""
            heading={entry.name}
            metadata={
              <OperatorSummaryMetadata>
                {entry.facts.map((fact, index) => (
                  <span key={`${index}:${fact}`}>
                    {index > 0 && (
                      <OperatorSummarySeparator>·</OperatorSummarySeparator>
                    )}
                    {fact}
                  </span>
                ))}
              </OperatorSummaryMetadata>
            }
          />
        ))}
      </OperatorSummaryList>
    </details>
  );
}
