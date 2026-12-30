import type {
  CommentAction,
  CommentAnswer,
  CommentPassage,
  CommentThread,
  CommentsAnswer,
} from "@brains/vault-sync";
import { getErrorMessage } from "@brains/utils/error";
import {
  locatePassage,
  makePassageAnchor,
  type PassageRange,
} from "@brains/utils/passage-anchor";

/** A thread, and where its passage is in the note's text, if it still is. */
export interface PlacedThread {
  thread: CommentThread;
  range: PassageRange | undefined;
}

/**
 * The open threads in the order their passages come in the text, those
 * whose passage is gone last, and the resolved ones, the last resolved first.
 */
export interface PlacedComments {
  open: PlacedThread[];
  resolved: CommentThread[];
}

export function placeComments(
  text: string,
  threads: readonly CommentThread[],
): PlacedComments {
  const open = threads
    .filter((thread) => !thread.resolved)
    .map((thread) => ({ thread, range: locatePassage(text, thread.passage) }));
  return {
    open: [
      ...open
        .filter(({ range }) => range)
        .sort(
          (a, b) =>
            (a.range?.from ?? 0) - (b.range?.from ?? 0) ||
            a.thread.created.localeCompare(b.thread.created),
        ),
      ...open.filter(({ range }) => !range),
    ],
    resolved: threads
      .filter((thread) => thread.resolved)
      .sort((a, b) =>
        (b.resolved?.at ?? "").localeCompare(a.resolved?.at ?? ""),
      ),
  };
}

/** Where the open threads' passages are in the text: what the editor marks. */
export function commentMarks(
  text: string,
  threads: readonly CommentThread[],
): { id: string; from: number; to: number }[] {
  return placeComments(text, threads).open.flatMap(({ thread, range }) =>
    range ? [{ id: thread.id, ...range }] : [],
  );
}

/** The selected words as a passage to comment on; none when they cannot be one. */
export function selectedPassage(
  text: string,
  range: PassageRange,
): CommentPassage | undefined {
  try {
    return makePassageAnchor(text, range);
  } catch {
    // White space only, or longer than a passage may be.
    return undefined;
  }
}

/** A passage as one line for a thread's head. */
export function passageLine(passage: CommentPassage, length = 140): string {
  const line = passage.quote.replace(/\s+/g, " ").trim();
  return line.length > length
    ? `${line.slice(0, length - 1).trimEnd()}…`
    : line;
}

/** When a remark was made, briefly: the time today, else the day. */
export function remarkTime(at: string, now: Date = new Date()): string {
  const made = new Date(at);
  if (Number.isNaN(made.getTime())) return "";
  const today = made.toDateString() === now.toDateString();
  return today
    ? made.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : made.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        ...(made.getFullYear() !== now.getFullYear() && { year: "numeric" }),
      });
}

/** Where a suggested thread's remarks were said, as one line. */
export function proposalSource(thread: CommentThread): string {
  return thread.proposed?.place
    ? `From the conversation in ${thread.proposed.place}`
    : "From a conversation";
}

/**
 * What the editor marks: the threads, and the suggestion being looked at,
 * so its passage can be seen before it is added.
 */
export function markedThreads(
  threads: readonly CommentThread[],
  proposals: readonly CommentThread[],
  active: string | undefined,
): CommentThread[] {
  const shown = proposals.find(({ id }) => id === active);
  return shown ? [...threads, shown] : [...threads];
}

/** What is still suggested once an action's answer has come back. */
function withoutProposal(
  proposals: readonly CommentThread[],
  action: CommentAction,
): CommentThread[] {
  return action.act === "accept" || action.act === "dismiss"
    ? proposals.filter(({ id }) => id !== action.threadId)
    : [...proposals];
}

/** The threads as they are once an action's answer has come back. */
function withThread(
  threads: readonly CommentThread[],
  action: CommentAction,
  answer: CommentThread | undefined,
): CommentThread[] {
  if (action.act === "remove")
    return threads.filter(({ id }) => id !== action.threadId);
  if (!answer) return [...threads];
  return threads.some(({ id }) => id === answer.id)
    ? threads.map((thread) => (thread.id === answer.id ? answer : thread))
    : [...threads, answer];
}

/** How comments reach the brain; nothing when the vault is not connected. */
export interface CommentsBrain {
  read(path: string): Promise<CommentsAnswer | undefined>;
  act(path: string, action: CommentAction): Promise<CommentAnswer | undefined>;
}

type Unanswered = Exclude<CommentsAnswer, { status: "ok" }> | undefined;

/** What is said when the brain gave no threads, or did not do what was asked. */
const SAYS: Record<
  Exclude<CommentsAnswer["status"], "ok" | "refused">,
  string
> = {
  "not-in-brain":
    "This note is not in your brain yet. It can be commented on once it has synced.",
  "old-brain":
    "Your brain is from before it kept comments. Update it to use this.",
  offline: "Your brain cannot be reached.",
  unavailable: "Your brain is not answering for now.",
  "signed-out":
    "Your brain did not accept the app password. Connect again in the Rizom Brain settings.",
};

function said(answer: Unanswered): string {
  if (answer === undefined) {
    return "Connect to your brain in the Rizom Brain settings first.";
  }
  return answer.status === "refused" ? answer.reason : SAYS[answer.status];
}

/** A brain out of reach: what was known of a note is still worth showing. */
function away(answer: Unanswered): boolean {
  return (
    answer !== undefined &&
    ["offline", "unavailable", "signed-out"].includes(answer.status)
  );
}

/** Reach the brain; a failure on the way is a sentence that can be shown. */
async function reach<T>(call: () => Promise<T>): Promise<T | string> {
  try {
    return await call();
  } catch (error) {
    return `Something went wrong: ${getErrorMessage(error)}`;
  }
}

/** The comments on the open note, as the panel and the editor show them. */
export interface CommentsShown {
  /** The note they are on; none when no note is open. */
  path: string | undefined;
  /** Why there are no threads, or why the ones shown may be old. */
  says: string | undefined;
  /** Whether the brain is being asked for a note nothing is known of yet. */
  waiting: boolean;
  threads: CommentThread[];
  /** What the brain suggests as threads, for this person to add or dismiss. */
  proposals: CommentThread[];
  /** The thread, or the suggestion, being looked at. */
  active: string | undefined;
  /** The words a new thread is being written about. */
  draft: CommentPassage | undefined;
}

const NO_NOTE = "Open a note to see its comments.";

/** What is written about the words being commented on, among the replies. */
export const DRAFT = "draft";

/** What is written on one note and not yet sent. */
export interface UnsentComments {
  /** The words a new thread is being written about. */
  draft: CommentPassage | undefined;
  /** What is being written, by thread. */
  readonly writing: Map<string, string>;
  /** Why the last try at a thread did not work, by thread. */
  readonly failed: Map<string, string>;
}

/**
 * The comments on the note that is open: read from the brain when the note
 * opens and whenever asked again, and changed through the brain only. Every
 * change of what is shown is told, so the panel and the marks follow.
 */
export class NoteComments {
  private readonly brain: CommentsBrain;
  private readonly changed: () => void;
  private state: CommentsShown = {
    path: undefined,
    says: NO_NOTE,
    waiting: false,
    threads: [],
    proposals: [],
    active: undefined,
    draft: undefined,
  };
  /** What is not sent yet, by the note it was typed on. */
  private readonly unsentOn = new Map<string, UnsentComments>();
  /** Whether the brain does not hold the open note, as far as was read. */
  private absent = false;
  /** The reads so far; an answer to an earlier one is dropped. */
  private reads = 0;

  constructor(brain: CommentsBrain, changed: () => void) {
    this.brain = brain;
    this.changed = changed;
  }

  get shown(): CommentsShown {
    return this.state;
  }

  /** What is not sent yet on the open note. */
  get unsent(): UnsentComments {
    return this.unsentAt(this.state.path);
  }

  private unsentAt(path = ""): UnsentComments {
    const held = this.unsentOn.get(path);
    if (held) return held;
    const none: UnsentComments = {
      draft: undefined,
      writing: new Map(),
      failed: new Map(),
    };
    this.unsentOn.set(path, none);
    return none;
  }

  private set(change: Partial<CommentsShown>): void {
    this.state = { ...this.state, ...change };
    this.changed();
  }

  /** Another note is open, or none: show its comments. */
  async show(path: string | undefined): Promise<void> {
    if (path !== this.state.path) {
      this.reads += 1;
      this.set({
        path,
        says: path === undefined ? NO_NOTE : undefined,
        waiting: false,
        threads: [],
        proposals: [],
        active: undefined,
        draft: this.unsentAt(path).draft,
      });
    }
    await this.read();
  }

  /** A note got another name: what is not sent yet goes along. */
  moved(from: string, to: string): void {
    const held = this.unsentOn.get(from);
    if (!held) return;
    this.unsentOn.delete(from);
    this.unsentOn.set(to, held);
  }

  /** Read the open note's comments again. */
  async read(): Promise<void> {
    const { path } = this.state;
    if (path === undefined) return;
    this.reads += 1;
    const mine = this.reads;
    if (
      this.state.threads.length === 0 &&
      this.state.proposals.length === 0 &&
      this.state.says === undefined
    ) {
      this.set({ waiting: true });
    }
    const answer = await reach(() => this.brain.read(path));
    // Another note was opened, or this one asked about again, in the meantime.
    if (mine !== this.reads) return;
    this.absent =
      typeof answer === "object" && answer.status === "not-in-brain";
    if (typeof answer === "string") {
      this.set({ waiting: false, says: answer });
    } else if (answer?.status === "ok") {
      const { active } = this.state;
      this.set({
        waiting: false,
        says: undefined,
        threads: answer.threads,
        proposals: answer.proposals,
        active: [...answer.threads, ...answer.proposals].some(
          ({ id }) => id === active,
        )
          ? active
          : undefined,
      });
    } else if (away(answer)) {
      this.set({ waiting: false, says: said(answer) });
    } else {
      this.set({
        waiting: false,
        says: said(answer),
        threads: [],
        proposals: [],
        active: undefined,
      });
    }
  }

  /** A sync ran: a note the brain did not hold yet may be there now. */
  async synced(): Promise<void> {
    if (this.absent) await this.read();
  }

  /** Start a thread about these words. */
  compose(passage: CommentPassage): void {
    this.unsent.draft = passage;
    this.set({ draft: passage, active: undefined });
  }

  /** The thread being started is not wanted after all. */
  cancel(): void {
    const { unsent } = this;
    unsent.draft = undefined;
    unsent.writing.delete(DRAFT);
    unsent.failed.delete(DRAFT);
    this.set({ draft: undefined });
  }

  /** Look at a thread or a suggestion, or at none. */
  look(threadId: string | undefined): void {
    if (threadId !== this.state.active) this.set({ active: threadId });
  }

  /**
   * Do something with the note's comments. Answers with why it did not
   * happen, in a sentence; nothing when it did. What others did meanwhile
   * is read afterwards.
   */
  async act(action: CommentAction): Promise<string | undefined> {
    const { path } = this.state;
    if (path === undefined) return NO_NOTE;
    const { unsent } = this;
    const answer = await reach(() => this.brain.act(path, action));
    if (typeof answer === "string") return answer;
    if (answer?.status !== "ok") return said(answer);
    if (action.act === "open") unsent.draft = undefined;
    if (path !== this.state.path) return undefined;
    this.set({
      threads: withThread(this.state.threads, action, answer.thread),
      proposals: withoutProposal(this.state.proposals, action),
      ...(action.act === "open" && { draft: undefined }),
      // What was opened or added is looked at; what was dismissed is gone.
      ...((action.act === "open" || action.act === "accept") && {
        active: answer.thread?.id,
      }),
      ...(action.act === "dismiss" && { active: undefined }),
    });
    void this.read();
    return undefined;
  }
}
