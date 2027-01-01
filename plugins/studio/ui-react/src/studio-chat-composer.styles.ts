import * as stylex from "@stylexjs/stylex";

/** The composer: the message field, sending, and the files attached to it. */
export const chatComposerStyles: Record<
  | "reference"
  | "reviewJump"
  | "composerSpace"
  | "jumpLabel"
  | "composerBar"
  | "uploadStrip"
  | "uploadHint"
  | "uploadPreview"
  | "filename"
  | "uploadName"
  | "composerHint"
  | "form"
  | "phoneForm"
  | "noFiles"
  | "phoneSend"
  | "sendSurface"
  | "guide"
  | "guideRow"
  | "guideToggle"
  | "guideCopy"
  | "guideLabel"
  | "guideTitle"
  | "guideTrack"
  | "guideSegment"
  | "guideActive"
  | "guideSkipped"
  | "guideDone"
  | "guideList"
  | "guideItem"
  | "guideCurrent"
  | "composer"
  | "input"
  | "attachButton"
  | "attachIcon"
  | "uploadInput"
  | "uploadList"
  | "upload",
  stylex.StyleXStyles
> = stylex.create({
  reference: {
    display: "grid",
    gap: 4,
    textAlign: "start",
    overflowWrap: "anywhere",
    minWidth: 0,
    ":hover": { backgroundColor: "var(--console-card-soft)" },
  },
  reviewJump: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: "8px 12px",
    minHeight: 40,
    marginBottom: 8,
    borderWidth: 0,
    borderRadius: 10,
    backgroundColor: "var(--console-accent-soft)",
    color: "var(--console-accent-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    cursor: "pointer",
    ":hover": { color: "var(--console-text)" },
  },
  composerSpace: { flex: 1 },
  jumpLabel: {
    display: {
      default: "inline",
      "@media (max-height: 520px)": "none",
    },
  },
  // Send sits at the end, under the hand that types; attaching, when
  // offered, at the start.
  composerBar: {
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: { default: 8, "@media (max-width: 640px)": 0 },
  },
  uploadStrip: {
    gridColumn: "1 / -1",
    display: "flex",
    overflowX: "auto",
    maxHeight: 100,
    gap: 8,
    minWidth: 0,
    scrollbarWidth: "thin",
    marginBottom: 6,
    "@media (max-width: 640px)": {
      maxHeight: 76,
      marginBottom: 0,
      padding: "4px 4px 0",
      scrollSnapType: "x proximity",
    },
  },
  uploadHint: { gridColumn: "1 / -1", paddingInline: 8 },
  uploadPreview: { width: 40, height: 40, objectFit: "cover", borderRadius: 4 },
  filename: {
    display: "block",
    "@media (max-width: 640px)": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontWeight: 600,
    },
  },
  uploadName: { minWidth: 0, flex: 1, overflowWrap: "anywhere", fontSize: 12 },
  composerHint: {
    display: {
      default: "block",
      "@media (max-width: 640px)": "none",
      "@media (max-height: 520px)": "none",
      "@media (pointer: coarse)": "none",
    },
    marginTop: 8,
    fontSize: 11,
    lineHeight: 1.4,
    color: "var(--console-text-muted)",
  },
  form: {
    display: "grid",
    order: -1,
    flexShrink: 0,
    gridTemplateColumns: {
      default: "minmax(0,1fr)",
      "@media (max-height: 520px)": "minmax(0,1fr) auto",
    },
    gap: 4,
    minWidth: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: "var(--console-rule-strong)",
      ":focus-within": "var(--console-accent)",
    },
    // The whole composer shows focus, so the message field draws no second
    // ring inside it.
    boxShadow: {
      default: "var(--console-shadow-card)",
      ":focus-within": "0 0 0 1px var(--console-accent)",
    },
    borderRadius: 12,
    padding: {
      default: "8px 10px",
      "@media (max-height: 520px)": "2px 6px",
    },
    backgroundColor: "var(--console-card)",
  },
  phoneForm: {
    gridTemplateColumns: "44px minmax(0,1fr) auto",
    alignItems: "end",
    padding: 3,
    gap: 0,
  },
  noFiles: {
    gridTemplateColumns: "minmax(0,1fr) auto",
    paddingInlineStart: 10,
  },
  phoneSend: {
    width: 44,
    height: 44,
    paddingInline: 0,
    paddingBlock: 0,
    ":disabled": { opacity: 1 },
  },
  sendSurface: {
    display: "grid",
    placeItems: "center",
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: {
      default: "var(--console-accent)",
      ":is(:disabled *)": "var(--console-card-soft)",
    },
    color: {
      default: "var(--console-on-accent)",
      ":is(:disabled *)": "var(--console-text-muted)",
    },
  },
  guide: { marginBottom: 8, paddingInline: 4, color: "var(--console-text)" },
  guideRow: { display: "flex", gap: 4, alignItems: "center" },
  guideToggle: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    gap: 8,
    alignItems: "center",
    paddingBlock: 6,
    paddingInline: 0,
    minHeight: 44,
    backgroundColor: "transparent",
    borderWidth: 0,
    cursor: "pointer",
    color: "inherit",
    textAlign: "start",
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  guideCopy: { minWidth: 0, display: "grid", gap: 3 },
  guideLabel: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  guideTitle: {
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 600,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  guideTrack: { display: "flex", gap: 4 },
  guideSegment: {
    height: 3,
    flex: 1,
    backgroundColor: "var(--console-rule)",
    borderRadius: 2,
  },
  guideDone: { backgroundColor: "var(--console-text-muted)" },
  guideSkipped: { backgroundColor: "var(--console-rule-strong)" },
  guideActive: { backgroundColor: "var(--console-accent)" },
  guideList: {
    maxHeight: "24dvh",
    overflowY: "auto",
    margin: 0,
    paddingBlock: 6,
    paddingInline: 0,
    listStyleType: "none",
  },
  guideItem: {
    display: "grid",
    gridTemplateColumns: "16px minmax(0,1fr) auto",
    alignItems: "baseline",
    gap: 6,
    fontSize: 13,
    paddingBlock: 5,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  guideCurrent: { color: "var(--console-accent-text)", fontWeight: 600 },
  composer: {
    flexShrink: 0,
    minWidth: 0,
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
    // Scroll from the bottom in short windows: keep the field and Send in
    // reach when the attachment strip and the keyboard compete for space.
    display: {
      default: "block",
      "@media (max-height: 520px)": "flex",
      ":is([data-chat-keyboard] *)": "flex",
    },
    flexDirection: "column-reverse",
    maxHeight: {
      default: null,
      "@media (max-height: 520px)": {
        default: "max(62px, calc(100% - 132px))",
        ":has(.studio-chat-upload-strip)": "max(62px, calc(100% - 72px))",
      },
      ":is([data-chat-keyboard] *)": {
        default: "max(62px, calc(100% - 68px))",
        "@media (max-height: 520px)": {
          default: "max(62px, calc(100% - 44px))",
          ":has(.studio-chat-upload-strip)": "100%",
        },
      },
    },
    overflowY: {
      default: null,
      "@media (max-height: 520px)": "auto",
      ":is([data-chat-keyboard] *)": "auto",
    },
    padding: {
      default: "10px 24px 16px",
      "@media (max-height: 520px)": "4px 12px",
      "@media (max-width: 640px)": {
        default: "5px 12px 8px",
        "@media (max-height: 520px)": "3px 12px",
      },
    },
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    minWidth: 0,
    height: 44,
    minHeight: 44,
    maxHeight: {
      default: 140,
      "@media (max-width: 640px)": "clamp(44px, 18dvh, 116px)",
    },
    "@media (max-height: 520px)": {
      // Room for a line of conversation or the upload row and its retry controls.
      ":is([data-chat-keyboard] *)": {
        maxHeight: "clamp(44px, calc(var(--chat-height) - 76px), 96px)",
      },
    },
    resize: "none",
    padding: { default: 5, "@media (max-width: 640px)": "10px 4px" },
    borderWidth: 0,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 5,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    lineHeight: 1.5,
    color: "var(--console-text)",
    "::placeholder": { color: "var(--console-text-muted)", opacity: 1 },
    outline: "none",
  },
  attachButton: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: {
      default: 40,
      "@media (max-width: 640px)": "var(--console-touch)",
      "@media (pointer: coarse)": 44,
    },
    "@media (pointer: coarse)": { minWidth: 44, justifyContent: "center" },
    padding: "8px 12px",
    "@media (max-width: 640px)": {
      padding: 0,
      width: 44,
      justifyContent: "center",
      borderWidth: 0,
      borderRadius: 10,
    },
    boxSizing: "border-box",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 5,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-text)",
    cursor: "pointer",
    ":focus-within": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  attachIcon: {
    padding: 0,
    width: 40,
    justifyContent: "center",
    borderWidth: 0,
  },
  uploadInput: {
    position: "absolute",
    width: 1,
    height: 1,
    clipPath: "inset(50%)",
    overflow: "hidden",
    whiteSpace: "nowrap",
  },
  uploadList: {
    display: "flex",
    flexWrap: "nowrap",
    flexShrink: 0,
    gap: 8,
    margin: 0,
    padding: 0,
    listStyleType: "none",
  },
  upload: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
    margin: 0,
    maxWidth: 280,
    ":is(.studio-chat-upload-strip *)": {
      "@media (max-width: 640px)": {
        borderRadius: 8,
        backgroundColor: "var(--console-card-soft)",
        maxWidth: "min(258px, 76vw)",
        paddingInlineStart: 8,
        scrollSnapAlign: "start",
        fontFamily: "var(--console-ui)",
      },
    },
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 400,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
});
