/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { toneText } from "@brains/app-ui-react";
import type { ComponentProps, ReactElement } from "react";
import { mapStyles as s } from "./operator-map.styles";
import { styledProps } from "./styled-props";

/** Hosts supply the visualization, supporting content, and all data interpretation. */
export function OperatorMapFrame(
  props: ComponentProps<"div"> & {
    layout?: "split";
    joined?: boolean;
    ambient?: boolean;
  },
): ReactElement {
  const { layout, joined, ambient, ...attributes } = props;
  return (
    <div
      {...styledProps(
        attributes,
        s.frame,
        layout === "split" && s.split,
        joined && s.joined,
        ambient && s.ambient,
      )}
    />
  );
}

export function OperatorMapCanvas(props: ComponentProps<"div">): ReactElement {
  return <div {...styledProps(props, s.canvas)} />;
}

/** Decorative coordinate labels; meaningful axes also belong in the SVG description. */
export function OperatorMapCoordinates(props: {
  start: string;
  end: string;
}): ReactElement {
  return (
    <div {...stylex.props(s.coordinates)} aria-hidden="true">
      <span>{props.start}</span>
      <span>{props.end}</span>
    </div>
  );
}

export function OperatorMapGraphic(
  props: ComponentProps<"svg"> & {
    presentation?: "tall";
    /**
     * Names the pan. The host script makes the pan a named, focusable group
     * only while it scrolls, so the keyboard reaches and pans it there and
     * meets no empty tab stop where the map fits.
     */
    panLabel: string;
  },
): ReactElement {
  const { presentation, panLabel, ...attributes } = props;
  // On a phone a map is drawn large enough to read its labels and pans
  // sideways, opening on its centre, rather than being cropped. The drawing
  // stays one labeled image.
  return (
    <div {...stylex.props(s.pan)} data-map-pan="" data-map-pan-label={panLabel}>
      <svg
        {...styledProps(
          attributes,
          s.graphic,
          presentation === "tall" && s.tallGraphic,
        )}
      />
    </div>
  );
}

export function OperatorMapEmpty(props: ComponentProps<"div">): ReactElement {
  return <div {...styledProps(props, s.empty)} />;
}

interface MapMetric {
  label: string;
  value: string | number;
}

export function OperatorMapSummary(
  props: Omit<ComponentProps<"div">, "children"> & {
    metrics:
      | readonly [MapMetric, MapMetric]
      | readonly [MapMetric, MapMetric, MapMetric];
    status: string;
    tone: "neutral" | "good" | "warn";
  },
): ReactElement {
  const { metrics, status, tone, ...attributes } = props;
  return (
    <div
      {...styledProps(
        attributes,
        s.summary,
        metrics.length === 2 && s.summaryPair,
      )}
      role={attributes.role ?? "group"}
    >
      {metrics.map((metric, index) => (
        <dl key={`${index}:${metric.label}`} {...stylex.props(s.metric)}>
          <dt {...stylex.props(s.label)}>{metric.label}</dt>
          <dd {...stylex.props(s.valueCell)}>
            <strong {...stylex.props(s.value)}>{metric.value}</strong>
          </dd>
        </dl>
      ))}
      <p {...stylex.props(s.status, toneText(tone))} data-tone={tone}>
        <i {...stylex.props(s.statusDot)} aria-hidden="true" />
        {status}
      </p>
    </div>
  );
}
