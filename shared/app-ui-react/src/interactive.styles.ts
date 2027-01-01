import * as stylex from "@stylexjs/stylex";

type InteractiveStyle =
  | "overlay"
  | "dialog"
  | "fullScreen"
  | "dialogTitle"
  | "dialogDescription"
  | "dialogHeader"
  | "dialogFooter"
  | "close"
  | "mark"
  | "disclosureTrigger"
  | "tabsList"
  | "tabsTrigger"
  | "tabsPanel"
  | "popup"
  | "menuItem"
  | "menuDanger"
  | "menuInset"
  | "menuLabel"
  | "menuSeparator"
  | "menuIndicator"
  | "menuShortcut"
  | "selectTrigger"
  | "selectSm"
  | "selectContent"
  | "selectViewport"
  | "selectItem"
  | "scrollButton";

/** The styles of the console's dialogs, tabs, menus and selects. */
export const interactiveStyles: Record<InteractiveStyle, stylex.StyleXStyles> =
  stylex.create({
    overlay: {
      backgroundColor:
        "color-mix(in srgb, var(--console-bg-deep) 68%, transparent)",
      backdropFilter: "blur(4px)",
      inset: 0,
      position: "fixed",
      zIndex: 1000,
    },
    dialog: {
      backgroundColor: "var(--console-card)",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "14px",
      borderStyle: "solid",
      borderWidth: "1px",
      boxShadow:
        "0 32px 80px -28px var(--console-shadow-ink, color-mix(in srgb, var(--console-bg-deep) 72%, transparent))",
      color: "var(--console-text)",
      overflowWrap: "anywhere",
      display: "grid",
      gap: "16px",
      left: "50%",
      maxHeight: "min(84dvh, 720px)",
      maxWidth: "calc(100vw - 32px)",
      outline: "none",
      overflowY: "auto",
      padding: "24px",
      position: "fixed",
      top: "50%",
      transform: "translate(-50%, -50%)",
      width: "min(520px, calc(100vw - 32px))",
      zIndex: 1001,
      "@media (max-width: 640px)": {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        bottom: 0,
        gap: "14px",
        left: 0,
        maxHeight: "min(88dvh, 760px)",
        maxWidth: "none",
        paddingBlockEnd: "calc(20px + env(safe-area-inset-bottom))",
        // The phone gutter, as every screen behind it has.
        paddingInline: "16px",
        top: "auto",
        transform: "none",
        width: "100%",
      },
    },
    fullScreen: {
      position: "fixed",
      zIndex: 1001,
      top: "var(--dialog-top, 0px)",
      left: 0,
      width: "100%",
      height: "var(--dialog-height, 100dvh)",
      display: "flex",
      flexDirection: "column",
      boxSizing: "border-box",
      padding:
        "env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)",
      backgroundColor: "var(--console-card)",
      color: "var(--console-text)",
      fontFamily: "var(--console-ui)",
      overflowWrap: "anywhere",
      overflowY: "auto",
      outline: "none",
    },
    dialogTitle: {
      color: "var(--console-text)",
      fontFamily: "var(--console-display)",
      fontSize: "22px",
      fontWeight: 500,
      lineHeight: 1.15,
      margin: 0,
    },
    dialogDescription: {
      color: "var(--console-text-dim)",
      fontSize: "14px",
      lineHeight: 1.55,
      margin: 0,
    },
    dialogHeader: {
      display: "grid",
      gap: "7px",
      paddingInlineEnd: "32px",
      "@media (max-width: 640px)": { paddingInlineEnd: "44px" },
    },
    dialogFooter: {
      display: "flex",
      gap: "10px",
      justifyContent: "flex-end",
      "@media (max-width: 640px)": {
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
      },
    },
    close: {
      alignItems: "center",
      appearance: "none",
      backgroundColor: "transparent",
      borderColor: "transparent",
      borderRadius: "7px",
      borderStyle: "solid",
      borderWidth: "1px",
      color: "var(--console-text-muted)",
      cursor: "pointer",
      display: "inline-flex",
      fontFamily: "var(--console-mono)",
      fontSize: "18px",
      height: "32px",
      justifyContent: "center",
      outline: "none",
      position: "absolute",
      right: "14px",
      top: "14px",
      width: "32px",
      "@media (max-width: 640px)": { width: "44px", height: "44px" },
      ":hover": {
        backgroundColor: "var(--console-rule)",
        color: "var(--console-text)",
      },
      ":focus-visible": {
        borderColor: "var(--console-accent)",
        boxShadow:
          "0 0 0 3px color-mix(in srgb, var(--console-accent) 20%, transparent)",
      },
    },
    mark: {
      alignItems: "center",
      backgroundColor:
        "color-mix(in srgb, var(--console-err) 12%, transparent)",
      borderRadius: "50%",
      color: "var(--console-err)",
      display: "inline-flex",
      fontFamily: "var(--console-mono)",
      fontSize: "18px",
      height: "36px",
      justifyContent: "center",
      width: "36px",
    },
    disclosureTrigger: {
      justifySelf: "start",
      minWidth: {
        default: null,
        "@media (max-width: 640px)": "var(--console-touch)",
      },
    },
    tabsList: {
      borderBottomColor: "var(--console-rule-strong)",
      borderBottomStyle: "solid",
      borderBottomWidth: "1px",
      display: "flex",
      gap: "4px",
      overflowX: "auto",
    },
    tabsTrigger: {
      appearance: "none",
      backgroundColor: "transparent",
      borderColor: "transparent",
      borderStyle: "solid",
      borderWidth: 0,
      borderBottomWidth: "2px",
      color: "var(--console-text-muted)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      fontWeight: 600,
      minHeight: { default: "40px", "@media (max-width: 640px)": "44px" },
      outline: "none",
      paddingInline: { default: "12px", "@media (max-width: 380px)": "6px" },
      whiteSpace: "nowrap",
      ":hover": { color: "var(--console-text)" },
      ":focus-visible": {
        boxShadow:
          "inset 0 0 0 2px color-mix(in srgb, var(--console-accent) 35%, transparent)",
      },
      ":is([data-state='active'])": {
        borderBottomColor: "var(--console-accent)",
        color: "var(--console-text)",
      },
    },
    tabsPanel: { outline: "none", paddingBlockStart: "16px" },
    popup: {
      backgroundColor: "var(--console-card)",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "9px",
      borderStyle: "solid",
      borderWidth: "1px",
      boxShadow:
        "0 18px 48px -22px var(--console-shadow-ink, color-mix(in srgb, var(--console-bg-deep) 76%, transparent))",
      color: "var(--console-text)",
      maxHeight: "var(--radix-dropdown-menu-content-available-height, 320px)",
      minWidth: "180px",
      overflowY: "auto",
      padding: "5px",
      zIndex: 1100,
    },
    menuItem: {
      alignItems: "center",
      borderRadius: "6px",
      color: "var(--console-text-dim)",
      cursor: "default",
      display: "flex",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      gap: "8px",
      // A finger's width on a phone, as every other control there.
      minHeight: { default: "34px", "@media (max-width: 640px)": "44px" },
      outline: "none",
      paddingBlock: "7px",
      paddingInline: "9px",
      position: "relative",
      userSelect: "none",
      ":focus": {
        backgroundColor: "var(--console-rule)",
        color: "var(--console-text)",
      },
      ":is([data-disabled])": { opacity: 0.45, pointerEvents: "none" },
    },
    menuDanger: {
      color: "var(--console-err)",
      ":focus": {
        backgroundColor:
          "color-mix(in srgb, var(--console-err) 11%, transparent)",
        color: "var(--console-err)",
      },
    },
    menuInset: { paddingInlineStart: "30px" },
    menuLabel: {
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-mono)",
      fontSize: "10px",
      letterSpacing: "0.1em",
      paddingBlock: "7px 5px",
      paddingInline: "9px",
      textTransform: "uppercase",
    },
    menuSeparator: {
      backgroundColor: "var(--console-rule)",
      height: "1px",
      marginBlock: "4px",
    },
    menuIndicator: {
      alignItems: "center",
      display: "flex",
      justifyContent: "center",
      left: "9px",
      position: "absolute",
      width: "14px",
    },
    menuShortcut: {
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-mono)",
      fontSize: "10px",
      marginInlineStart: "auto",
    },
    selectTrigger: {
      alignItems: "center",
      appearance: "none",
      backgroundColor: "var(--console-card)",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "7px",
      borderStyle: "solid",
      borderWidth: "1px",
      color: "var(--console-text)",
      cursor: "pointer",
      display: "inline-flex",
      fontFamily: "var(--console-ui)",
      fontSize: "16px",
      gap: "8px",
      justifyContent: "space-between",
      minHeight: "40px",
      minWidth: "160px",
      outline: "none",
      paddingInline: "11px",
      ":focus-visible": {
        borderColor: "var(--console-accent)",
        boxShadow:
          "0 0 0 3px color-mix(in srgb, var(--console-accent) 18%, transparent)",
      },
      ":is([data-placeholder])": { color: "var(--console-text-muted)" },
      ":disabled": { cursor: "not-allowed", opacity: 0.5 },
    },
    selectSm: { fontSize: "13px", minHeight: "34px" },
    selectContent: {
      maxHeight: "var(--radix-select-content-available-height, 320px)",
      minWidth: "var(--radix-select-trigger-width, 180px)",
    },
    selectViewport: { padding: "5px" },
    selectItem: { paddingInlineEnd: "30px" },
    scrollButton: {
      alignItems: "center",
      color: "var(--console-text-muted)",
      display: "flex",
      height: "28px",
      justifyContent: "center",
    },
  });
