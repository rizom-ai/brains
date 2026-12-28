import type { CommentPassage } from "@brains/contracts";
import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { StudioPathTarget } from "../../src/studio-paths";
import type { StudioApi } from "./api";
import type { OpenPage, OpenRecord } from "./app-view-props";
import type { AskSelection } from "./ask-panel-model";
import type { EditorWorkflowState } from "./editor-workflow";
import { OPEN_STUDIO_ASK_EVENT } from "./palette-events";
import { setStudioCanAsk } from "./studio-ask-availability";
import { studioChatRoomId } from "./studio-chat-routing";
import {
  useStudioComments,
  type StudioCommentsState,
} from "./use-entry-comments";

export interface AskBeside {
  askOpen: boolean;
  setAskOpen: Dispatch<SetStateAction<boolean>>;
  askSelection: AskSelection | null;
  setAskSelection: Dispatch<SetStateAction<AskSelection | null>>;
  beside: OpenRecord | OpenPage | null;
  setBeside: Dispatch<SetStateAction<OpenRecord | OpenPage | null>>;
  openEntryKey: string | null;
  /** The room about the open entry that a link led here from. */
  askRoomId: string | null;
  comments: StudioCommentsState | undefined;
}

/** What stands beside the open entry or page: Ask, or its comments. */
export function useAskBeside(input: {
  api: StudioApi;
  editor: EditorWorkflowState;
  routeTarget: StudioPathTarget;
  routeSearch: string;
}): AskBeside {
  const { api, editor, routeTarget, routeSearch } = input;
  // Ask beside the open entry: whether it is open, and the passage it is about.
  const [askOpen, setAskOpen] = useState(false);
  const [askSelection, setAskSelection] = useState<AskSelection | null>(null);
  const openEntryKey =
    editor.mode.kind === "edit"
      ? `${editor.mode.entity.entityType}:${editor.mode.entity.id}`
      : null;
  // What is open on any other page, such as a card on the Board.
  // With nothing open there, the page itself when the brain can read it.
  const [beside, setBeside] = useState<OpenRecord | OpenPage | null>(null);
  useEffect(() => {
    setAskSelection(null);
  }, [openEntryKey]);
  const askRoomId =
    routeTarget.kind === "entity" ? studioChatRoomId(routeSearch) : null;
  useEffect(() => {
    if (askRoomId) setAskOpen(true);
  }, [openEntryKey, askRoomId]);
  // Comments beside the open entry. One panel beside it at a time: opening
  // either puts the other away.
  const commentedType =
    editor.mode.kind === "edit" ? editor.mode.entity.entityType : null;
  const commentedId =
    editor.mode.kind === "edit" ? editor.mode.entity.id : null;
  const commentedEntry = useMemo(
    () =>
      commentedType !== null && commentedId !== null
        ? { entityType: commentedType, entityId: commentedId }
        : null,
    [commentedType, commentedId],
  );
  const entryComments = useStudioComments(api, commentedEntry);
  const closeComments = entryComments?.setOpen;
  useEffect(() => {
    if (askOpen) closeComments?.(false);
  }, [askOpen, closeComments]);
  const comments = useMemo(
    () =>
      entryComments && {
        ...entryComments,
        setOpen: (open: boolean): void => {
          if (open) setAskOpen(false);
          entryComments.setOpen(open);
        },
        begin: (passage: CommentPassage): void => {
          setAskOpen(false);
          entryComments.begin(passage);
        },
      },
    [entryComments],
  );
  return {
    askOpen,
    setAskOpen,
    askSelection,
    setAskSelection,
    beside,
    setBeside,
    openEntryKey,
    askRoomId,
    comments,
  };
}

/** What opens Ask: its shortcut, and the bar's button on every page. */
export function useAskTriggers(input: {
  /** Where the brain's Chat answers, when it has one. */
  askChatPath: string | undefined;
  somethingOpen: boolean;
  /** What is open can be asked about. */
  askableEntry: boolean;
  setAskOpen: Dispatch<SetStateAction<boolean>>;
  askInChat: (text: string) => void;
}): void {
  const { askChatPath, somethingOpen, askableEntry, setAskOpen, askInChat } =
    input;
  useEffect(() => {
    if (!askChatPath || !somethingOpen) return;
    const toggle = (event: KeyboardEvent): void => {
      if (
        event.key.toLowerCase() !== "j" ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      setAskOpen((open) => !open);
    };
    window.addEventListener("keydown", toggle);
    return (): void => window.removeEventListener("keydown", toggle);
  }, [askChatPath, somethingOpen]);
  useEffect(() => {
    setStudioCanAsk(askChatPath !== undefined);
  }, [askChatPath]);
  useEffect(() => {
    if (!askChatPath) return;
    const ask = (): void => {
      if (askableEntry) setAskOpen(true);
      // Unlike the Chat tab, Ask opens the composer, even without a prompt.
      else askInChat("");
    };
    window.addEventListener(OPEN_STUDIO_ASK_EVENT, ask);
    return (): void => window.removeEventListener(OPEN_STUDIO_ASK_EVENT, ask);
  }, [askChatPath, askableEntry, askInChat]);
}
