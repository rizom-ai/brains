import { ItemView, type WorkspaceLeaf } from "obsidian";
import type {
  CommentAction,
  CommentPassage,
  CommentThread,
} from "@brains/vault-sync";
import {
  passageLine,
  placeComments,
  proposalSource,
  remarkTime,
  type NoteComments,
} from "./comments-model";

export const COMMENTS_VIEW = "rizom-brain-comments";

/** The open note as the panel needs it: its text, its selection, a place in it. */
export interface CommentedNote {
  /** The note's text as its editor holds it; none when no editor shows it. */
  text(): string | undefined;
  /** The words selected in it, as a passage; none when they cannot be one. */
  selected(): CommentPassage | undefined;
  /** Select a thread's passage in the editor and bring it into sight. */
  reveal(thread: CommentThread): void;
}

/** What is written about the words being commented on, among the replies. */
const DRAFT = "draft";

/**
 * A side panel: the threads of comments on the open note, one per passage,
 * in the order the passages come in the note. A thread whose passage is no
 * longer in the note stays, and can be attached to other words. Resolved
 * threads are kept out of the way. What the brain suggests as a thread comes
 * first, to be added to the comments or dismissed.
 */
export class CommentsView extends ItemView {
  private readonly comments: NoteComments;
  private readonly note: CommentedNote;
  /** What is being written and not yet sent, by thread. */
  private readonly writing = new Map<string, string>();
  /** Why the last try at a thread did not work, by thread. */
  private readonly failed = new Map<string, string>();
  /** The thread asked to be removed, until that is confirmed or not. */
  private removing: string | undefined;
  /** Whether the brain is being asked to do something right now. */
  private doing = false;
  private resolvedOpen = false;
  /** The thread last brought into sight. */
  private sighted: string | undefined;

  constructor(
    leaf: WorkspaceLeaf,
    comments: NoteComments,
    note: CommentedNote,
  ) {
    super(leaf);
    this.comments = comments;
    this.note = note;
  }

  override getViewType(): string {
    return COMMENTS_VIEW;
  }

  override getDisplayText(): string {
    return "Comments";
  }

  override getIcon(): string {
    return "message-square";
  }

  override async onOpen(): Promise<void> {
    this.render();
  }

  /** Put the cursor where the new comment is written. */
  write(): void {
    this.box(DRAFT)?.focus();
  }

  private box(of: string): HTMLTextAreaElement | null {
    return this.contentEl.querySelector<HTMLTextAreaElement>(
      `textarea[data-for="${CSS.escape(of)}"]`,
    );
  }

  private async run(key: string, action: CommentAction): Promise<void> {
    if (this.doing) return;
    this.doing = true;
    this.render();
    const failure = await this.comments.act(action);
    this.doing = false;
    this.removing = undefined;
    if (failure === undefined) {
      this.failed.delete(key);
      if (action.act === "open" || action.act === "answer") {
        this.writing.delete(key);
      }
    } else {
      this.failed.set(key, failure);
    }
    this.render();
  }

  /** Show the comments as they are now. */
  render(): void {
    const { contentEl } = this;
    const { path, says, waiting, threads, proposals, draft, active } =
      this.comments.shown;
    const typing =
      contentEl.querySelector<HTMLTextAreaElement>("textarea:focus")?.dataset[
        "for"
      ];
    contentEl.empty();
    contentEl.addClass("rizom-brain-comments");

    if (path !== undefined) {
      contentEl.createDiv({
        text: `Comments on ${path.replace(/^.*\//, "").replace(/\.md$/, "")}`,
        cls: "rizom-brain-related-title",
      });
    }
    if (says !== undefined) {
      contentEl.createDiv({ text: says, cls: "rizom-brain-reason" });
    }
    if (waiting) {
      contentEl.createDiv({
        text: "Asking your brain…",
        cls: "rizom-brain-reason",
      });
    }
    if (draft) this.composer(contentEl, draft);
    if (proposals.length > 0) {
      const suggested = contentEl.createDiv({
        cls: "rizom-brain-comments-suggested",
      });
      suggested.createDiv({
        text: "Suggested from conversations",
        cls: "rizom-brain-comments-suggested-title",
      });
      proposals.forEach((proposal) => this.proposal(suggested, proposal));
    }
    if (
      !draft &&
      !waiting &&
      says === undefined &&
      threads.length === 0 &&
      proposals.length === 0
    ) {
      contentEl.createDiv({
        text: "No comments yet. Select words in the note and choose Comment on selection to say something about them.",
        cls: "rizom-brain-reason",
      });
    }

    const text = this.note.text();
    const placed = placeComments(text ?? "", threads);
    for (const { thread, range } of placed.open) {
      // Without the note's text, nothing says a passage is gone.
      this.thread(contentEl, thread, text !== undefined && !range);
    }
    if (placed.resolved.length > 0) {
      const resolved = contentEl.createEl("details", {
        cls: "rizom-brain-comments-resolved",
      });
      resolved.open = this.resolvedOpen;
      resolved.addEventListener("toggle", () => {
        this.resolvedOpen = resolved.open;
      });
      resolved.createEl("summary", {
        text: `Resolved (${placed.resolved.length})`,
      });
      for (const thread of placed.resolved) {
        this.thread(resolved, thread, false);
      }
    }

    if (typing !== undefined) this.box(typing)?.focus();
    if (active !== this.sighted) {
      this.sighted = active;
      contentEl
        .querySelector(`[data-thread="${CSS.escape(active ?? "")}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }

  /** A box to write in, kept while the panel is drawn again; Enter sends. */
  private writes(
    container: HTMLElement,
    key: string,
    placeholder: string,
    send: (text: string) => void,
  ): HTMLTextAreaElement {
    const box = container.createEl("textarea", {
      cls: "rizom-brain-comment-box",
      attr: { rows: key === DRAFT ? "3" : "1", placeholder, "data-for": key },
    });
    box.value = this.writing.get(key) ?? "";
    box.addEventListener("input", () => {
      this.writing.set(key, box.value);
    });
    box.addEventListener("keydown", (event) => {
      // Enter sends; Shift+Enter is a new line.
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      if (box.value.trim() !== "") send(box.value.trim());
    });
    return box;
  }

  private button(
    container: HTMLElement,
    text: string,
    press: () => void,
    cls?: string,
  ): HTMLButtonElement {
    const button = container.createEl("button", {
      text,
      ...(cls !== undefined && { cls }),
    });
    button.disabled = this.doing;
    button.addEventListener("click", press);
    return button;
  }

  private failure(container: HTMLElement, key: string): void {
    const failure = this.failed.get(key);
    if (failure !== undefined) {
      container.createDiv({ text: failure, cls: "rizom-brain-ask-error" });
    }
  }

  /** The words being commented on, and a box for the first remark. */
  private composer(container: HTMLElement, passage: CommentPassage): void {
    const card = container.createDiv({
      cls: "rizom-brain-comment-thread rizom-brain-comment-thread-active",
    });
    card.createEl("blockquote", {
      text: passageLine(passage),
      cls: "rizom-brain-comment-quote",
    });
    const say = (text: string): void =>
      void this.run(DRAFT, { act: "open", passage, text });
    const box = this.writes(card, DRAFT, "Comment on these words…", say);
    this.failure(card, DRAFT);
    const buttons = card.createDiv({ cls: "rizom-brain-ask-buttons" });
    this.button(
      buttons,
      "Comment",
      () => {
        if (box.value.trim() !== "") say(box.value.trim());
      },
      "mod-cta",
    );
    this.button(buttons, "Cancel", () => {
      this.writing.delete(DRAFT);
      this.failed.delete(DRAFT);
      this.comments.cancel();
    });
  }

  private remarks(card: HTMLElement, thread: CommentThread): void {
    for (const remark of thread.remarks) {
      const said = card.createDiv({ cls: "rizom-brain-comment-remark" });
      const who = said.createDiv({ cls: "rizom-brain-comment-who" });
      who.createSpan({ text: remark.name });
      who.createSpan({
        text: remarkTime(remark.at),
        cls: "rizom-brain-related-type",
      });
      said.createDiv({ text: remark.text, cls: "rizom-brain-comment-said" });
    }
  }

  /**
   * What people said about a passage somewhere else, which the brain
   * suggests as a thread: only the people it was said among see it until
   * one of them adds it.
   */
  private proposal(container: HTMLElement, proposal: CommentThread): void {
    const threadId = proposal.id;
    const active = this.comments.shown.active === threadId;
    const card = container.createDiv({
      cls: `rizom-brain-comment-thread rizom-brain-comment-suggestion${active ? " rizom-brain-comment-thread-active" : ""}`,
      attr: { "data-thread": threadId },
    });
    card.createDiv({
      text: proposalSource(proposal),
      cls: "rizom-brain-comment-source",
    });
    const quote = card.createEl("button", {
      text: passageLine(proposal.passage),
      cls: "rizom-brain-comment-quote",
      attr: { "aria-label": "Show this passage in the note" },
    });
    quote.addEventListener("click", () => {
      this.comments.look(threadId);
      this.note.reveal(proposal);
    });
    this.remarks(card, proposal);
    const buttons = card.createDiv({ cls: "rizom-brain-ask-buttons" });
    this.button(
      buttons,
      "Add to comments",
      () => void this.run(threadId, { act: "accept", threadId }),
      "mod-cta",
    );
    this.button(buttons, "Dismiss", () => {
      void this.run(threadId, { act: "dismiss", threadId });
    });
    this.failure(card, threadId);
  }

  private thread(
    container: HTMLElement,
    thread: CommentThread,
    lost: boolean,
  ): void {
    const threadId = thread.id;
    const active = this.comments.shown.active === threadId;
    const card = container.createDiv({
      cls: `rizom-brain-comment-thread${active ? " rizom-brain-comment-thread-active" : ""}`,
      attr: { "data-thread": threadId },
    });
    const quote = card.createEl("button", {
      text: passageLine(thread.passage),
      cls: "rizom-brain-comment-quote",
      ...(!lost && { attr: { "aria-label": "Show this passage in the note" } }),
    });
    quote.addEventListener("click", () => {
      this.comments.look(threadId);
      if (!lost) this.note.reveal(thread);
    });

    if (lost) {
      card.createDiv({
        text: "These words are no longer in the note. Select the words this is about now, then attach it to them.",
        cls: "rizom-brain-reason",
      });
      const buttons = card.createDiv({ cls: "rizom-brain-ask-buttons" });
      this.button(buttons, "Attach to the selected words", () => {
        const passage = this.note.selected();
        if (passage) {
          void this.run(threadId, { act: "attach", threadId, passage });
          return;
        }
        this.failed.set(
          threadId,
          "Select the words in the note this is about first, 2,000 characters at most.",
        );
        this.render();
      });
    }

    this.remarks(card, thread);

    const answer = (text: string): void =>
      void this.run(threadId, { act: "answer", threadId, text });
    const box = thread.resolved
      ? undefined
      : this.writes(card, threadId, "Reply…", answer);
    if (thread.resolved) {
      card.createDiv({
        text: `Resolved by ${thread.resolved.name} · ${remarkTime(thread.resolved.at)}`,
        cls: "rizom-brain-reason",
      });
    }
    const buttons = card.createDiv({ cls: "rizom-brain-ask-buttons" });
    if (box) {
      box.addEventListener("focus", () => this.comments.look(threadId));
      this.button(buttons, "Reply", () => {
        if (box.value.trim() !== "") answer(box.value.trim());
      });
      this.button(buttons, "Resolve", () => {
        void this.run(threadId, { act: "resolve", threadId });
      });
    } else {
      this.button(buttons, "Reopen", () => {
        void this.run(threadId, { act: "reopen", threadId });
      });
    }
    // Offered on every thread: the brain says who may not remove one.
    if (this.removing === threadId) {
      this.button(
        buttons,
        "Remove for everyone",
        () => void this.run(threadId, { act: "remove", threadId }),
        "mod-warning",
      );
      this.button(buttons, "Keep", () => {
        this.removing = undefined;
        this.render();
      });
    } else {
      this.button(buttons, "Remove", () => {
        this.removing = threadId;
        this.render();
      });
    }
    this.failure(card, threadId);
  }
}
