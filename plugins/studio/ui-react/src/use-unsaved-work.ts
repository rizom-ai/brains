import { useBlocker } from "@tanstack/react-router";
import {
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";
import {
  shouldBlockChatNavigation,
  StudioChatDraftStore,
  type StudioChatNavigationState,
} from "./studio-chat-drafts";
import { StudioNoteDrafts } from "./studio-note-drafts";
import { dismissStudioPicker } from "./studio-picker-back";

/** A navigation held back until the person says to stay or leave. */
type NavigationBlocker =
  | { status: "blocked"; proceed: () => void; reset: () => void }
  | { status: "idle"; proceed: undefined; reset: undefined };

export interface UnsavedWork {
  notes: StudioNoteDrafts;
  chatDraftStore: StudioChatDraftStore;
  /** What the open Chat would lose, as it reports it. */
  chatNavigation: StudioChatNavigationState;
  setChatNavigation: Dispatch<SetStateAction<StudioChatNavigationState>>;
  navigationBlocker: NavigationBlocker;
}

// Read at navigation time: in-place forms own their values, not the router.
export const unsavedForm = (): HTMLFormElement | null =>
  document.querySelector(
    "[data-studio-shell] form[data-action-form][data-unsaved]",
  );

/**
 * The work that is not saved yet, anywhere in Studio, and the questions
 * before navigation loses it. The drafts live as long as the mounted app.
 */
export function useUnsavedWork(input: {
  hasUnsavedChanges: boolean;
  routePathname: string;
}): UnsavedWork {
  const { hasUnsavedChanges, routePathname } = input;
  const [notes] = useState(
    () =>
      new StudioNoteDrafts(
        typeof document !== "undefined" &&
          document.querySelector(
            '[data-studio-root][data-studio-note-visibility="shared"]',
          )
          ? "shared"
          : "public",
      ),
  );
  const hasNotes = useSyncExternalStore(
    notes.subscribe,
    notes.hasDrafts,
    notes.hasDrafts,
  );
  const [chatDraftStore] = useState(() => new StudioChatDraftStore());
  const hasChatDrafts = useSyncExternalStore(
    chatDraftStore.subscribe,
    chatDraftStore.hasDrafts,
    chatDraftStore.hasDrafts,
  );
  const [chatNavigation, setChatNavigation] =
    useState<StudioChatNavigationState>({ hasDraft: false, busy: false });
  // The store also covers parked drafts. The workspace additionally reports
  // unsaved canvas edits and failed uploads that aren't in the store.
  const chatWork = {
    ...chatNavigation,
    hasDraft: hasChatDrafts || chatNavigation.hasDraft,
  };
  // Closing a picker isn't leaving. A submitted edit isn't discardable:
  // stay on the card for its receipt, including a refusal or a lost reply.
  useBlocker({
    shouldBlockFn: ({ action }) =>
      (action === "BACK" && dismissStudioPicker()) ||
      unsavedForm()?.inert === true,
    enableBeforeUnload: false,
  });
  const navigationBlocker = useBlocker({
    shouldBlockFn: ({ next }) =>
      hasUnsavedChanges ||
      !!unsavedForm() ||
      (routePathname === STUDIO_CHAT_ROUTE_PATH &&
        shouldBlockChatNavigation(chatWork, next.pathname)),
    enableBeforeUnload: () =>
      hasUnsavedChanges ||
      chatWork.hasDraft ||
      hasNotes ||
      chatWork.busy ||
      !!unsavedForm(),
    withResolver: true,
  });
  return {
    notes,
    chatDraftStore,
    chatNavigation,
    setChatNavigation,
    navigationBlocker,
  };
}
