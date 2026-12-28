import {
  DriveAuthError,
  DriveMissingError,
  DriveOfflineError,
  DriveUnavailableError,
} from "./drive-errors";
import type { AskOutcome } from "./drive-asks";
import type { CommentAction } from "./drive-comments";
import type { DriveClient } from "./drive-client";
import type {
  AskAnswer,
  BrainsAnswer,
  CommentAnswer,
  CommentsAnswer,
  DriveFailure,
  RelatedAnswer,
  ResolveAnswer,
  SearchAnswer,
} from "./brain-answers";
import type { StateStore } from "./state";
import type { SyncVault } from "./vault";

/** How many related entries are asked for when the asker does not say. */
const RELATED_LIMIT = 10;

/**
 * What the brain is asked outside of a sync: searches, related entries, the
 * brains a note may link to, and questions. None of it is queued behind a
 * sync.
 */
export class BrainQueries {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  private readonly store: StateStore;

  constructor(vault: SyncVault, drive: DriveClient, store: StateStore) {
    this.vault = vault;
    this.drive = drive;
    this.store = store;
  }

  /**
   * Search the brain: by meaning where it keeps an index, else by words.
   * With `brains` (`all`, or a comma list of domains), the brains it is
   * connected with too. This reads and waits on nothing else: it is not
   * queued behind a sync.
   */
  async search(
    query: string,
    limit: number,
    options: { brains?: string | undefined } = {},
  ): Promise<SearchAnswer> {
    return this.reaching(async (): Promise<SearchAnswer> => {
      const found = await this.drive.search(query, limit, options);
      if (found === "unsupported") return { status: "old-brain" };
      if (!found) return { status: "unavailable" };
      const { results, ...across } = found;
      return {
        status: "ok",
        entries: await Promise.all(
          results.map(async (entry) => ({
            ...entry,
            inVault: await this.vault.exists(entry.path),
          })),
        ),
        ...across,
      };
    });
  }

  /**
   * The entries the brain holds nearest to a file, for showing beside it.
   * With `brains` (`all`, or a comma list of domains), what the brains it is
   * connected with hold near it too: the brain asks them with the note's
   * title and opening, never the note. Only a file the brain holds is asked
   * about. This reads and waits on nothing else: it is not queued behind a
   * sync.
   */
  async related(
    path: string,
    limit: number = RELATED_LIMIT,
    options: { brains?: string | undefined } = {},
  ): Promise<RelatedAnswer> {
    const state = await this.store.load();
    if (!state.paths[path]) return { status: "not-in-brain" };
    return this.reaching(async (): Promise<RelatedAnswer> => {
      const found = await this.drive.related(path, limit, options);
      if (found === "unsupported") return { status: "old-brain" };
      if (!found) return { status: "unavailable" };
      const { related, indexed, ...across } = found;
      if (!indexed) return { status: "no-index", ...across };
      return {
        status: "ok",
        entries: await Promise.all(
          related.map(async (entry) => ({
            ...entry,
            inVault: await this.vault.exists(entry.path),
          })),
        ),
        ...across,
      };
    });
  }

  /**
   * The brains the brain is connected with, which a note may link to. This
   * reads and waits on nothing else: it is not queued behind a sync.
   */
  async brains(): Promise<BrainsAnswer> {
    return this.reaching(async () => {
      const brains = await this.drive.brains();
      if (brains === "unsupported") return { status: "old-brain" };
      return brains ? { status: "ok", brains } : { status: "unavailable" };
    });
  }

  /**
   * Where the entry another brain's address (`@brain/type/id`) names is:
   * its title and page, as the brain last heard or asks now; with
   * `readable`, for an editor that can show it, a copy the brain holds or
   * the text of an entry shared with it. Not queued behind a sync.
   */
  async resolve(
    address: string,
    options: { readable?: boolean } = {},
  ): Promise<ResolveAnswer> {
    return this.reaching(async () => {
      const answer = await this.drive.resolve(address, options);
      if (answer === "unsupported") return { status: "old-brain" };
      return answer ?? { status: "unavailable" };
    });
  }

  /**
   * Ask the brain a question: in the conversation named, when there is one,
   * and about the file named, when the brain holds it. This waits on
   * nothing else: it is not queued behind a sync.
   */
  async ask(input: {
    question: string;
    conversation?: string;
    path?: string;
  }): Promise<AskAnswer> {
    const { path, ...rest } = input;
    return this.asking(async () => {
      // About a file only when the brain holds it.
      const held =
        path !== undefined &&
        (await this.store.load()).paths[path] !== undefined
          ? path
          : undefined;
      return this.drive.ask({
        ...rest,
        ...(held !== undefined && { path: held }),
      });
    });
  }

  /** Say yes or no to a change the brain waits to make. */
  answerAsk(input: {
    conversation: string;
    approval: string;
    confirmed: boolean;
  }): Promise<AskAnswer> {
    return this.asking(() => this.drive.answerAsk(input));
  }

  /**
   * The threads of comments on the entry a file is, as the person may read
   * them. Only a file the brain holds is asked about. This reads and waits
   * on nothing else: it is not queued behind a sync.
   */
  async comments(path: string): Promise<CommentsAnswer> {
    const state = await this.store.load();
    if (!state.paths[path]) return { status: "not-in-brain" };
    return this.reaching(async (): Promise<CommentsAnswer> => {
      const outcome = await this.drive.comments(path);
      return outcome.status === "unsupported"
        ? { status: "old-brain" }
        : outcome;
    });
  }

  /**
   * Open a thread on a passage of the entry a file is, or answer, resolve,
   * reopen, attach again or remove one of its threads, or add or dismiss what
   * the brain suggests as one. Only for a file the
   * brain holds. What the person changed in the file is not sent first: a
   * passage is kept by its words, never by its place, so a thread opened on
   * words the brain does not hold yet is kept and attaches once the file is
   * saved there. Not queued behind a sync.
   */
  async comment(path: string, action: CommentAction): Promise<CommentAnswer> {
    const state = await this.store.load();
    if (!state.paths[path]) return { status: "not-in-brain" };
    return this.reaching(async (): Promise<CommentAnswer> => {
      const outcome = await this.drive.commentAct(path, action);
      return outcome.status === "unsupported"
        ? { status: "old-brain" }
        : outcome;
    });
  }

  /** A call to the drive, with its failures as statuses. */
  private async reaching<T>(call: () => Promise<T>): Promise<T | DriveFailure> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof DriveOfflineError) return { status: "offline" };
      if (error instanceof DriveAuthError) return { status: "signed-out" };
      if (
        error instanceof DriveUnavailableError ||
        error instanceof DriveMissingError
      ) {
        return { status: "unavailable" };
      }
      throw error;
    }
  }

  /** An ask call's outcome, with the drive's failures as statuses. */
  private async asking(call: () => Promise<AskOutcome>): Promise<AskAnswer> {
    return this.reaching(async (): Promise<AskAnswer> => {
      const outcome = await call();
      return outcome.status === "unsupported"
        ? { status: "old-brain" }
        : outcome;
    });
  }
}
