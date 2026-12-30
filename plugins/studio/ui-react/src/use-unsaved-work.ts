import { useBlocker } from "@tanstack/react-router";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type FocusEvent,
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
  /** Answers the question with staying, back in the field last written in. */
  keepEditing: () => void;
}

// Read at navigation time: in-place forms and the details of an image or
// document own their values, not the router.
export const unsavedForm = (): HTMLElement | null =>
  document.querySelector("[data-studio-shell] [data-unsaved]");

/** Marks the field last written in, where "Keep editing" returns to. */
export function rememberField(event: FocusEvent<HTMLElement>): void {
  const field = event.target;
  if (!field.matches('input, textarea, select, [contenteditable="true"]'))
    return;
  event.currentTarget
    .querySelector("[data-last-field]")
    ?.removeAttribute("data-last-field");
  field.setAttribute("data-last-field", "");
}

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
  // The question leaves the page some time after its answer; until then it
  // holds the focus.
  const returnTo = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (navigationBlocker.status === "blocked") return;
    const field = returnTo.current;
    returnTo.current = null;
    if (field?.isConnected && document.activeElement === document.body)
      field.focus();
  }, [navigationBlocker.status]);
  const keepEditing = (): void => {
    returnTo.current =
      unsavedForm()?.querySelector<HTMLElement>("[data-last-field]") ??
      (hasUnsavedChanges
        ? document.querySelector<HTMLElement>(
            "[data-studio-editor] [data-last-field]",
          )
        : null);
    navigationBlocker.reset?.();
  };
  return {
    notes,
    chatDraftStore,
    chatNavigation,
    setChatNavigation,
    navigationBlocker,
    keepEditing,
  };
}
