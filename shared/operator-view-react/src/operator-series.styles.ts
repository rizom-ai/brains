import * as stylex from "@stylexjs/stylex";

export const seriesStyles: Record<
  | "figure"
  | "caption"
  | "chart"
  | "flat"
  | "hit"
  | "marker"
  | "bar"
  | "busiest"
  | "missing"
  | "axis"
  | "peak"
  | "markers"
  | "markerItem"
  | "swatch",
  stylex.StyleXStyles
> = stylex.create({
  figure: {
    display: "grid",
    gap: "8px",
    margin: 0,
    minWidth: 0,
  },
  caption: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: "10px",
    letterSpacing: "0.12em",
    textTransform: "uppercase",
  },
  chart: {
    display: "block",
    width: "100%",
    height: "140px",
    overflow: "visible",
  },
  // Nothing to plot: keep the timeline, drop the empty plot area.
  flat: { height: "24px" },
  hit: {
    fill: "transparent",
  },
  // Strong enough to find in either climate; the key under the chart names it.
  marker: {
    fill: "color-mix(in srgb, var(--console-accent) 34%, transparent)",
  },
  bar: {
    fill: {
      default: "color-mix(in srgb, var(--console-accent) 72%, transparent)",
      ":hover": "var(--console-accent)",
    },
    transition: "fill 120ms ease",
  },
  // The busiest point stands out at full strength.
  busiest: { fill: "var(--console-accent)" },
  missing: {
    fill: "none",
    stroke: "var(--console-rule-strong)",
    strokeDasharray: "2 2",
  },
  axis: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    // Dates are read, not decoration: muted, not faint, in every climate.
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: "10px",
    letterSpacing: "0.06em",
  },
  peak: {
    color: "var(--console-text-muted)",
  },
  markers: {
    display: "grid",
    gap: 4,
    margin: "8px 0 0",
    padding: 0,
    listStyle: "none",
    color: "var(--console-text-muted)",
    fontSize: 12,
  },
  markerItem: { display: "flex", alignItems: "center", gap: 6 },
  swatch: {
    flex: "0 0 auto",
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor:
      "color-mix(in srgb, var(--console-accent) 34%, transparent)",
  },
});
