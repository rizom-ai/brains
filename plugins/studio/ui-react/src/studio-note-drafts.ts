import { createContext, useContext, useState, type Context } from "react";

interface HomeDraft {
  readonly text: string;
  readonly visibility: string;
}

type HomeSave =
  | { kind: "saving" }
  | { kind: "saved"; title: string; entityId: string }
  | { kind: "error"; message: string; checkNotes: boolean };

interface NewCardDraft {
  readonly fields: Readonly<Record<string, string>>;
  readonly saving: boolean;
  readonly source?: {
    id: string;
    hash: string;
    title: string;
    visibility: "public" | "shared";
  };
}

const emptyCard: NewCardDraft = { fields: {}, saving: false };

/** Lives only as long as the signed-in Studio app, including while away in Chat. */
export class StudioNoteDrafts {
  private home: HomeDraft;
  private showCard = false;

  constructor(visibility: "public" | "shared" = "public") {
    this.home = { text: "", visibility };
  }
  private homeSave: HomeSave | null = null;
  private newCard = emptyCard;
  private cards = new Map<string, string>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private notify(): void {
    for (const listener of this.listeners) listener();
  }
  hasDrafts = (): boolean =>
    Boolean(this.home.text) ||
    this.homeSave?.kind === "saving" ||
    this.cards.size > 0 ||
    this.newCard !== emptyCard;

  readHome = (): HomeDraft => this.home;
  readHomeSave = (): HomeSave | null => this.homeSave;
  updateHome(patch: Partial<HomeDraft>): void {
    this.home = { ...this.home, ...patch };
    if (this.homeSave?.kind !== "saving") this.homeSave = null;
    this.notify();
  }
  beginHomeSave(): HomeDraft | undefined {
    if (this.homeSave?.kind === "saving") return undefined;
    this.homeSave = { kind: "saving" };
    this.notify();
    return this.home;
  }
  finishHomeSave(
    submitted: HomeDraft,
    result: Exclude<HomeSave, { kind: "saving" }>,
  ): void {
    // The author may have moved on, even to another note with the same text.
    if (result.kind === "saved" && this.home === submitted)
      this.home = { ...submitted, text: "" };
    this.homeSave = result;
    this.notify();
  }

  readNewCard = (): NewCardDraft => this.newCard;
  /** A one-use request to open the Board form. Never put note text in history. */
  openCard(source: NonNullable<NewCardDraft["source"]>, text: string): void {
    if (this.newCard === emptyCard) {
      this.newCard = {
        fields: { title: source.title.slice(0, 80), text: text.slice(0, 4000) },
        source,
        saving: false,
      };
    }
    this.showCard = true;
    this.notify();
  }
  cardRequested(): boolean {
    return this.showCard;
  }
  cardOpened(): void {
    this.showCard = false;
  }
  updateNewCard(field: string, value: string): void {
    const fields = { ...this.newCard.fields };
    if (value) fields[field] = value;
    else delete fields[field];
    this.newCard =
      !this.newCard.saving &&
      !this.newCard.source &&
      !Object.keys(fields).length
        ? emptyCard
        : { ...this.newCard, fields };
    this.notify();
  }
  discardNewCard(): void {
    if (this.newCard.saving) return;
    this.showCard = false;
    this.newCard = emptyCard;
    this.notify();
  }
  async submitNewCard(create: () => Promise<unknown>): Promise<unknown> {
    if (this.newCard.saving)
      throw new Error("This card is already being added.");
    const { fields } = this.newCard;
    this.newCard = { ...this.newCard, saving: true };
    this.notify();
    let saved = false;
    try {
      const result = await create();
      // The board returns {} on success and a status on refusal.
      saved =
        result !== null &&
        typeof result === "object" &&
        Object.keys(result).length === 0;
      return result;
    } finally {
      const current = this.newCard.fields;
      this.newCard =
        (saved && current === fields) ||
        (!this.newCard.source && !Object.keys(current).length)
          ? emptyCard
          : { ...this.newCard, saving: false };
      this.notify();
    }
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
