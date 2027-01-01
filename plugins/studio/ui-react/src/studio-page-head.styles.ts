import * as stylex from "@stylexjs/stylex";

const WIDE_INSET = 36;
const PHONE_INLINE_INSET = 16;
const PHONE_TOP_INSET = 24;
export const headStyles: Record<
  | "root"
  | "inset"
  | "documentInset"
  | "documentNotice"
  | "row"
  | "hasAction"
  | "controlAndAction"
  | "control"
  | "switches"
  | "besideSwitches"
  | "copy"
  | "title"
  | "titleInput"
  | "titleGrow"
  | "titleIssue"
  | "metadata"
  | "documentAudience"
  | "phoneHidden"
  | "phoneOnly"
  | "savedLabel"
  | "collapsedTitle"
  | "phoneBarred"
  | "statusDetail"
  | "saveStatus"
  | "facts"
  | "fact"
  | "factMark"
  | "totals"
  | "total"
  | "totalLabel"
  | "totalValue"
  | "action"
  | "actions"
  | "navigation"
  | "intro",
  stylex.StyleXStyles
> = stylex.create({
  // Keep the real title field in its form and keyboard order. Editing or
  // validation expands it below the phone bar, without moving the writing
  // to Details or creating a second field.
  collapsedTitle: {
    minHeight: 0,
    "@media (max-width: 640px)": {
      ":not(:focus-within):not(:has(:placeholder-shown, :user-invalid, [aria-invalid=true]))":
        {
          marginTop: 0,
          height: 0,
          overflow: "hidden",
          paddingBottom: 0,
          borderBottomWidth: 0,
        },
    },
  },
  phoneOnly: {
    display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
  },
  savedLabel: {
    position: { default: null, "@media (max-width: 380px)": "absolute" },
    "@media (max-width: 380px)": {
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
    },
  },
  // A draft's save state, where Save changes stands for other entries.
  saveStatus: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 36,
    "@media (max-width: 640px)": {
      gap: 4,
      fontSize: 14,
      marginInlineStart: 5,
      minWidth: 30,
      justifyContent: "center",
      paddingInline: 0,
    },
    paddingInline: 4,
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    whiteSpace: "nowrap",
  },
  inset: {
    paddingTop: WIDE_INSET,
    paddingInline: WIDE_INSET,
    "@media (max-width: 640px)": {
      paddingTop: PHONE_TOP_INSET,
      paddingInline: PHONE_INLINE_INSET,
    },
  },
  documentInset: {
    marginTop: WIDE_INSET,
    marginInline: WIDE_INSET,
    "@media (min-width: 641px) and (max-height: 520px)": {
      marginTop: 4,
      marginInline: 16,
      paddingBottom: 4,
      rowGap: 0,
    },
    "@media (max-width: 640px)": {
      marginTop: PHONE_TOP_INSET,
      marginInline: PHONE_INLINE_INSET,
    },
  },
  // A line between the document's title and its text, in line with the title.
  documentNotice: {
    paddingBlock: 12,
    paddingInline: WIDE_INSET,
    "@media (min-width: 641px) and (max-height: 520px)": {
      paddingBlock: 6,
      paddingInline: 16,
    },
    "@media (max-width: 640px)": { paddingInline: PHONE_INLINE_INSET },
  },
  root: {
    display: "grid",
    gap: 8,
    margin: 0,
    paddingBottom: 18,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-text)",
    "@media (max-width: 640px)": { paddingBottom: 16 },
  },
  navigation: { gridColumn: "1 / -1" },
  hasAction: { gridTemplateColumns: "minmax(0, 1fr) auto" },
  controlAndAction: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr) auto auto",
      "@media (max-width: 640px)": "minmax(0, 1fr)",
    },
    alignItems: "center",
  },
  // Beside the title; on a phone, its own line under it.
  control: {
    alignSelf: "center",
    justifySelf: "end",
    minWidth: 0,
    maxWidth: "100%",
    "@media (max-width: 640px)": { gridColumn: "1 / -1", justifySelf: "start" },
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignItems: "baseline",
    gap: 12,
    minWidth: 0,
    // As tall as an action, so a head keeps its height whether a tab offers
    // one or not, and tabs under it do not move. On a phone the action is in
    // the top bar, so the row is only as tall as what it still holds.
    minHeight: { default: 44, "@media (max-width: 640px)": 0 },
  },
  copy: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 12,
    minWidth: 0,
  },
  // A hidden copy sizes the heading. Let long titles scroll within the
  // field before they push the writing and its tools out of the viewport.
  titleGrow: {
    display: "grid",
    gridTemplateRows: "minmax(0, 1fr)",
    maxHeight: { default: "3lh", "@media (max-height: 520px)": "2lh" },
    "::after": {
      content: "attr(data-value) ' '",
      overflow: "hidden",
      gridArea: "1 / 1 / 2 / 2",
      visibility: "hidden",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
  // A document's title edited in place reads as its heading.
  titleInput: {
    display: "block",
    gridArea: "1 / 1 / 2 / 2",
    width: "100%",
    minWidth: 0,
    minHeight: 0,
    overflowY: "auto",
    // A scrollbar would narrow the field but not the copy that wraps it.
    scrollbarWidth: "none",
    resize: "none",
    overflowWrap: "anywhere",
    margin: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: 4,
    backgroundColor: "transparent",
    color: "inherit",
    font: "inherit",
    fontVariationSettings: "inherit",
    letterSpacing: "inherit",
    lineHeight: "inherit",
    "::placeholder": { color: "var(--console-text-muted)" },
    // An emptied required title reads as invalid, as a field does.
    outlineWidth: {
      default: null,
      ":focus-visible": 2,
      ":user-invalid": 2,
    },
    outlineStyle: {
      default: null,
      ":focus-visible": "solid",
      ":user-invalid": "solid",
    },
    outlineColor: {
      default: null,
      ":focus-visible": "var(--console-accent)",
      ":user-invalid": "var(--console-err)",
    },
    // Outside, as on a link: the title has no padding to keep an inset ring off
    // its glyphs.
    outlineOffset: 2,
  },
  titleIssue: {
    display: "block",
    marginTop: 6,
    color: "var(--console-err)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 400,
    letterSpacing: 0,
  },
  title: {
    minWidth: 0,
    maxWidth: "100%",
    margin: 0,
    color: "var(--console-text)",
    fontFamily: "var(--console-display)",
    fontSize: 36,
    "@media (min-width: 641px) and (max-height: 520px)": { fontSize: 24 },
    fontVariationSettings: '"SOFT" 70,"opsz" 60',
    fontWeight: 600,
    letterSpacing: "-0.025em",
    lineHeight: 1.1,
    overflowWrap: "anywhere",
    // Beside the phone action a 29px title cut ordinary titles to "Resilience
    // Is Not…"; a smaller, tighter title keeps three lines before clamping.
    "@media (max-width: 640px)": {
      fontSize: 26,
      letterSpacing: "-0.01em",
      display: "-webkit-box",
      WebkitBoxOrient: "vertical",
      WebkitLineClamp: 3,
      // The editable title has its own scrollport and an outside focus ring.
      overflow: { default: "hidden", ":has(textarea)": "visible" },
    },
  },
  documentAudience: {
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 500,
    lineHeight: 1.5,
    color: "var(--console-text-dim)",
  },
  metadata: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    color: "var(--console-text-muted)",
    fontSize: 11.5,
    "@media (max-width: 640px)": { fontSize: 10.5 },
  },
  intro: {
    margin: 0,
    maxWidth: 640,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    lineHeight: 1.55,
    "@media (max-width: 640px)": { fontSize: 14 },
  },
  phoneHidden: {
    minWidth: 0,
    "@media (max-width: 640px)": { display: "none" },
  },
  // On a phone the top bar carries the title, so the head drops its rule.
  phoneBarred: {
    borderBottomWidth: { default: 2, "@media (max-width: 640px)": 0 },
    paddingBottom: { default: 18, "@media (max-width: 640px)": 4 },
  },
  statusDetail: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    lineHeight: 1.5,
  },
  facts: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px 22px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    "@media (max-width: 640px)": { fontSize: 13 },
  },
  fact: { display: "inline-flex", alignItems: "center", gap: 8 },
  // The mark carries the tone; a neutral fact keeps the muted text colour.
  factMark: {
    width: 8,
    height: 8,
    flexShrink: 0,
    borderRadius: "50%",
    backgroundColor: "currentColor",
  },
  totals: { display: "flex", flexWrap: "wrap", gap: 12, margin: 0 },
  total: { display: "inline-flex", alignItems: "baseline", gap: 5 },
  totalLabel: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
  },
  totalValue: {
    margin: 0,
    color: "var(--console-text)",
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    fontWeight: 600,
  },
  // A page with more than one action keeps them apart.
  actions: { display: "flex", alignItems: "center", gap: 8 },
  // With Ask docked, stack the view and lens rather than splitting the page title.
  besideSwitches: {
    width: { default: 360, "@media (max-width: 900px)": "100%" },
  },
  switches: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  action: {
    position: "relative",
    zIndex: 4,
    marginLeft: "auto",
    maxWidth: "100%",
    flexShrink: 0,
    "@media (max-width: 640px)": {
      maxHeight: {
        default: null,
        ":has([data-operator-action-result])": "calc(100dvh - 124px)",
      },
      overflowY: {
        default: null,
        ":has([data-operator-action-result])": "auto",
      },
      padding: { default: null, ":has([data-operator-action-result])": 12 },
      borderWidth: {
        default: null,
        ":has([data-operator-action-result])": 1,
      },
      borderStyle: {
        default: null,
        ":has([data-operator-action-result])": "solid",
      },
      borderColor: {
        default: null,
        ":has([data-operator-action-result])": "var(--console-rule-strong)",
      },
      backgroundColor: {
        default: null,
        ":has([data-operator-action-result])":
          "color-mix(in srgb, var(--console-card) 96%, transparent)",
      },
      boxShadow: {
        default: null,
        ":has([data-operator-action-result])":
          "0 18px 48px -18px color-mix(in srgb, var(--console-text) 55%, transparent)",
      },
    },
  },
});
