import {
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { stampOf } from "../paths";
import {
  emptyState,
  parseState,
  type StateStore,
  type SyncState,
} from "../state";
import type { SyncVault } from "../vault";
import { jsonOf } from "../drive-client";

/**
 * The folder's own, at its top: the sync state and the trash. Hidden, so it
 * is never listed or synced.
 */
export const FOLDER_STATE_DIR = ".rizom-brain";

/** How long after the person saved a file it counts as being typed in. */
export const BUSY_MS = 2_000;

/** Whether an error is the file system saying there is nothing at a path. */
function missing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  );
}

/**
 * Write a file whole or not at all: into a hidden file beside it first,
 * then moved over it, so a reader never sees half of it.
 */
async function writeWhole(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = join(dirname(path), `.${Date.now()}.rizom-brain`);
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

/**
 * A folder on disk as the sync engine's vault. Paths are `/`-separated from
 * the folder's top. Hidden files and folders (a name starting with `.`) are
 * not the vault's: the folder's own state, an editor's, Git's.
 */
export class FolderVault implements SyncVault {
  private readonly root: string;
  private readonly now: () => number;
  /** The time of each file as this vault last wrote it, so its own writes are not the person's. */
  private readonly written = new Map<string, number>();
  /** Files an editor holds unsaved changes for. */
  private unsaved: ReadonlySet<string> = new Set();

  constructor(root: string, options: { now?: () => number } = {}) {
    this.root = root;
    this.now = options.now ?? Date.now;
  }

  private at(path: string): string {
    return join(this.root, ...path.split("/"));
  }

  async listFiles(): Promise<string[]> {
    const walk = async (folder: string): Promise<string[]> => {
      const entries = await readdir(this.at(folder), { withFileTypes: true });
      const nested = await Promise.all(
        entries
          .filter((entry) => !entry.name.startsWith("."))
          .map(async (entry): Promise<string[]> => {
            const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
            if (entry.isDirectory()) return walk(path);
            return entry.isFile() ? [path] : [];
          }),
      );
      return nested.flat();
    };
    return (await walk("")).sort();
  }

  async stat(
    path: string,
  ): Promise<{ size: number; mtime: number } | undefined> {
    try {
      const found = await stat(this.at(path));
      return found.isFile()
        ? { size: found.size, mtime: found.mtimeMs }
        : undefined;
    } catch (error) {
      if (missing(error)) return undefined;
      throw error;
    }
  }

  async read(path: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(this.at(path)));
  }

  async write(path: string, bytes: Uint8Array): Promise<void> {
    await writeWhole(this.at(path), bytes);
    // Its time set by this vault, so it is not taken for the person's save.
    const at = new Date(this.now());
    await utimes(this.at(path), at, at);
    this.written.set(path, (await stat(this.at(path))).mtimeMs);
  }

  /**
   * Replace a text file only while it still holds `expected`. A save the
   * person makes between the read and the write is not seen: the window is
   * the time one write takes.
   */
  async replaceText(
    path: string,
    expected: string,
    next: string,
  ): Promise<boolean> {
    if (!(await this.exists(path))) return false;
    const current = new TextDecoder().decode(await this.read(path));
    if (current !== expected) return false;
    await this.write(path, new TextEncoder().encode(next));
    return true;
  }

  /**
   * Busy when the editor holds unsaved changes for the file, or the file
   * was saved less than two seconds ago by anyone but this vault.
   */
  isBusy(path: string): boolean {
    if (this.unsaved.has(path)) return true;
    try {
      const { mtimeMs } = statSync(this.at(path));
      if (this.written.get(path) === mtimeMs) return false;
      return this.now() - mtimeMs < BUSY_MS;
    } catch (error) {
      if (missing(error)) return false;
      throw error;
    }
  }

  /** The files an editor holds unsaved changes for, replacing what it said before. */
  setUnsaved(paths: readonly string[]): void {
    this.unsaved = new Set(paths);
  }

  /** Into the folder's own trash, under the time it was deleted. */
  async trash(path: string): Promise<void> {
    const to = join(
      this.root,
      FOLDER_STATE_DIR,
      "trash",
      stampOf(new Date(this.now())),
      ...path.split("/"),
    );
    await mkdir(dirname(to), { recursive: true });
    try {
      await rename(this.at(path), to);
    } catch (error) {
      if (!missing(error)) throw error;
    }
    this.written.delete(path);
  }

  /** Move a file, making its folders. Links to it are the editor's to update. */
  async rename(from: string, to: string): Promise<void> {
    await mkdir(dirname(this.at(to)), { recursive: true });
    await rename(this.at(from), this.at(to));
    const written = this.written.get(from);
    this.written.delete(from);
    if (written !== undefined) this.written.set(to, written);
  }

  async exists(path: string): Promise<boolean> {
    return (await this.stat(path)) !== undefined;
  }
}

/** The sync state of a folder, kept in its state folder. */
export function folderStateStore(root: string): StateStore {
  const path = join(root, FOLDER_STATE_DIR, "state.json");
  return {
    load: async (): Promise<SyncState> => {
      try {
        const kept = jsonOf(await readFile(path, "utf8"));
        // A state that cannot be read is no state: the folder starts again.
        return kept === undefined ? emptyState() : parseState(kept);
      } catch (error) {
        if (missing(error)) return emptyState();
        throw error;
      }
    },
    save: (state): Promise<void> =>
      writeWhole(
        path,
        new TextEncoder().encode(JSON.stringify(state, null, 2)),
      ),
  };
}
