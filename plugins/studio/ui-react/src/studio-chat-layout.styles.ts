import * as stylex from "@stylexjs/stylex";
import { chatFrameStyles } from "./studio-chat-frame.styles";
import { chatRailStyles } from "./studio-chat-rail.styles";
import { chatThreadHeadStyles } from "./studio-chat-thread-head.styles";
import { chatThreadStyles } from "./studio-chat-thread.styles";
import { chatComposerStyles } from "./studio-chat-composer.styles";

/** The buttons and headings the Chat page's regions share. */
const chatControls: Record<
  "button" | "primaryButton" | "subheading",
  stylex.StyleXStyles
> = stylex.create({
  // A link drawn as a button (Open, Download) reads as one: no underline.
  button: {
    ":is(.studio-chat-approval-actions *)": {
      "@media (max-width: 380px)": { paddingInline: 5, fontSize: 13 },
    },
    display: "inline-flex",
    alignItems: "center",
    textDecoration: "none",
    minHeight: 44,
    padding: "8px 12px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 9,
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    cursor: "pointer",
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
    ":disabled": { opacity: 0.5, cursor: "default" },
  },
  primaryButton: {
    backgroundColor: "var(--console-accent)",
    borderColor: "var(--console-accent)",
    color: "var(--console-frame)",
  },
  subheading: {
    margin: 0,
    lineHeight: 1.5,
  },
});

export const chatLayout: Record<
  | "canvas"
  | "nextSteps"
  | "followLine"
  | "canvasBody"
  | "newChat"
  | "avatar"
  | "sessionRow"
  | "pin"
  | "turnMenu"
  | "impact"
  | "contextNote"
  | "findField"
  | "editRoom"
  | "split"
  | "readPane"
  | "editBody"
  | "batchList"
  | "pick"
  | "documentFrame"
  | "runBar"
  | "runStatus"
  | "activity"
  | "disclosure"
  | "timeline"
  | "reference"
  | "review"
  | "reviewFlag"
  | "reviewTitle"
  | "previewHead"
  | "expandPreview"
  | "reader"
  | "readerHead"
  | "readerText"
  | "rewriteRow"
  | "added"
  | "removed"
  | "reviewJump"
  | "preview"
  | "reviewActions"
  | "saveChoices"
  | "saveForGuide"
  | "confirmButton"
  | "deleteButton"
  | "success"
  | "composerSpace"
  | "imageTrigger"
  | "fullImage"
  | "toolbar"
  | "toolbarButton"
  | "details"
  | "composerBar"
  | "compactBack"
  | "jumpLabel"
  | "userTurn"
  | "source"
  | "outgoing"
  | "footnotes"
  | "sourceNumber"
  | "sourceBody"
  | "excerpt"
  | "excerptToggle"
  | "sourceList"
  | "sourceRow"
  | "sourceType"
  | "sourceAddress"
  | "uploadStrip"
  | "uploadPreview"
  | "uploadName"
  | "root"
  | "shell"
  | "frame"
  | "room"
  | "withPage"
  | "pageHidden"
  | "emptyConversation"
  | "picker"
  | "conversations"
  | "conversationsHidden"
  | "threadHidden"
  | "railEmpty"
  | "railHead"
  | "phoneGoneFlex"
  | "railTitle"
  | "dayLabel"
  | "sessionNote"
  | "brainMark"
  | "about"
  | "openEntry"
  | "phoneCommands"
  | "starters"
  | "starter"
  | "answer"
  | "thread"
  | "keyboardTitle"
  | "threadHead"
  | "sessionList"
  | "session"
  | "activeSession"
  | "sessionTitle"
  | "sessionControls"
  | "sessionFilterSelect"
  | "sessionShortcuts"
  | "timestamp"
  | "actions"
  | "title"
  | "context"
  | "contextBody"
  | "contextItem"
  | "threadScroll"
  | "manuscript"
  | "turn"
  | "speaker"
  | "turnBody"
  | "userBody"
  | "paragraph"
  | "cards"
  | "card"
  | "attachmentPreview"
  | "kicker"
  | "empty"
  | "error"
  | "form"
  | "phoneForm"
  | "noFiles"
  | "phoneSend"
  | "sendSurface"
  | "filename"
  | "uploadHint"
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
  | "composerHint"
  | "input"
  | "uploadInput"
  | "attachButton"
  | "attachIcon"
  | "uploadList"
  | "upload"
  | "subject"
  | "headCopy"
  | "subheading"
  | "button"
  | "primaryButton"
  | "cardHeading"
  | "cardText",
  stylex.StyleXStyles
> = {
  ...chatFrameStyles,
  ...chatRailStyles,
  ...chatThreadHeadStyles,
  ...chatThreadStyles,
  ...chatComposerStyles,
  ...chatControls,
};
export function chatClass(
  name: string,
  ...styles: stylex.StyleXStyles[]
): string {
  return `${name} ${stylex.props(...styles).className ?? ""}`;
}
