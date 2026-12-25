import type {
  AskAnswer,
  BrainsAnswer,
  CommentAction,
  CommentAnswer,
  CommentThread,
  CommentsAnswer,
  FilledTemplate,
  FirstSyncPlan,
  HttpFetch,
  PublishAnswer,
  RelatedAnswer,
  ResolveAnswer,
  SearchAnswer,
  SyncReport,
} from "@brains/vault-sync";
import type { VaultLogin } from "../lib/vault-credentials";

/** How `brain vault` talks to the person: a terminal, or nothing to ask. */
export interface VaultIo {
  /** Whether there is a person at a terminal to ask. */
  interactive: boolean;
  out(line: string): void;
  /** A yes or no; false when nobody is there to answer, or `signal` stops the asking. `initial` is the answer offered first. */
  confirm(
    question: string,
    signal?: AbortSignal,
    initial?: boolean,
  ): Promise<boolean>;
  /** An app password typed by the person, or nothing. */
  askLogin(origin: string): Promise<VaultLogin | undefined>;
  /** For an editor: what a sync makes and plans, as data rather than text. */
  events?: VaultEvents;
  /** For an editor: hear its commands while following; returns how to stop hearing them. */
  listen?(commands: VaultCommands): () => void;
}

/** Where a run of `brain vault` is, as an editor shows it. */
export type VaultState =
  | "syncing"
  | "in-step"
  | "away"
  /** A sync failed, other than for the brain being away: tried again soon. */
  | "retrying"
  | "stopped";

/** What an editor is told besides text. */
export interface VaultEvents {
  plan(plan: FirstSyncPlan): void;
  report(report: SyncReport): void;
  state(state: VaultState): void;
  /** The conflicts waiting for a choice: the brain's version in the file, the person's in the copy. */
  conflicts(conflicts: VaultConflict[], id?: number): void;
  /** A conflict settled, or not: `done` false when its file changed after it was shown. */
  settled(settled: {
    /** Absent when the conflict was no longer waiting. */
    path?: string;
    copy: string;
    keep: "brain" | "mine";
    done: boolean;
    /** Why it was not done: the file changed since it was shown, the editor holds it unsaved, or the conflict is gone. */
    reason?: "changed" | "unsaved" | "gone";
  }): void;
  /** What the brain relates to a file, answering the editor's ask by its id. */
  related(answer: RelatedAnswer, id: number): void;
  /** What a search of the brain found, by the editor's id. */
  found(answer: SearchAnswer, id: number): void;
  /** The brains a note may link to, by the editor's id. */
  brains(answer: BrainsAnswer, id: number): void;
  /** Where another brain's entry a link names is, by the editor's id. */
  resolved(answer: ResolveAnswer, id: number): void;
  /** The brain's reply to a question or an approval, by the editor's id. */
  reply(answer: AskAnswer, id: number): void;
  /** What came of publishing a file's entry, by the editor's id. */
  published(answer: PublishAnswer, id: number): void;
  /** The types an entry can be made of, by the editor's id. */
  shapes(answer: ShapesAnswer, id: number): void;
  /** A new entry's text from its type's template, and the id the brain makes of its title, by the editor's id. */
  template(answer: TemplateAnswer, id: number): void;
  /** The threads of comments on a file's entry, by the editor's id. */
  comments(answer: PlacedCommentsAnswer, id: number): void;
  /** What came of opening a thread or doing something with one, by the editor's id. */
  commented(answer: CommentedAnswer, id: number): void;
  /** Comments changed in the brain, or may have: a list that is shown is read again. */
  commentsChanged(): void;
}

/**
 * A stretch of an editor's buffer, as Neovim counts it: lines from 1,
 * columns in bytes of the line's UTF-8 from 0. It runs from `line` and `col`
 * up to, not including, `endLine` and `endCol`.
 */
export interface BufferRange {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

/** A thread, with where its passage is in the buffer now, when it is there. */
export type PlacedThread = CommentThread & { at?: BufferRange };

/**
 * The threads of a note: the open ones in the order of their passages, those
 * whose passage is gone after them, then the resolved ones, newest first.
 * And what the brain suggests as threads, in the order it gave them.
 */
export type PlacedCommentsAnswer =
  | { status: "ok"; threads: PlacedThread[]; proposals: PlacedThread[] }
  | Exclude<CommentsAnswer, { status: "ok" }>;

/** The selection holds no words, or more than a passage may: nothing was asked. */
export interface NoPassage {
  status: "no-passage";
  reason: string;
}

/** What came of opening a thread or doing something with one. */
export type CommentedAnswer = CommentAnswer | NoPassage;

/**
 * What an editor does with the comments on a file's entry: as the brain
 * takes it, but a passage is a selection of the buffer the editor holds.
 */
export type CommentAsk =
  | { act: "open"; buffer: string; selection: BufferRange; text: string }
  | { act: "attach"; threadId: string; buffer: string; selection: BufferRange }
  | Exclude<CommentAction, { act: "open" | "attach" }>;

/** Why the brain's types could not be read. */
export interface ShapesFailure {
  status: "old-brain" | "offline" | "unavailable" | "signed-out";
}

/** The types a new entry can be made of: every one the brain keeps more than one of. */
export type ShapesAnswer = { status: "ok"; types: string[] } | ShapesFailure;

/** A type's template filled in, with the id the brain makes of the title, or why not. */
export type TemplateAnswer =
  | (Extract<FilledTemplate, { status: "ok" }> & { entryId: string })
  | Exclude<FilledTemplate, { status: "ok" }>
  | ShapesFailure;

/** A conflict as an editor shows it. */
export interface VaultConflict {
  path: string;
  copy: string;
  flavor: "text" | "file";
  /** What the file held when this was told, by its hash: handed back to settle, so a file changed since is not replaced. */
  seen?: string;
}

/** What an editor asks of a run that follows the brain. */
export interface VaultCommands {
  /** The files it holds unsaved changes for, replacing what it said before. */
  unsaved(paths: string[]): void;
  /** A file it just saved: sent now, not after the pause for typing. */
  saved(path: string): void;
  /** Compare everything now. */
  sync(): void;
  /** Tell the conflicts waiting for a choice; `id` comes back with the answer. */
  conflicts(id?: number): void;
  /** Keep one version of a conflict, by its copy, as it was shown (`seen`). */
  settle(copy: string, keep: "brain" | "mine", seen?: string): void;
  /**
   * Ask what the brain relates to a file, and with `brains` what the brains
   * it is connected with hold near it; answered by `id`, without waiting on
   * a sync.
   */
  related(path: string, id: number, limit?: number, brains?: string): void;
  /**
   * Search the brain, by meaning where it can, and with `brains` the brains
   * it is connected with too; answered by `id`, without waiting on a sync.
   */
  search(query: string, id: number, limit?: number, brains?: string): void;
  /** Tell the brains a note may link to; answered by `id`, without waiting on a sync. */
  brains(id: number): void;
  /**
   * Follow a link to another brain's entry (`@brain/type/id`) to its
   * title and page; with `readable`, from an editor that can show it, to a
   * copy the brain holds or a shared entry's text too. Answered by `id`,
   * without waiting on a sync.
   */
  resolve(address: string, id: number, readable: boolean): void;
  /** Ask the brain a question; replied by `id`, without waiting on a sync. */
  question(
    input: { question: string; conversation?: string; path?: string },
    id: number,
  ): void;
  /** Say yes or no to a change the brain waits to make; replied by `id`. */
  approval(
    input: { conversation: string; approval: string; confirmed: boolean },
    id: number,
  ): void;
  /** Publish the entry a file is, now; what changed goes up first. Answered by `id`. */
  publish(path: string, id: number): void;
  /** Tell the types an entry can be made of; answered by `id`. */
  shapes(id: number): void;
  /** Fill a type's template with a title and a date (today unless given); answered by `id`. */
  template(
    input: { entityType: string; title: string; date?: string },
    id: number,
  ): void;
  /**
   * Tell the threads of comments on a file's entry, each with where its
   * passage is in `buffer`, the file's text as the editor holds it; answered
   * by `id`, without waiting on a sync.
   */
  comments(input: { path: string; buffer: string }, id: number): void;
  /** Open a thread on a selection of a file, or do something with one; answered by `id`. */
  comment(input: { path: string; action: CommentAsk }, id: number): void;
}

export interface VaultDeps {
  fetch: HttpFetch;
  io: VaultIo;
  env: Record<string, string | undefined>;
  credentialsFile: string;
  /** Open an address in the browser, to connect; none, and brain vault never opens one. */
  openUrl?: (url: string) => Promise<void>;
  /** Stops following the brain; absent with --once. */
  signal?: AbortSignal;
}

export interface VaultOptions {
  /** The brain, when the folder does not name one yet. */
  address?: string;
  /** Sync once and exit. */
  once: boolean;
  /** Say yes to the first sync's plan. */
  yes?: boolean;
  /** Get a new app password by confirming in the brain, in the browser. */
  connect?: boolean;
}
