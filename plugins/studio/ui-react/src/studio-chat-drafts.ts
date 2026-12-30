import type { ChatUploadResponse } from "@brains/contracts/chat";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";
import type { AskedAbout } from "./ask-panel-model";

export interface StudioChatDraft {
  readonly text: string;
  readonly uploads: ChatUploadResponse[];
  /** What the question is about, until that has its conversation. */
  readonly handoff?: StudioChatHandoff | undefined;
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
  private readonly retries = new Map<string, StudioChatDraft[]>();
  private readonly asked = new Map<string, AskedAbout>();
  /** The visits to Chat whose item was put in the composer. */
  private readonly brought = new Set<string>();
  private readonly listeners = new Set<() => void>();
  hasDrafts = (): boolean =>
    this.drafts.size > 0 || this.parked.size > 0 || this.retries.size > 0;
  /** What an answer beside an entry was asked about, also once Ask is closed. */
  keepAsked(answerId: string, about: AskedAbout): void {
    this.asked.set(answerId, about);
  }
  askedAbout(answerId: string): AskedAbout | undefined {
    return this.asked.get(answerId);
  }
  /** Keep the whole submission together. Never attach its files to later typing. */
  keepRetry(key: string, draft: StudioChatDraft): void {
    this.retries.set(key, [draft, ...(this.retries.get(key) ?? [])]);
    this.notify();
  }
  retry(key: string): StudioChatDraft | undefined {
    return this.retries.get(key)?.[0];
  }
  reviewRetry(key: string, draft: StudioChatDraft): void {
    const queue = this.retries.get(key);
    if (queue?.[0] !== draft || this.read(key) !== EMPTY) return;
    queue.shift();
    if (!queue.length) this.retries.delete(key);
    this.update(key, draft);
  }
  hasOtherDrafts(key: string): boolean {
    return this.parked.has(key);
  }
  /** An Ask starts a separate draft. Never carry the old draft's files into it. */
  offerQuestion(
    key: string,
    question: string,
    handoff?: StudioChatHandoff,
  ): void {
    const current = this.read(key);
    if (
      current.text === question &&
      !current.uploads.length &&
      (!current.handoff || current.handoff === handoff)
    ) {
      if (handoff) this.update(key, { handoff });
      return;
    }
    const others = this.parked.get(key) ?? [];
    if (current !== EMPTY) others.unshift(current);
    if (others.length) this.parked.set(key, others);
    this.update(key, { text: question, uploads: [], handoff });
  }
  /**
   * Puts a question about an item in the composer, once for each visit that
   * brought one: going back to that visit does not ask again.
   */
  bringItem(key: string, item: StudioChatHandoff, visit: string): void {
    if (this.brought.has(visit)) return;
    this.brought.add(visit);
    const { handoff: waiting } = this.read(key);
    if (waiting?.sourceId === item.sourceId && waiting.itemId === item.itemId)
      // Asked for anew, so it is attached anew.
      this.update(key, { handoff: { ...item } });
    else this.offerQuestion(key, item.prompt, item);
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
    if (next.text || next.uploads.length || next.handoff)
      this.drafts.set(key, next);
    else this.drafts.delete(key);
    this.notify();
  }
  /**
   * What a question is about has its conversation, so the question goes there.
   * A draft that is there already stays in front only when nothing was added
   * to the question that was offered.
   */
  attached(from: string, to: string): void {
    const { text, uploads, handoff } = this.read(from);
    this.update(from, { text: "", uploads: [], handoff: undefined });
    const isOnlyOffered = text === handoff?.prompt && !uploads.length;
    if (!isOnlyOffered || !this.drafts.has(to)) {
      if (text || uploads.length) this.offerQuestion(to, text);
      if (uploads.length) this.update(to, { uploads });
    }
    this.switchDraft(from);
  }
  adopt(from: string, to: string): void {
    if (from === to || this.drafts.has(to)) return;
    const draft = this.read(from);
    if (draft.text || draft.uploads.length) this.drafts.set(to, draft);
    this.drafts.delete(from);
    const retries = this.retries.get(from);
    if (retries) {
      this.retries.set(to, [...retries, ...(this.retries.get(to) ?? [])]);
      this.retries.delete(from);
    }
    // The sent draft has its own conversation now. New resumes the previous one.
    if (this.parked.has(from)) this.switchDraft(from);
    else this.notify();
  }
  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
