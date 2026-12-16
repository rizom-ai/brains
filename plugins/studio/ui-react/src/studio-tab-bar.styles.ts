import * as stylex from "@stylexjs/stylex";

/** The tab bar's height above the device's safe area. */
const BAR_HEIGHT = "64px";

/** Equal touch targets below the page; a section's destinations in a picker. */
export const tabBarStyles: Record<
  | "bar"
  | "tab"
  | "active"
  | "icon"
  | "iconActive"
  | "label"
  | "disclosure"
  | "light"
  | "space"
  | "sheetHeader"
  | "sheetTitle"
  | "jump"
  | "sheetScroll"
  | "sheetGroup"
  | "groupLabel"
  | "sheetList"
  | "option"
  | "optionLabel"
  | "optionActive"
  | "optionMark"
  | "optionCount"
  | "optionAttention",
  stylex.StyleXStyles
> = stylex.create({
  bar: {
    display: {
      default: "none",
      "@media (max-width: 900px)": {
        default: "flex",
        ":is([data-chat-keyboard] *)": "none",
      },
    },
    position: "fixed",
    insetInline: 0,
    bottom: 0,
    zIndex: 50,
    alignItems: "stretch",
    height: `calc(${BAR_HEIGHT} + env(safe-area-inset-bottom))`,
    paddingTop: 4,
    paddingLeft: "max(8px, env(safe-area-inset-left))",
    paddingRight: "max(8px, env(safe-area-inset-right))",
    paddingBottom: "calc(4px + env(safe-area-inset-bottom))",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    // The tint is translucent in some themes: layer it over an opaque ground.
    backgroundColor: "var(--console-bg)",
    backgroundImage:
      "linear-gradient(var(--console-card-soft), var(--console-card-soft))",
    fontFamily: "var(--console-ui)",
  },
  tab: {
    position: "relative",
    display: "flex",
    flex: "1 1 0",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minWidth: 0,
    minHeight: "var(--console-touch)",
    padding: "4px 2px",
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    fontWeight: 500,
    lineHeight: 1.2,
    cursor: "pointer",
    textDecoration: "none",
    touchAction: "manipulation",
    ":hover": { color: "var(--console-text)" },
    ":focus-visible": {
      outlineStyle: "solid",
      outlineWidth: 2,
      outlineColor: "var(--console-accent)",
      outlineOffset: -2,
    },
    borderRadius: 8,
  },
  active: {
    color: "var(--studio-current-ink, var(--console-accent-text))",
    fontWeight: 650,
  },
  icon: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: 44,
    height: 28,
    borderRadius: 10,
  },
  iconActive: {
    backgroundColor: "var(--studio-selected, var(--console-accent-soft))",
    color: "var(--studio-on-selected, var(--console-accent-text))",
  },
  label: { display: "inline-flex", alignItems: "center", gap: 2 },
  disclosure: {
    width: 10,
    height: 10,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
  light: {
    position: "absolute",
    top: 2,
    insetInlineEnd: 3,
    width: 7,
    height: 7,
    borderRadius: "50%",
    backgroundColor: "var(--console-accent)",
  },
  // Each page frame keeps its bottom clear of the bar while the bar shows.
  space: {
    paddingBottom: {
      default: null,
      ":has([data-studio-tab-bar])": {
        default: null,
        "@media (max-width: 900px)": {
          default: `calc(${BAR_HEIGHT} + env(safe-area-inset-bottom))`,
          ":is([data-chat-keyboard])": 0,
        },
      },
    },
  },
  // Keep the heading and group labels on whole-pixel rows so the focus
  // outline stays sharp when the picker is centered on tablets.
  sheetHeader: { minHeight: 28 },
  sheetTitle: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  jump: {
    minWidth: 0,
    maxWidth: "60%",
    minHeight: 44,
    paddingInline: 6,
    borderWidth: 0,
    borderRadius: 8,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-card)",
    fontFamily: "var(--console-ui)",
    fontWeight: 600,
    fontSize: 16,
    cursor: "pointer",
    outlineOffset: -2,
  },
  // Bound the list, not its heading or close button, even in landscape.
  sheetScroll: {
    minHeight: 0,
    maxHeight: "calc(80dvh - 120px - env(safe-area-inset-bottom))",
    overflowY: "auto",
    overscrollBehavior: "contain",
    marginInline: -8,
    paddingInline: 8,
    scrollPaddingBlock: 8,
  },
  sheetGroup: { marginTop: { default: 0, ":not(:first-child)": 18 } },
  groupLabel: {
    margin: "0 0 6px",
    paddingInline: 10,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.04em",
    lineHeight: "16px",
    textTransform: "uppercase",
  },
  sheetList: { margin: 0, padding: 0, listStyle: "none" },
  option: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    minHeight: "max(48px, var(--console-touch))",
    padding: "10px",
    borderWidth: 0,
    borderRadius: 8,
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    lineHeight: 1.4,
    textAlign: "start",
    textDecoration: "none",
    cursor: "pointer",
    ":hover": {
      backgroundColor: "var(--studio-current-field, var(--console-card-soft))",
    },
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: -2,
    },
  },
  optionLabel: { flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" },
  optionActive: {
    backgroundColor: "var(--studio-selected, var(--console-accent-soft))",
    color: "var(--studio-on-selected, var(--console-text))",
    fontWeight: 600,
  },
  optionMark: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 16,
    color: "inherit",
  },
  optionCount: {
    flexShrink: 0,
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    color: "inherit",
  },
  optionAttention: { fontWeight: 600 },
});
