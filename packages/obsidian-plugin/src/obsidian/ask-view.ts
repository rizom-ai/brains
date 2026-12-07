import {
  ItemView,
  MarkdownRenderer,
  MarkdownView,
  Notice,
  type TFile,
  type WorkspaceLeaf,
} from "obsidian";
import type { AskAnswer } from "@brains/vault-sync";
import { getErrorMessage } from "@brains/utils/error";
import { safeMarkdown } from "./safe-markdown";
import { linkTo } from "./entry-link-model";
import {
  answered,
  asked,
  decided,
  failed,
  newConversation,
  sourceOpening,
  undecided,
  type AskEntry,
  type AskModel,
  type AskSource,
  type ShownConfirmation,
} from "./ask-model";

export const ASK_VIEW = "rizom-brain-ask";

/** How the panel reaches the brain; nothing when the vault is not connected. */
export interface AskBrain {
  ask(input: {
    question: string;
    conversation?: string;
    path?: string;
  }): Promise<AskAnswer | undefined>;
  answer(input: {
    conversation: string;
    approval: string;
    confirmed: boolean;
  }): Promise<AskAnswer | undefined>;
}

/** What the panel says when the brain gave no turn. */
const SAYS: Record<Exclude<AskAnswer["status"], "ok" | "refused">, string> = {
  "old-brain":
    "Your brain is from before it could be asked from here. Update it to use this.",
  offline: "Your brain cannot be reached.",
  unavailable: "Your brain cannot answer right now.",
  "signed-out":
    "Your brain did not accept the app password. Connect again in the Rizom Brain settings.",
};

/**
 * A side panel to ask the brain: the conversation, a box for the next
 * question, and whether it is about the open note. A change the brain
 * wants to make waits there for a yes or a no.
 */
export class AskView extends ItemView {
  private readonly brain: AskBrain;
  private model: AskModel = newConversation();
  /** Whether the next question is about the note that is open. */
  private aboutNote = true;
  private draft = "";

  constructor(leaf: WorkspaceLeaf, brain: AskBrain) {
    super(leaf);
    this.brain = brain;
  }

  override getViewType(): string {
    return ASK_VIEW;
  }

  override getDisplayText(): string {
    return "Ask your brain";
  }

  override getIcon(): string {
    return "message-circle-question";
  }

  override async onOpen(): Promise<void> {
    this.render();
  }

  /**
   * Ask a question as if it were typed here, from a command. False when
   * the brain is still answering the one before: nothing was asked.
   */
  async put(question: string): Promise<boolean> {
    if (this.model.waiting) return false;
    await this.send(question, undefined);
    return true;
  }

  /** The note the next question would be about, when one is open. */
  private openNote(): TFile | null {
    const file = this.app.workspace.getActiveFile();
    return file?.extension === "md" ? file : null;
  }

  /** Reach the brain; a failure on the way is an answer the panel can show. */
  private async reach(
    call: () => Promise<AskAnswer | undefined>,
  ): Promise<AskAnswer | string | undefined> {
    try {
      return await call();
    } catch (error) {
      return `Something went wrong: ${getErrorMessage(error)}`;
    }
  }

  private async send(
    question: string,
    about: TFile | null | undefined,
  ): Promise<void> {
    const text = question.trim();
    if (text === "" || this.model.waiting) return;
    this.draft = "";
    const { conversation } = this.model;
    this.model = asked(this.model, text);
    this.render();
    this.took(
      await this.reach(() =>
        this.brain.ask({
          question: text,
          ...(conversation !== undefined && { conversation }),
          ...(about && { path: about.path }),
        }),
      ),
    );
  }

  private async decide(
    confirmation: ShownConfirmation,
    confirmed: boolean,
  ): Promise<void> {
    const { conversation } = this.model;
    if (conversation === undefined || this.model.waiting) return;
    this.model = decided(this.model, confirmation.id, confirmed);
    this.render();
    const answer = await this.reach(() =>
      this.brain.answer({
        conversation,
        approval: confirmation.id,
        confirmed,
      }),
    );
    // Not heard: the change still waits in the brain, so it can be
    // answered again here.
    if (typeof answer !== "object" || answer.status !== "ok") {
      this.model = undecided(this.model, confirmation.id);
    }
    this.took(answer);
  }

  /** Show what came back from the brain, whichever way it went. */
  private took(answer: AskAnswer | string | undefined): void {
    if (answer === undefined) {
      this.model = failed(
        this.model,
        "Connect to your brain in the Rizom Brain settings first.",
      );
    } else if (typeof answer === "string") {
      this.model = failed(this.model, answer);
    } else if (answer.status === "ok") {
      this.model = answered(this.model, answer.turn);
    } else if (answer.status === "refused") {
      this.model = failed(this.model, answer.reason);
    } else {
      this.model = failed(this.model, SAYS[answer.status]);
    }
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("rizom-brain-ask");

    const log = contentEl.createDiv({ cls: "rizom-brain-ask-log" });
    if (this.model.entries.length === 0) {
      log.createDiv({
        text: "Ask your brain anything it holds. It can also save a link or make an entry for you; it asks before it changes anything.",
        cls: "rizom-brain-reason",
      });
    }
    for (const entry of this.model.entries) this.entry(log, entry);
    if (this.model.waiting) {
      log.createDiv({
        text: "Your brain is thinking…",
        cls: "rizom-brain-reason",
      });
    }

    const form = contentEl.createDiv({ cls: "rizom-brain-ask-form" });
    const box = form.createEl("textarea", {
      cls: "rizom-brain-ask-box",
      attr: { rows: "3", placeholder: "Ask your brain…" },
    });
    box.value = this.draft;
    box.disabled = this.model.waiting;
    box.addEventListener("input", () => {
      this.draft = box.value;
    });
    box.addEventListener("keydown", (event) => {
      // Enter sends; Shift+Enter is a new line.
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      void this.send(box.value, this.aboutNote ? this.openNote() : null);
    });

    const row = form.createDiv({ cls: "rizom-brain-ask-row" });
    const note = this.openNote();
    if (note) {
      const label = row.createEl("label", { cls: "rizom-brain-ask-about" });
      const check = label.createEl("input", { attr: { type: "checkbox" } });
      check.checked = this.aboutNote;
      check.addEventListener("change", () => {
        this.aboutNote = check.checked;
      });
      label.createSpan({ text: ` About ${note.basename}` });
    }
    const buttons = row.createDiv({ cls: "rizom-brain-ask-buttons" });
    const again = buttons.createEl("button", { text: "New conversation" });
    again.disabled = this.model.waiting || this.model.entries.length === 0;
    again.addEventListener("click", () => {
      this.model = newConversation();
      this.render();
    });
    const send = buttons.createEl("button", { text: "Ask", cls: "mod-cta" });
    send.disabled = this.model.waiting;
    send.addEventListener("click", () => {
      void this.send(box.value, this.aboutNote ? this.openNote() : null);
    });

    log.scrollTop = log.scrollHeight;
  }

  private entry(log: HTMLElement, entry: AskEntry): void {
    const block = log.createDiv({
      cls: `rizom-brain-ask-entry rizom-brain-ask-${entry.by}`,
    });
    if (entry.by !== "brain") {
      block.setText(entry.text);
      return;
    }
    if (entry.text !== "") {
      // Made safe first: the answer may quote an entry someone else wrote.
      void MarkdownRenderer.render(
        this.app,
        safeMarkdown(entry.text),
        block,
        "",
        this,
      );
    }
    if (entry.error !== undefined) {
      block.createDiv({ text: entry.error, cls: "rizom-brain-ask-error" });
    }
    if (entry.sources.length > 0) {
      const sources = block.createDiv({ cls: "rizom-brain-ask-sources" });
      sources.createDiv({ text: "Sources", cls: "rizom-brain-reason" });
      for (const source of entry.sources) this.source(sources, source);
    }
    for (const confirmation of entry.confirmations) {
      this.confirmation(block, confirmation);
    }
  }

  private source(container: HTMLElement, source: AskSource): void {
    const row = container.createDiv({ cls: "rizom-brain-ask-source" });
    const opening = sourceOpening(
      source,
      (path) => this.app.vault.getAbstractFileByPath(path) !== null,
    );
    switch (opening.kind) {
      case "file":
        this.opens(row, source.title, opening.path);
        return;
      case "other-brain":
        // Opened as a link to it opens: its page, or why there is none.
        this.opens(row, source.title, opening.address);
        this.insertsLink(row, opening.address, source.title);
        return;
      case "page":
        row.createEl("a", { text: source.title, href: opening.url });
        return;
      case "named":
        // In the brain, but not a file this vault holds.
        row.createSpan({ text: source.title });
    }
  }

  /** A source that opens as a link to `linktext` opens. */
  private opens(row: HTMLElement, title: string, linktext: string): void {
    const link = row.createEl("a", { text: title });
    link.addEventListener("click", (event) => {
      void this.app.workspace.openLinkText(
        linktext,
        "",
        event.ctrlKey || event.metaKey,
      );
    });
  }

  /** Insert a link to another brain's entry where the cursor is in the note. */
  private insertsLink(row: HTMLElement, address: string, title: string): void {
    const insert = row.createEl("button", {
      text: "Insert link",
      cls: "rizom-brain-ask-insert",
    });
    insert.addEventListener("click", () => {
      const note = this.app.workspace.getMostRecentLeaf()?.view;
      if (!(note instanceof MarkdownView)) {
        new Notice("Open a note to insert the link into.");
        return;
      }
      note.editor.replaceSelection(linkTo(address, title));
    });
  }

  private confirmation(
    container: HTMLElement,
    confirmation: ShownConfirmation,
  ): void {
    const card = container.createDiv({ cls: "rizom-brain-ask-confirm" });
    card.createDiv({ text: confirmation.summary });
    if (confirmation.preview !== undefined) {
      card.createDiv({ text: confirmation.preview, cls: "rizom-brain-reason" });
    }
    if (confirmation.state !== "waiting") {
      card.createDiv({
        text: confirmation.state === "approved" ? "Approved" : "Declined",
        cls: "rizom-brain-reason",
      });
      return;
    }
    const buttons = card.createDiv({ cls: "rizom-brain-ask-buttons" });
    const no = buttons.createEl("button", { text: "Decline" });
    const yes = buttons.createEl("button", { text: "Approve", cls: "mod-cta" });
    no.disabled = yes.disabled = this.model.waiting;
    no.addEventListener("click", () => void this.decide(confirmation, false));
    yes.addEventListener("click", () => void this.decide(confirmation, true));
  }
}
