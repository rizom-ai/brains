import type { ChatUploadResponse } from "@brains/contracts/chat";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";

export interface StudioChatDraft {
  readonly text: string;
  readonly uploads: ChatUploadResponse[];
}
export interface StudioChatNavigationState {
  readonly dirtyCanvas?: boolean;
  readonly hasDraft: boolean;
  readonly busy: boolean;
}
export function shouldBlockChatNavigation(
  state: StudioChatNavigationState,
  nextPath: string,
): boolean {
  return (
    state.busy ||
    Boolean(state.dirtyCanvas) ||
    (state.hasDraft && nextPath !== STUDIO_CHAT_ROUTE_PATH)
  );
}
const EMPTY: StudioChatDraft = { text: "", uploads: [] };

/** Private to one mounted Studio app. Never writes prompts or upload references to storage. */
export class StudioChatDraftStore {
  private readonly drafts = new Map<string, StudioChatDraft>();
  private readonly parked = new Map<string, StudioChatDraft[]>();
  private readonly listeners = new Set<() => void>();
  hasDrafts = (): boolean => this.drafts.size > 0 || this.parked.size > 0;
  hasOtherDrafts(key: string): boolean {
    return this.parked.has(key);
  }
  /** An Ask starts a separate draft. Never carry the old draft's files into it. */
  offerQuestion(key: string, question: string): void {
    const current = this.read(key);
    if (current.text === question && !current.uploads.length) return;
    const others = this.parked.get(key) ?? [];
    if (current !== EMPTY) others.unshift(current);
    if (others.length) this.parked.set(key, others);
    this.update(key, { text: question, uploads: [] });
  }
  switchDraft(key: string): void {
    const others = this.parked.get(key);
    const next = others?.shift();
    if (!others || !next) return;
    const current = this.read(key);
    if (current !== EMPTY) others.push(current);
    if (!others.length) this.parked.delete(key);
    this.update(key, next);
  }
  read(key: string): StudioChatDraft {
    return this.drafts.get(key) ?? EMPTY;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  update(key: string, patch: Partial<StudioChatDraft>): void {
    const next = { ...this.read(key), ...patch };
    if (next.text || next.uploads.length) this.drafts.set(key, next);
    else this.drafts.delete(key);
    this.notify();
  }
  adopt(from: string, to: string): void {
    if (from === to || this.drafts.has(to)) return;
    const draft = this.read(from);
    if (draft.text || draft.uploads.length) this.drafts.set(to, draft);
    this.drafts.delete(from);
    // The sent draft has its own conversation now. New resumes the previous one.
    if (this.parked.has(from)) this.switchDraft(from);
    else this.notify();
  }
  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
