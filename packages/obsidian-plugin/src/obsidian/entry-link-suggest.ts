import {
  EditorSuggest,
  type App,
  type Editor,
  type EditorPosition,
  type EditorSuggestContext,
  type EditorSuggestTriggerInfo,
} from "obsidian";
import type { BrainsAnswer, SearchAnswer } from "@brains/vault-sync";
import { isRecord } from "@brains/utils/is-record";
import {
  brainSuggestions,
  entrySuggestions,
  otherBrainTyping,
  type EntryLinkSuggestion,
} from "./entry-link-model";

/** How many characters follow the brain before its entries are searched. */
const MIN_QUERY = 2;
/** How long typing pauses before another brain is searched. */
const PAUSE_MS = 300;
/** How long the brains a note may link to are taken as read. */
const BRAINS_FRESH_MS = 60_000;

/** What the suggestions ask the brain, through the sync engine. */
export interface EntryLinkSource {
  brains(): Promise<BrainsAnswer | undefined>;
  /** A search of the one brain named, by its domain. */
  search(query: string, brain: string): Promise<SearchAnswer | undefined>;
}

/**
 * After `[[@` in a note: the brains this brain is connected with, and once
 * one is picked, that brain's entries for the words typed after its slash.
 * Picking an entry writes `[[@yeehaa.io/post/x|Its title]]`.
 */
export class EntryLinkSuggest extends EditorSuggest<EntryLinkSuggestion> {
  private readonly source: EntryLinkSource;
  private brainsRead: { at: number; brains: BrainsAnswer } | undefined;
  /** The latest search asked for; an earlier one's answer is dropped. */
  private asking = 0;

  constructor(app: App, source: EntryLinkSource) {
    super(app);
    this.source = source;
  }

  override onTrigger(
    cursor: EditorPosition,
    editor: Editor,
  ): EditorSuggestTriggerInfo | null {
    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    const typing = otherBrainTyping(before);
    if (!typing) return null;
    return {
      start: { line: cursor.line, ch: typing.from + 2 },
      end: cursor,
      query: typing.typed,
    };
  }

  override async getSuggestions(
    context: EditorSuggestContext,
  ): Promise<EntryLinkSuggestion[]> {
    const typing = otherBrainTyping(`[[${context.query}`);
    if (!typing) return [];
    if (typing.query === undefined) {
      const answer = await this.brains();
      return answer?.status === "ok"
        ? brainSuggestions(answer.brains, typing.brain)
        : [];
    }
    if (typing.query.length < MIN_QUERY) return [];
    this.asking += 1;
    const mine = this.asking;
    await new Promise((resolve) => window.setTimeout(resolve, PAUSE_MS));
    if (mine !== this.asking) return [];
    const found = await this.source.search(typing.query, typing.brain);
    if (mine !== this.asking || found?.status !== "ok") return [];
    return entrySuggestions(found.others ?? [], typing.brain);
  }

  override renderSuggestion(
    suggestion: EntryLinkSuggestion,
    el: HTMLElement,
  ): void {
    if (suggestion.kind === "brain") {
      el.createDiv({ text: suggestion.name });
      el.createDiv({
        text: `@${suggestion.domain}`,
        cls: "rizom-brain-suggestion-note",
      });
      return;
    }
    el.createDiv({ text: suggestion.title });
    el.createDiv({
      text: suggestion.address,
      cls: "rizom-brain-suggestion-note",
    });
  }

  override selectSuggestion(suggestion: EntryLinkSuggestion): void {
    const context = this.context;
    if (!context) return;
    const { editor, start, end } = context;
    if (suggestion.kind === "brain") {
      // The brain picked: its entries are typed for next.
      const text = `@${suggestion.domain}/`;
      editor.replaceRange(text, start, end);
      editor.setCursor({ line: start.line, ch: start.ch + text.length });
      return;
    }
    // A ]] already after the cursor, as Obsidian pairs [[, is not doubled.
    const after = editor.getLine(end.line).slice(end.ch, end.ch + 2);
    const text = after === "]]" ? suggestion.link : `${suggestion.link}]]`;
    editor.replaceRange(text, start, end);
    editor.setCursor({
      line: start.line,
      ch: start.ch + suggestion.link.length + 2,
    });
  }

  private async brains(): Promise<BrainsAnswer | undefined> {
    const kept = this.brainsRead;
    if (kept && Date.now() - kept.at < BRAINS_FRESH_MS) return kept.brains;
    const brains = await this.source.brains();
    if (brains?.status === "ok") this.brainsRead = { at: Date.now(), brains };
    return brains;
  }
}

/**
 * Put a suggest before Obsidian's own. Obsidian offers its files after any
 * `[[`, and the first suggest that takes the text shows; without this, its
 * list hides this one after `[[@`. The list is Obsidian's own, not part of
 * its API: when it is not there, the suggest stays where Obsidian put it.
 */
export function suggestFirst(app: App, suggest: EntryLinkSuggest): void {
  const holder: unknown = Reflect.get(app.workspace, "editorSuggest");
  if (!isRecord(holder)) return;
  const suggests = holder["suggests"];
  if (!Array.isArray(suggests)) return;
  const at = suggests.indexOf(suggest);
  if (at <= 0) return;
  suggests.splice(at, 1);
  suggests.unshift(suggest);
}
