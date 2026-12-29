import * as stylex from "@stylexjs/stylex";

type EditorStyle =
  | "status"
  | "draftControl"
  | "audienceHint"
  | "listingRow"
  | "publication"
  | "propertiesHead"
  | "propertiesLabel"
  | "pipeline";
export const editorStyles: Record<EditorStyle, stylex.StyleXStyles> =
  stylex.create({
    status: {
      display: "inline-flex",
      alignItems: "baseline",
      flexWrap: "wrap",
      gap: "6px",
      fontFamily: "var(--console-ui)",
      fontSize: "12px",
      color: "var(--console-text-muted)",
    },
    draftControl: { minHeight: 44 },
    audienceHint: { marginTop: 8, color: "var(--console-text-dim)" },
    listingRow: {
      gridTemplateColumns: "36px minmax(0, 1fr) auto",
      // A phone gives the title the width; the date goes under it.
      "@media (max-width: 640px)": {
        gridTemplateColumns: "24px minmax(0, 1fr)",
      },
    },
    publication: {
      display: "block",
      marginTop: "4px",
      fontFamily: "var(--console-ui)",
      fontSize: "11px",
      fontWeight: 400,
      color: "var(--console-text-muted)",
      textTransform: "capitalize",
      letterSpacing: 0,
    },
    propertiesHead: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: "15px",
      paddingBottom: 0,
      "@media (max-width: 640px)": { display: "none" },
    },
    propertiesLabel: {
      color: "var(--console-text-muted)",
      margin: 0,
    },
    pipeline: {
      "--console-bg": "var(--console-text)",
      "--console-frame": "var(--console-text)",
      backgroundColor: "var(--console-card)",
      color: "var(--console-text-muted)",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
      minHeight: "44px",
    },
  });
export function editorClassName(
  hook: string,
  ...styles: stylex.StyleXStyles[]
): string {
  return `${hook} ${stylex.props(...styles).className ?? ""}`;
}
