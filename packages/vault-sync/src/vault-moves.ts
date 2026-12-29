import type { DriveClient } from "./drive-client";
import { extensionOf, type Placement } from "./paths";
import type { StateStore, SyncState } from "./state";
import type { Context, LocalFile, Remote } from "./sync-context";
import type { SyncVault } from "./vault";

/**
 * Follows the vault's renames in the brain: those the editor told of, in
 * order, and moves it did not tell of, paired by content.
 */
export class VaultMoves {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  private readonly store: StateStore;
  /** Where a path belongs, as the engine places it. */
  private readonly place: (
    path: string,
    types: ReadonlySet<string>,
  ) => Placement;

  constructor(
    vault: SyncVault,
    drive: DriveClient,
    store: StateStore,
    place: (path: string, types: ReadonlySet<string>) => Placement,
  ) {
    this.vault = vault;
    this.drive = drive;
    this.store = store;
    this.place = place;
  }

  /**
   * Files moved in the vault without the editor telling of it, as a folder
   * watcher or a file manager leaves them: a file the brain and the vault
   * agreed on is gone, and a new one holds the same content. Each such pair
   * is moved in the brain, as a rename the editor told of is, so the entry
   * is kept. Only a pair that matches one to one is moved, between places
   * of the same kind, while the brain still holds the version that went.
   */
  async pairMoves(
    context: Context,
    remote: Remote,
    local: Map<string, LocalFile>,
    inScope: (path: string) => boolean,
  ): Promise<{
    /** Both halves of moves the brain could not make yet. */
    waiting: ReadonlySet<string>;
    /** Whether a move was undone in the vault, so it must be listed again. */
    rescan: boolean;
  }> {
    const none = { waiting: new Set<string>(), rescan: false };
    const { state } = context;
    const byHash = (
      entries: readonly (readonly [string, string])[],
    ): Map<string, string[]> => {
      const grouped = new Map<string, string[]>();
      for (const [path, hash] of entries) {
        grouped.set(hash, [...(grouped.get(hash) ?? []), path]);
      }
      return grouped;
    };
    const gone = byHash(
      Object.entries(state.paths)
        .filter(
          ([path, known]) =>
            inScope(path) &&
            !local.has(path) &&
            !context.vanished.has(path) &&
            remote.files.get(path) === known.etag,
        )
        .map(([path, known]) => [path, known.hash] as const),
    );
    const arrived = byHash(
      [...local]
        .filter(
          ([path]) =>
            inScope(path) &&
            state.paths[path] === undefined &&
            !remote.files.has(path),
        )
        // An empty file says nothing of being the same file.
        .filter(([, file]) => file.size > 0)
        .map(([path, file]) => [path, file.hash] as const),
    );
    const pairs = [...gone]
      .flatMap(([hash, from]) => {
        const to = arrived.get(hash);
        const [one] = from;
        const [other] = to ?? [];
        return from.length === 1 && to?.length === 1 && one && other
          ? [{ from: one, to: other }]
          : [];
      })
      // The brain moves notes only; another file moved is a delete and a new one.
      .filter(({ from, to }) => isNotePath(from) && isNotePath(to))
      .sort((left, right) => left.from.localeCompare(right.from));
    if (pairs.length === 0) return none;
    for (const pair of pairs) {
      state.renames.push(pair);
      // Noted as deleted when it went: it moved instead.
      state.deletes = state.deletes.filter((path) => path !== pair.from);
    }
    await this.replayRenames(context);
    const waiting = new Set<string>();
    let rescan = false;
    for (const pair of pairs) {
      const pending = state.renames.some(
        (rename) => rename.from === pair.from && rename.to === pair.to,
      );
      if (pending) {
        waiting.add(pair.from);
        waiting.add(pair.to);
      } else if (state.paths[pair.to] && !state.paths[pair.from]) {
        context.report.moved.push(pair);
        // A conflict waiting on the file is still about it under its new name.
        state.conflicts = movedConflicts(state.conflicts, pair.from, pair.to);
      } else {
        rescan = true;
      }
    }
    return { waiting, rescan };
  }

  /** Make the vault's renames in the brain, in order; undo the ones it refuses. */
  async replayRenames(context: Context): Promise<void> {
    const { state } = context;
    for (const rename of [...state.renames]) {
      const known = state.paths[rename.from];
      if (known) {
        const from = this.place(rename.from, context.types);
        const to = this.place(rename.to, context.types);
        if (
          to.kind !== "synced" ||
          from.kind !== "synced" ||
          to.flavor !== from.flavor
        ) {
          await this.undoRename(
            context,
            rename,
            to.kind === "local"
              ? to.reason
              : "The brain has no place for the file there.",
          );
        } else {
          const result = await this.drive.move(rename.from, rename.to);
          if (result.status === 201 || result.status === 204) {
            state.paths[rename.to] = known;
            delete state.paths[rename.from];
            const etag = context.remote?.files.get(rename.from);
            if (context.remote && etag !== undefined) {
              context.remote.files.delete(rename.from);
              context.remote.files.set(rename.to, etag);
            }
          } else if (result.status === 404) {
            delete state.paths[rename.from];
          } else if (result.status >= 500) {
            // Not a refusal: the rename waits for the next sync, in order.
            context.report.issues.push({
              path: rename.to,
              reason: `The brain could not rename this yet (${result.status}); it is tried again.`,
            });
            return;
          } else {
            await this.undoRename(
              context,
              rename,
              result.message ||
                `The brain refused the rename (${result.status}).`,
            );
          }
        }
      }
      state.renames.shift();
      await this.store.save(state);
    }
  }

  private async undoRename(
    context: Context,
    rename: { from: string; to: string },
    reason: string,
  ): Promise<void> {
    if (
      (await this.vault.exists(rename.to)) &&
      !(await this.vault.exists(rename.from))
    ) {
      await this.vault.rename(rename.to, rename.from);
    }
    context.state.conflicts = movedConflicts(
      context.state.conflicts,
      rename.to,
      rename.from,
    );
    context.report.notices.push({
      kind: "rename-undone",
      from: rename.from,
      to: rename.to,
      reason,
    });
  }
}

/** Conflicts on a file that moved, as conflicts on it where it is now. */
export function movedConflicts(
  conflicts: SyncState["conflicts"],
  from: string,
  to: string,
): SyncState["conflicts"] {
  return conflicts.map((conflict) =>
    conflict.path === from ? { ...conflict, path: to } : conflict,
  );
}

/** A note at the top of the vault: the one kind of file the brain moves. */
function isNotePath(path: string): boolean {
  return !path.includes("/") && extensionOf(path) === ".md";
}
