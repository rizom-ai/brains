import {
  chmod,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { stampOf } from "../paths";
import {
  emptyState,
  parseState,
  syncStateSchema,
  type StateStore,
  type SyncState,
} from "../state";
import type { SyncVault } from "../vault";
import { jsonOf, type HttpFetch } from "../drive-client";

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
 * then moved over it, so a reader never sees half of it. A file that was
 * there keeps its permissions; a hard link to it is not kept.
 */
async function writeWhole(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const before = await stat(path).catch((error: unknown) => {
    if (missing(error)) return undefined;
    throw error;
  });
  // Its own name for each write: files are fetched several at a time.
  const temporary = join(dirname(path), `.${randomUUID()}.rizom-brain`);
  await writeFile(temporary, bytes);
  if (before) await chmod(temporary, before.mode & 0o7777);
  await rename(temporary, path);
}

/** Where a link leads, or the path itself when it is no link or not there yet. */
async function followed(path: string): Promise<string> {
  return realpath(path).catch((error: unknown) => {
    if (missing(error)) return path;
    throw error;
  });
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

  /**
   * A vault path on disk. A path that could leave the folder is refused:
   * an empty name, `.` or `..`, or a backslash, which Windows reads as a
   * folder.
   */
  private at(path: string): string {
    const names = path.split("/");
    const at = resolve(this.root, ...names);
    const inside = relative(resolve(this.root), at);
    if (
      names.some(
        (name) =>
          name === "" || name === "." || name === ".." || /[\\\0]/.test(name),
      ) ||
      inside === "" ||
      inside.startsWith(`..${sep}`) ||
      inside === ".."
    ) {
      throw new Error(`${path} is not in the folder`);
    }
    return at;
  }

  /**
   * Every file, following links as the rest of the vault does, so a linked
   * note or folder is compared like any other. A folder is walked once,
   * however many links lead to it.
   */
  async listFiles(): Promise<string[]> {
    // A folder not made yet is an empty vault: the first write makes it.
    if ((await this.statFolder()) === undefined) return [];
    const walked = new Set<string>();
    const walk = async (folder: string): Promise<string[]> => {
      const onDisk = folder === "" ? this.root : this.at(folder);
      const real = await realpath(onDisk);
      if (walked.has(real)) return [];
      walked.add(real);
      const names = (await readdir(onDisk))
        .filter((name) => !name.startsWith("."))
        .sort();
      // One after the other, so a folder reached twice is walked once.
      const found: string[] = [];
      for (const name of names) {
        const path = folder === "" ? name : `${folder}/${name}`;
        const entry = await stat(this.at(path)).catch((error: unknown) => {
          // A link that leads nowhere is not a file of the vault.
          if (missing(error)) return undefined;
          throw error;
        });
        if (entry?.isDirectory()) found.push(...(await walk(path)));
        else if (entry?.isFile()) found.push(path);
      }
      return found;
    };
    return (await walk("")).sort();
  }

  private async statFolder(): Promise<true | undefined> {
    try {
      return (await stat(this.root)).isDirectory() ? true : undefined;
    } catch (error) {
      if (missing(error)) return undefined;
      throw error;
    }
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

  /** Create or replace a file; a linked file is written where the link leads. */
  async write(path: string, bytes: Uint8Array): Promise<void> {
    const target = await followed(this.at(path));
    await writeWhole(target, bytes);
    // Its time set by this vault, so it is not taken for the person's save.
    const at = new Date(this.now());
    await utimes(target, at, at);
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
      // A time ahead of the clock tells nothing of when it was saved.
      const age = this.now() - mtimeMs;
      return age >= 0 && age < BUSY_MS;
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
    // Checked first: the trash takes the same path inside its own folder.
    const from = this.at(path);
    const to = join(
      this.root,
      FOLDER_STATE_DIR,
      "trash",
      stampOf(new Date(this.now())),
      ...path.split("/"),
    );
    await mkdir(dirname(to), { recursive: true });
    try {
      await rename(from, to);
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

const statePath = (root: string): string =>
  join(root, FOLDER_STATE_DIR, "state.json");

/**
 * Whether the folder holds a sync state that cannot be read. The store
 * starts such a folder again; a caller that ties a folder to one brain
 * asks first, since the state is what names that brain.
 */
export async function folderStateUnreadable(root: string): Promise<boolean> {
  try {
    const kept = jsonOf(await readFile(statePath(root), "utf8"));
    return kept === undefined || !syncStateSchema.safeParse(kept).success;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

/** The sync state of a folder, kept in its state folder. */
export function folderStateStore(root: string): StateStore {
  const path = statePath(root);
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

/**
 * A request with the runtime's own `fetch`, for Bun and Node. Throws only
 * when the brain cannot be reached, as the drive client expects.
 */
export const fetchHttp: HttpFetch = async (request) => {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    // Copied into a buffer of its own, the body type `fetch` takes.
    ...(request.body ? { body: new Uint8Array(request.body) } : {}),
  });
  const headers: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });
  return {
    status: response.status,
    headers,
    body: new Uint8Array(await response.arrayBuffer()),
  };
};
