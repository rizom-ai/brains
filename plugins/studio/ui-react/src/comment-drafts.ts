import type { CommentPassage } from "@brains/contracts";
import { useSyncExternalStore } from "react";

interface Draft {
  text: string;
  busy: boolean;
  notice?: string | undefined;
}

/** Owned by the entry, not the dismissible comments panel. No browser storage. */
export class CommentDraft {
  private current: Draft = { text: "", busy: false };
  private readonly listeners = new Set<() => void>();
  private attempt: { text: string; id: string } | undefined;

  readonly subscribe = (notify: () => void): (() => void) => {
    this.listeners.add(notify);
    return () => this.listeners.delete(notify);
  };
  readonly read = (): Draft => this.current;
  private update(value: Draft): void {
    this.current = value;
    for (const notify of this.listeners) notify();
  }
  readonly write = (text: string): void =>
    this.update({ ...this.current, text });
  discard(): void {
    if (this.current.busy) return;
    this.attempt = undefined;
    this.update({ text: "", busy: false });
  }
  async submit(
    send: (text: string, submissionId: string) => Promise<string | null>,
  ): Promise<boolean> {
    const { text, busy } = this.current;
    const message = text.trim();
    if (!message || busy) return false;
    if (this.attempt?.text !== message)
      this.attempt = { text: message, id: crypto.randomUUID() };
    this.update({ text, busy: true });
    const failure = await send(message, this.attempt.id);
    if (failure !== null) {
      this.update({ text: this.current.text, busy: false, notice: failure });
      return false;
    }
    this.attempt = undefined;
    if (this.current.text !== text && this.current.text.trim()) {
      this.update({
        text: this.current.text,
        busy: false,
        notice:
          "Earlier version sent. Review your changes before sending again.",
      });
      return false;
    }
    this.update({ text: "", busy: false });
    return true;
  }
}

/** A new thread belongs to its passage; each existing thread owns its reply. */
export class CommentDrafts {
  private readonly drafts = new Map<string, CommentDraft>();
  for(target: CommentPassage | string): CommentDraft {
    const key =
      typeof target === "string" ? `thread:${target}` : JSON.stringify(target);
    const draft = this.drafts.get(key) ?? new CommentDraft();
    this.drafts.set(key, draft);
    return draft;
  }
}

export function useCommentDraft(draft: CommentDraft): Draft {
  return useSyncExternalStore(draft.subscribe, draft.read);
}
