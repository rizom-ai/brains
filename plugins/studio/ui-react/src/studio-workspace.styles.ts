import * as stylex from "@stylexjs/stylex";
import { headStyles } from "./studio-page-head.styles";
import { typographyStyles } from "./studio-typography.styles";

/** Workspace measure and remaining panel slots during the shared StyleX migration. */
export const workspaceStyles: Record<
  "surface",
  stylex.StyleXStyles<{
    [key: `--operator-${string}`]: string;
    width?: string;
    boxSizing?: string;
    minWidth?: string;
    minHeight?: string;
    paddingBottom?: string;
    overflowY?: string;
  }>
> = stylex.create({
  surface: {
    width: "100%",
    boxSizing: "border-box",
    minWidth: "0",
    minHeight: "0",
    paddingBottom: "48px",
    overflowY: "auto",
    "@media (max-width: 640px)": {
      paddingBottom: "calc(38px + env(safe-area-inset-bottom))",
      overflowY: "visible",
      "--operator-sections-gap": "22px",
      "--operator-month-bleed": "-14px",
      "--operator-sections-padding-top": "18px",
    },
    "--operator-section-spacing": "0",
    "--operator-section-transform": "none",
  },
});

const compact = stylex.create({
  workspace: {
    "@media (max-width: 640px)": {
      paddingTop: 0,
      "--operator-sections-padding-top": "10px",
    },
  },
});

export const inboxStyles: Record<
  "summary" | "counts" | "sources" | "warn" | "filter" | "priority",
  stylex.StyleXStyles
> = stylex.create({
  summary: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    paddingBlock: 6,
    fontFamily: "var(--console-ui)",
    color: "var(--console-text)",
  },
  counts: {
    display: "grid",
    marginInlineEnd: "auto",
    fontSize: 15,
    lineHeight: 1.35,
  },
  sources: { fontSize: 12, color: "var(--console-text-muted)" },
  warn: { color: "var(--console-warn)" },
  filter: {
    display: "grid",
    placeItems: "center",
    minHeight: 44,
    minWidth: 44,
    fontFamily: "inherit",
    fontWeight: 600,
    fontSize: 14,
    padding: 0,
    cursor: "pointer",
    backgroundColor: "transparent",
    borderWidth: 0,
    color: "var(--console-accent-text)",
    outlineOffset: 2,
  },
  priority: {
    padding: "7px 10px",
    borderRadius: 10,
    boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
    color: {
      default: "var(--console-text)",
      ":is([aria-pressed=true] span)": "var(--console-on-accent)",
    },
    backgroundColor: {
      default: "transparent",
      ":is([aria-pressed=true] span)": "var(--console-accent)",
    },
  },
});

export function workspaceClassName(name: string, dense = false): string {
  return `${name} ${stylex.props(workspaceStyles.surface, headStyles.inset, typographyStyles.operatorRoles, dense && compact.workspace).className ?? ""}`;
}
