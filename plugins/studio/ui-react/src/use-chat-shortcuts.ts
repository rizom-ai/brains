import { useEffect, type RefObject } from "react";

export interface ChatShortcutsInput {
  shell: RefObject<HTMLDivElement | null>;
  sending: boolean;
  uploading: boolean;
  needsApproval: boolean;
  navigateToSession: (conversationId?: string) => void;
  setConversationsOpen: (open: boolean) => void;
  jumpToApproval: () => void;
}

/**
 * The chat's keyboard shortcuts: Alt+N starts a conversation, Alt+A moves to
 * the next pending approval, and `/` searches the conversations. None fires
 * while a dialog is open or with Ctrl, Meta or Shift held.
 */
export function useChatShortcuts(input: ChatShortcutsInput): void {
  const {
    shell,
    sending,
    uploading,
    needsApproval,
    navigateToSession,
    setConversationsOpen,
    jumpToApproval,
  } = input;
  useEffect(() => {
    const shortcut = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (event.altKey && event.code === "KeyN" && !sending && !uploading) {
        event.preventDefault();
        navigateToSession();
        return;
      }
      if (event.altKey && event.code === "KeyA" && needsApproval) {
        event.preventDefault();
        setConversationsOpen(false);
        requestAnimationFrame(jumpToApproval);
        return;
      }
      if (
        event.key !== "/" ||
        event.altKey ||
        (event.target instanceof Element &&
          event.target.closest("input, textarea, select, [contenteditable]"))
      )
        return;
      const search = shell.current?.querySelector<HTMLInputElement>(
        ".studio-chat-session-controls input",
      );
      if (!search) return;
      event.preventDefault();
      if (!search.offsetWidth) setConversationsOpen(true);
      requestAnimationFrame(() => {
        search.focus();
        search.select();
      });
    };
    window.addEventListener("keydown", shortcut);
    return (): void => window.removeEventListener("keydown", shortcut);
  });
}
