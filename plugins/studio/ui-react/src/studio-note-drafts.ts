import { createContext, useContext, useState, type Context } from "react";

interface HomeDraft {
  readonly text: string;
  readonly visibility: string;
}

const empty: HomeDraft = { text: "", visibility: "public" };

/** Lives only as long as the signed-in Studio app, including while away in Chat. */
export class StudioNoteDrafts {
  private home: HomeDraft = empty;
  private cards = new Map<string, string>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private notify(): void {
    for (const listener of this.listeners) listener();
  }
  hasDrafts = (): boolean => Boolean(this.home.text) || this.cards.size > 0;
  readHome = (): HomeDraft => this.home;
  updateHome(patch: Partial<HomeDraft>): void {
    this.home = { ...this.home, ...patch };
    this.notify();
  }
  savedHome(submitted: HomeDraft): void {
    // The author may have moved on, even to another note with the same text.
    if (this.home === submitted) this.updateHome({ text: "" });
  }
  readCards = (): ReadonlyMap<string, string> => this.cards;
  updateCard(id: string, text: string): void {
    this.cards = new Map(this.cards);
    if (text) this.cards.set(id, text);
    else this.cards.delete(id);
    this.notify();
  }
  savedCard(id: string, submitted: string): void {
    if (this.cards.get(id) === submitted) this.updateCard(id, "");
  }
}

export const NoteDraftContext: Context<StudioNoteDrafts | null> =
  createContext<StudioNoteDrafts | null>(null);

export function useNoteDrafts(): StudioNoteDrafts {
  const shared = useContext(NoteDraftContext);
  const [drafts] = useState(() => shared ?? new StudioNoteDrafts());
  return shared ?? drafts;
}
