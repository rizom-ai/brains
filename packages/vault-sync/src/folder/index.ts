import {
  chmod,
  mkdir,
  readdir,
  readFile,
  link,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import { lstatSync, watch } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { linkOnPath } from "@brains/utils/linked-path";
import { stampOf } from "../paths";
import {
  emptyState,
  parseState,
  syncStateSchema,
  type StateStore,
  type SyncState,
} from "../state";
import type { SyncVault } from "../vault";
import { jsonOf } from "../drive-client";
import type { HttpFetch } from "../drive-http";

/**
 * The folder's own, at its top: the sync state and the trash. Hidden, so it
 * is never listed or synced.
 */
export const FOLDER_STATE_DIR = ".rizom-brain";

/** How long after the person saved a file it counts as being typed in. */
export const BUSY_MS = 2_000;

/**
 * How long after this vault trashed a file, or moved it away, its being gone is
 * its own: longer than a heard path waits (BUSY_MS and a half second) before
 * it is looked at.
 */
const OWN_REMOVAL_MS = BUSY_MS + 3_000;

/** Whether an error is the file system saying there is nothing at a path. */
function missing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  );
}

/**
 * Stop before a path in the folder is read, written or moved with a symbolic
 * link on the way to it: a link can lead to any file of the person's. The
 * folder itself may be one.
 */
async function refuseLinks(root: string, path: string): Promise<void> {
  const found = await linkOnPath(root, path);
  if (found !== undefined)
    throw new Error(`${found} is a symbolic link, which is not followed`);
}

/**
 * Make a folder inside the root, a level at a time, but never the root
 * itself: a root deleted while it is followed stays deleted, and what needed
 * the folder fails instead.
 */
async function makeFolder(root: string, folder: string): Promise<void> {
  await refuseLinks(root, folder);
  const inside = relative(resolve(root), resolve(folder));
  if (inside === "") return;
  await inside.split(sep).reduce(
    async (made, part) => {
      const next = join(await made, part);
      await mkdir(next).catch((error: unknown) => {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === "EEXIST"
        ))
          throw error;
      });
      return next;
    },
    Promise.resolve(resolve(root)),
  );
}

/**
 * Write a file whole or not at all: into a hidden file beside it first,
 * then moved over it, so a reader never sees half of it. A file that was
 * there keeps its permissions; a hard link to it is not kept. Its folders
 * are made inside the root, never the root itself.
 */
async function writeWhole(
  root: string,
  path: string,
  bytes: Uint8Array,
): Promise<void> {
  await refuseLinks(root, path);
  await makeFolder(root, dirname(path));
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

/**
 * A folder on disk as the sync engine's vault. Paths are `/`-separated from
 * the folder's top. Hidden files and folders (a name starting with `.`) are
 * not the vault's: the folder's own state, an editor's, Git's. Neither is
 * what a symbolic link leads to.
 */
export class FolderVault implements SyncVault {
  private readonly root: string;
  private readonly now: () => number;
  /** The time of each file as this vault last wrote it, so its own writes are not the person's. */
  private readonly written = new Map<string, number>();
  /** Until when each path's being gone is this vault's own doing. */
  private readonly removedUntil = new Map<string, number>();
  /** The time of each file as an editor last said it saved it: not being typed in. */
  private readonly savedAt = new Map<string, number>();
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

  /** Every file. A symbolic link is none, and is not followed. */
  async listFiles(): Promise<string[]> {
    return this.walk((entry) => entry.isFile());
  }

  async links(): Promise<string[]> {
    return this.walk((entry) => entry.isSymbolicLink());
  }

  /** What is wanted in the folder and every folder in it, hidden ones aside. */
  private async walk(wanted: (entry: Dirent) => boolean): Promise<string[]> {
    // A folder not made yet is an empty vault: the first write makes it.
    if ((await this.statFolder()) === undefined) return [];
    const inFolder = async (folder: string): Promise<string[]> => {
      const entries = await readdir(
        folder === "" ? this.root : this.at(folder),
        { withFileTypes: true },
      );
      const found = await Promise.all(
        entries
          .filter(({ name }) => !name.startsWith("."))
          .map(async (entry) => {
            const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
            if (entry.isDirectory()) return inFolder(path);
            return wanted(entry) ? [path] : [];
          }),
      );
      return found.flat();
    };
    return (await inFolder("")).sort();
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
      const at = this.at(path);
      if (await linkOnPath(this.root, at)) return undefined;
      const found = await stat(at);
      return found.isFile()
        ? { size: found.size, mtime: found.mtimeMs }
        : undefined;
    } catch (error) {
      if (missing(error)) return undefined;
      throw error;
    }
  }

  async read(path: string): Promise<Uint8Array> {
    const at = this.at(path);
    await refuseLinks(this.root, at);
    return new Uint8Array(await readFile(at));
  }

  async write(path: string, bytes: Uint8Array): Promise<void> {
    const target = this.at(path);
    await writeWhole(this.root, target, bytes);
    // Its time set by this vault, so it is not taken for the person's save.
    const at = new Date(this.now());
    await utimes(target, at, at);
    this.written.set(path, (await stat(target)).mtimeMs);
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
      const { mtimeMs } = lstatSync(this.at(path));
      if (this.written.get(path) === mtimeMs) return false;
      if (this.savedAt.get(path) === mtimeMs) return false;
      // Within two seconds either way: a file's time is finer than the
      // clock's milliseconds, so one saved just now can be a little ahead.
      // One far ahead of the clock tells nothing of when it was saved.
      return Math.abs(this.now() - mtimeMs) < BUSY_MS;
    } catch (error) {
      if (missing(error)) return false;
      throw error;
    }
  }

  private removing(path: string): void {
    this.removedUntil.set(path, this.now() + OWN_REMOVAL_MS);
  }

  /** Whether a path gone a moment ago was trashed or moved away by this vault, not the person. */
  isOwnRemoval(path: string): boolean {
    const until = this.removedUntil.get(path);
    if (until === undefined) return false;
    if (until >= this.now()) return true;
    this.removedUntil.delete(path);
    return false;
  }

  /** An editor saved this file: as it is now, it is not being typed in. */
  settled(path: string): void {
    // Saved: its changes are on disk, not held in the editor any more.
    this.unsaved = new Set([...this.unsaved].filter((held) => held !== path));
    try {
      this.savedAt.set(path, lstatSync(this.at(path)).mtimeMs);
    } catch (error) {
      if (!missing(error)) throw error;
    }
  }

  /** Whether an editor holds unsaved changes for the file. */
  holdsUnsaved(path: string): boolean {
    return this.unsaved.has(path);
  }

  /** The files an editor holds unsaved changes for, replacing what it said before. */
  setUnsaved(paths: readonly string[]): void {
    this.unsaved = new Set(paths);
  }

  /** Into the folder's own trash, under the time it was deleted. */
  async trash(path: string): Promise<void> {
    // Checked first: the trash takes the same path inside its own folder.
    const from = this.at(path);
    await refuseLinks(this.root, from);
    // Marked before and after: a watcher may tell of it while it happens.
    this.removing(path);
    const to = join(
      this.root,
      FOLDER_STATE_DIR,
      "trash",
      stampOf(new Date(this.now())),
      ...path.split("/"),
    );
    await makeFolder(this.root, dirname(to));
    try {
      await rename(from, to);
    } catch (error) {
      if (!missing(error)) throw error;
    }
    this.removing(path);
    this.written.delete(path);
  }

  /** Move a file, making its folders. Links to it are the editor's to update. */
  async rename(from: string, to: string): Promise<void> {
    await refuseLinks(this.root, this.at(from));
    await refuseLinks(this.root, this.at(to));
    await makeFolder(this.root, dirname(this.at(to)));
    this.removing(from);
    await rename(this.at(from), this.at(to));
    const written = this.written.get(from);
    this.written.delete(from);
    if (written !== undefined) this.written.set(to, written);
    this.removing(from);
  }

  async exists(path: string): Promise<boolean> {
    return (
      (await linkOnPath(this.root, this.at(path))) !== undefined ||
      (await this.stat(path)) !== undefined
    );
  }

  /** Whether a folder is at a path. */
  async isFolder(path: string): Promise<boolean> {
    try {
      const at = this.at(path);
      if (await linkOnPath(this.root, at)) return false;
      return (await stat(at)).isDirectory();
    } catch (error) {
      if (missing(error)) return false;
      throw error;
    }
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
        root,
        path,
        new TextEncoder().encode(JSON.stringify(state, null, 2)),
      ),
  };
}

/**
 * Requests with the runtime's own `fetch`, for Bun and Node, each stopped
 * when `signal` is: a held ask for changes then ends at once instead of
 * keeping the process waiting. Throws only when the brain cannot be reached
 * or the request was stopped, as the drive client expects.
 */
export function abortableFetch(signal?: AbortSignal): HttpFetch {
  return async (request) => {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      // Copied into a buffer of its own, the body type `fetch` takes.
      ...(request.body ? { body: new Uint8Array(request.body) } : {}),
      ...(signal ? { signal } : {}),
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
}

/** Requests with the runtime's own `fetch`, never stopped from outside. */
export const fetchHttp: HttpFetch = abortableFetch();

/** A folder being watched, until it is closed. */
export interface FolderWatch {
  close(): void;
}

/**
 * Tell of every path in a folder that was saved, made, moved or deleted, as
 * the vault names it, and of the folder itself changing (deleted or moved),
 * when the watch can no longer name a path in it. Hidden paths are not told
 * of, nor is anything behind a link.
 */
export function watchFolder(
  root: string,
  on: { onPath(path: string): void; onRoot(): void },
): FolderWatch {
  const watcher = watch(root, { recursive: true }, (_event, name) => {
    // No name: the folder itself was deleted or moved.
    if (typeof name !== "string" || name === "") {
      on.onRoot();
      return;
    }
    const path = name.split(sep).join("/");
    if (path.split("/").some((part) => part.startsWith("."))) return;
    on.onPath(path);
  });
  // A watch that fails (the folder gone under it) is the folder changing too.
  watcher.on("error", () => on.onRoot());
  return { close: (): void => watcher.close() };
}

/** Whether a process with this id is running. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Another person's process is running too; only "no such process" is gone.
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}

/** What a file system says when it makes no hard links: FAT, exFAT, many shares. */
const NO_LINKS: ReadonlySet<string> = new Set([
  "EPERM",
  "ENOTSUP",
  "EOPNOTSUPP",
  "ENOSYS",
  "EXDEV",
]);

/** The folders this process holds. */
const heldHere = new Set<string>();

/** Takers of a folder in this process, one after another: of two at once, the
 *  second could read this process's id in the lock the first has just made
 *  and not yet heard of, and take it for one left behind. */
const takingHere = new Map<string, Promise<unknown>>();

const holderIn = async (path: string): Promise<number | undefined> => {
  const text = await readFile(path, "utf8").catch((error: unknown) => {
    if (missing(error)) return "";
    throw error;
  });
  const pid = Number.parseInt(text, 10);
  return Number.isInteger(pid) ? pid : undefined;
};

/**
 * Hold a folder for one sync at a time: two at once would each keep their
 * own record of it. A lock left by a process that is gone is taken over, and
 * so is one with this process's id that this process does not hold, as after
 * a restart in a container, where the id comes round again.
 */
export async function lockFolder(
  root: string,
  /** How a file is linked; the file system's, unless a test stands in. */
  options: { link?: (existing: string, made: string) => Promise<void> } = {},
): Promise<{ release(): Promise<void> } | { heldBy: number }> {
  const key = resolve(root);
  const before = takingHere.get(key) ?? Promise.resolve();
  const turn = before.then(
    () => takeFolder(root, options),
    () => takeFolder(root, options),
  );
  takingHere.set(key, turn);
  try {
    return await turn;
  } finally {
    if (takingHere.get(key) === turn) takingHere.delete(key);
  }
}

async function takeFolder(
  root: string,
  options: { link?: (existing: string, made: string) => Promise<void> },
): Promise<{ release(): Promise<void> } | { heldBy: number }> {
  const linkFile = options.link ?? link;
  const key = resolve(root);
  const path = join(root, FOLDER_STATE_DIR, "lock");
  await refuseLinks(root, path);
  await mkdir(dirname(path), { recursive: true });
  /** Made whole with this process's id in it, or not at all. */
  const take = async (): Promise<boolean> => {
    const temporary = join(dirname(path), `lock.${randomUUID()}`);
    await writeFile(temporary, `${process.pid}\n`);
    try {
      await linkFile(temporary, path);
      return true;
    } catch (error) {
      const code =
        error instanceof Error && "code" in error ? error.code : undefined;
      if (code === "EEXIST") return false;
      if (!NO_LINKS.has(String(code))) throw error;
      // A drive with no hard links: made with its id in one write instead.
      try {
        await writeFile(path, `${process.pid}\n`, { flag: "wx" });
        return true;
      } catch (made) {
        if (made instanceof Error && "code" in made && made.code === "EEXIST") {
          return false;
        }
        throw made;
      }
    } finally {
      await rm(temporary, { force: true });
    }
  };
  const held = (): { release(): Promise<void> } => {
    heldHere.add(key);
    return {
      release: async (): Promise<void> => {
        heldHere.delete(key);
        await rm(path, { force: true });
      },
    };
  };
  const live = (pid: number): boolean =>
    pid === process.pid ? heldHere.has(key) : alive(pid);

  if (await take()) return held();
  const holder = await holderIn(path);
  if (holder !== undefined && live(holder)) return { heldBy: holder };
  // Moved aside first, so of two taking it over only one finds it.
  const aside = `${path}.${randomUUID()}`;
  try {
    await rename(path, aside);
  } catch (error) {
    if (!missing(error)) throw error;
  }
  const moved = await holderIn(aside);
  if (moved !== undefined && moved !== holder) {
    // Another taker's fresh lock was moved: it goes back, unless a lock is
    // there again already.
    await linkFile(aside, path).catch(async (error: unknown) => {
      const code =
        error instanceof Error && "code" in error ? error.code : undefined;
      if (!NO_LINKS.has(String(code))) return;
      await writeFile(path, `${moved}\n`, { flag: "wx" }).catch(
        () => undefined,
      );
    });
    await rm(aside, { force: true });
    return { heldBy: moved };
  }
  await rm(aside, { force: true });
  if (await take()) return held();
  const taker = await holderIn(path);
  return { heldBy: taker ?? 0 };
}
