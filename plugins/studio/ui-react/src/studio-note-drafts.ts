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
  readonly uncertain?: boolean;
  readonly source?: {
    id: string;
    hash: string;
    title: string;
    visibility: "public" | "shared";
  };
}

interface CardNoteDraft {
  text: string;
  saving: boolean;
  /** A lost reply must not rebase the same append onto a newer set of notes. */
  retryRevision?: string;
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
  private readonly newCards = new Map<string, NewCardDraft>();
  private cards = new Map<string, CardNoteDraft>();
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
    this.newCards.size > 0;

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

  readNewCard = (scope = ""): NewCardDraft =>
    this.newCards.get(scope) ?? emptyCard;
  private setNewCard(scope: string, card: NewCardDraft): void {
    if (!card.saving && !card.source && !Object.keys(card.fields).length)
      this.newCards.delete(scope);
    else this.newCards.set(scope, card);
    this.notify();
  }
  /** A one-use request to open the Board form. Never put note text in history. */
  openCard(source: NonNullable<NewCardDraft["source"]>, text: string): void {
    if (this.readNewCard() === emptyCard) {
      this.newCards.set("", {
        fields: { title: source.title.slice(0, 80), text: text.slice(0, 4000) },
        source,
        saving: false,
      });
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
  updateNewCard(field: string, value: string, scope = ""): void {
    const draft = this.readNewCard(scope);
    const fields = { ...draft.fields };
    if (value) fields[field] = value;
    else delete fields[field];
    this.setNewCard(scope, { ...draft, fields });
  }
  discardNewCard(scope = ""): void {
    if (this.readNewCard(scope).saving) return;
    if (!scope) this.showCard = false;
    this.setNewCard(scope, emptyCard);
  }
  async submitNewCard(
    create: () => Promise<unknown>,
    scope = "",
  ): Promise<unknown> {
    const draft = this.readNewCard(scope);
    if (draft.saving) throw new Error("This task is already being added.");
    const { fields } = draft;
    this.setNewCard(scope, { ...draft, saving: true });
    let saved = false,
      uncertain = true;
    try {
      const result = await create();
      // The board returns {} on success and a status on refusal.
      saved =
        result !== null &&
        typeof result === "object" &&
        Object.keys(result).length === 0;
      uncertain =
        !saved && !(result && typeof result === "object" && "status" in result);
      return result;
    } finally {
      const current = this.readNewCard(scope);
      this.setNewCard(
        scope,
        saved && current.fields === fields
          ? emptyCard
          : {
              ...current,
              saving: false,
              ...(uncertain && { uncertain: true }),
            },
      );
    }
  }
  readCards = (): ReadonlyMap<string, CardNoteDraft> => this.cards;
  private setCard(id: string, draft: CardNoteDraft): void {
    this.cards = new Map(this.cards);
    if (draft.text || draft.saving) this.cards.set(id, draft);
    else this.cards.delete(id);
    this.notify();
  }
  updateCard(id: string, text: string): void {
    this.setCard(id, { text, saving: this.cards.get(id)?.saving ?? false });
  }
  async submitCardNote(
    id: string,
    notesRevision: string,
    append: (revision: string) => Promise<unknown>,
  ): Promise<unknown> {
    const draft = this.cards.get(id);
    if (!draft?.text.trim()) throw new Error("Enter a note first.");
    if (draft.saving) throw new Error("This note is already being added.");
    const pending = { text: draft.text, saving: true };
    const revision = draft.retryRevision ?? notesRevision;
    this.setCard(id, pending);
    let confirmed = false;
    let saved = false;
    try {
      const result = await append(revision);
      if (result && typeof result === "object") {
        saved = Object.keys(result).length === 0;
        confirmed = saved || "status" in result;
      }
      return result;
    } finally {
      const current = this.cards.get(id);
      const unchanged = current === pending;
      this.setCard(id, {
        text: saved && unchanged ? "" : (current?.text ?? ""),
        saving: false,
        ...(unchanged &&
          !saved &&
          (!confirmed || draft.retryRevision) && { retryRevision: revision }),
      });
    }
  }
}

export const NoteDraftContext: Context<StudioNoteDrafts | null> =
  createContext<StudioNoteDrafts | null>(null);

export function useNoteDrafts(): StudioNoteDrafts {
  const shared = useContext(NoteDraftContext);
  const [drafts] = useState(() => shared ?? new StudioNoteDrafts());
  return shared ?? drafts;
}
