import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";

/**
 * What the open page puts in Studio's top bar on a phone: its name, the way
 * back to what it sits under, and its one primary action. The page's own head
 * drops those there, so a phone has one bar, as the mockups draw it.
 */
export interface PhoneBarContent {
  readonly title?: string | undefined;
  /** A line under the title. The two together open more about it, so such a
   * title is not edited here. */
  readonly note?: { readonly text: string; readonly onOpen: () => void };
  readonly back?: { readonly label: string; readonly onBack: () => void };
  readonly action?: ReactNode;
  /** Labelled actions leave Search in the account menu. A focused task
   * owns the whole trailing edge, including its own way to leave. */
  readonly mode?: "labelled" | "focused" | undefined;
  readonly editTitle?: (() => void) | undefined;
}

let current: { owner: symbol; content: PhoneBarContent } | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

/** The open page's bar content, or none when no page has claimed the bar. */
export function usePhoneBar(): PhoneBarContent | null {
  return useSyncExternalStore(
    subscribe,
    () => current?.content ?? null,
    () => null,
  );
}

/** Claims the top bar for the open page while it is mounted. */
export function usePublishPhoneBar(
  owner: symbol,
  content: PhoneBarContent | null,
): void {
  useLayoutEffect(() => {
    if (!content) return undefined;
    current = { owner, content };
    emit();
    return (): void => {
      if (current?.owner !== owner) return;
      current = null;
      emit();
    };
  });
}
