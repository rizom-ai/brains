import {
  DOCUMENT_EXTENSIONS,
  IMAGE_EXTENSIONS,
} from "@brains/entity-placement";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { posix } from "path";
import {
  isKeptPath,
  KEPT_CAP_BYTES,
  memoryKeptStore,
  type KeptStore,
} from "./dav-kept";

const ENTITY_EXTENSIONS = new Set([
  ".md",
  ".yaml",
  ...IMAGE_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
]);

export const SCRATCH_IDLE_MS: number = 10 * 60 * 1000;
export const SCRATCH_CAP_BYTES: number = 16 * 1024 * 1024;

export interface ScratchFile {
  /** Path below the drive's root, one name per segment. */
  segments: string[];
  bytes: Uint8Array<ArrayBuffer>;
  modified: Date;
}

interface StoredScratchFile extends ScratchFile {
  touched: number;
}

export type KeptFoldersState = "unopened" | "opening" | "open";

/**
 * Whether one person's kept folders are in memory. A read or a write that
 * failed leaves them unopened, so the next request reads what is stored and
 * not what was never written.
 */
export const keptFoldersMachine: StateMachine<
  KeptFoldersState,
  "open" | "opened" | "readFailed" | "writeFailed"
> = defineStateMachine({
  name: "kept drive folders",
  initial: ["unopened"],
  states: ["unopened", "opening", "open"],
  steps: {
    open: { from: ["unopened"], to: "opening" },
    opened: { from: ["opening"], to: "open" },
    readFailed: { from: ["opening"], to: "unopened" },
    /** While opening, the read runs again after the write instead. */
    writeFailed: { from: ["open"], to: "unopened" },
  },
});

/** One person's kept folders: how far they are, and what waits for them. */
interface KeptFolders {
  state: KeptFoldersState;
  /** Settles when the read that opens them has ended. */
  ready: Promise<void>;
  /** How many changes were made, to notice one made during a read. */
  changes: number;
}

/** What every request's view of the store has in common. */
interface ScratchMemory {
  files: Map<string, Map<string, StoredScratchFile>>;
  /** Folders a person made and has not saved into yet, by path, with their last use. */
  folders: Map<string, Map<string, number>>;
  kept: Map<string, KeptFolders>;
  /** Each person's reads and writes of the kept store, in order. */
  queue: KeyedSerialQueue;
}

/** A kept path never goes idle; anything else does. */
const idle = (key: string, touched: number, now: number): boolean =>
  !isKeptPath(key.split("/")) && now - touched >= SCRATCH_IDLE_MS;

/**
 * Whether a name is an editor's own file rather than an entity's: a dot
 * file, or anything that does not end in an extension entities are stored
 * under. Swap files, backups (`note.md~`), atomic-save temporaries
 * (`note.md.tmp`, `.goutputstream-XXXX`), lock files and macOS `._` twins
 * all land here.
 */
export function isScratchName(name: string): boolean {
  return (
    name.startsWith(".") ||
    !ENTITY_EXTENSIONS.has(posix.extname(name).toLowerCase())
  );
}

/**
 * The files editors write around a save, kept per person in memory. They are
 * never entities: nobody else sees them, they are gone ten minutes after
 * their last use and on restart, and one person holds 16 MiB at most.
 */
export class ScratchStore {
  private readonly memory: ScratchMemory;
  private readonly files: ScratchMemory["files"];
  private readonly folders: ScratchMemory["folders"];
  private readonly now: () => number;
  private readonly kept: KeptStore;
  /** What this view wrote to the kept store. */
  private readonly writes: Array<Promise<void>> = [];

  constructor(
    now: () => number = Date.now,
    kept: KeptStore = memoryKeptStore(),
    memory: ScratchMemory = {
      files: new Map(),
      folders: new Map(),
      kept: new Map(),
      queue: new KeyedSerialQueue(),
    },
  ) {
    this.now = now;
    this.kept = kept;
    this.memory = memory;
    this.files = memory.files;
    this.folders = memory.folders;
  }

  /** The same files, for one request: it settles what that request wrote. */
  forRequest(): ScratchStore {
    return new ScratchStore(this.now, this.kept, this.memory);
  }

  /**
   * Bring a person's kept folders into memory, once. Every request of
   * theirs waits for it, so a kept file is there before it is asked for.
   */
  open(userId: string): Promise<void> {
    const kept = this.keptOf(userId);
    const opening = keptFoldersMachine.next(kept.state, "open");
    if (opening === undefined) return kept.ready;
    kept.state = opening;
    kept.ready = this.load(userId, kept).then(
      () => {
        kept.state = keptFoldersMachine.take(kept.state, "opened");
      },
      (error: unknown) => {
        kept.state = keptFoldersMachine.take(kept.state, "readFailed");
        throw error;
      },
    );
    return kept.ready;
  }

  /** Read them until no change was made during the read. */
  private async load(userId: string, kept: KeptFolders): Promise<void> {
    const changes = kept.changes;
    const entries = await this.memory.queue.run(userId, () =>
      this.kept.load(userId),
    );
    if (kept.changes !== changes) return this.load(userId, kept);
    const files = this.filesOf(userId);
    const folders = this.foldersOf(userId);
    [files, folders].forEach((held) =>
      [...held.keys()]
        .filter((key) => isKeptPath(key.split("/")))
        .forEach((key) => held.delete(key)),
    );
    entries.forEach(({ path, bytes, modified }) => {
      if (bytes === undefined) {
        folders.set(path, modified);
      } else {
        files.set(path, {
          segments: path.split("/"),
          bytes,
          modified: new Date(modified),
          touched: modified,
        });
      }
    });
  }

  /**
   * Wait until every change this view made to a kept folder is stored.
   * Fails when one of them was not.
   */
  async settle(): Promise<void> {
    await Promise.all(this.writes);
  }

  private persist(userId: string, write: () => Promise<void>): void {
    const kept = this.keptOf(userId);
    kept.changes += 1;
    const written = this.memory.queue.run(userId, write);
    this.writes.push(written);
    // The view that made the change hears of the failure when it settles.
    written.catch(() => {
      kept.state =
        keptFoldersMachine.next(kept.state, "writeFailed") ?? kept.state;
    });
  }

  private keptOf(userId: string): KeptFolders {
    const kept = this.memory.kept.get(userId) ?? {
      state: "unopened",
      ready: Promise.resolve(),
      changes: 0,
    };
    this.memory.kept.set(userId, kept);
    return kept;
  }

  get(userId: string, segments: string[]): ScratchFile | undefined {
    const file = this.live(userId).get(segments.join("/"));
    if (file) file.touched = this.now();
    return file;
  }

  /** A folder's own temporary files, by name. */
  list(userId: string, folder: string[]): ScratchFile[] {
    return [...this.live(userId).values()]
      .filter(
        (file) =>
          file.segments.length === folder.length + 1 &&
          folder.every((segment, index) => file.segments[index] === segment),
      )
      .sort((left, right) =>
        left.segments.join("/") < right.segments.join("/") ? -1 : 1,
      );
  }

  put(
    userId: string,
    segments: string[],
    bytes: Uint8Array<ArrayBuffer>,
  ): "created" | "replaced" | "full" {
    const files = this.live(userId);
    const key = segments.join("/");
    const replaced = files.get(key);
    // Kept folders and temporary files each have their own room.
    const kept = isKeptPath(segments);
    const held = [...files.values()]
      .filter((file) => isKeptPath(file.segments) === kept)
      .reduce((total, file) => total + file.bytes.byteLength, 0);
    if (
      held - (replaced?.bytes.byteLength ?? 0) + bytes.byteLength >
      (kept ? KEPT_CAP_BYTES : SCRATCH_CAP_BYTES)
    ) {
      return "full";
    }
    const now = this.now();
    files.set(key, { segments, bytes, modified: new Date(now), touched: now });
    this.files.set(userId, files);
    if (kept) {
      // A kept file's folders are kept with it: they are how it is found
      // again after a restart.
      segments
        .slice(0, -1)
        .forEach((_, index) =>
          this.makeFolder(userId, segments.slice(0, index + 1)),
        );
      this.persist(userId, () =>
        this.kept.put(userId, { path: key, bytes, modified: now }),
      );
    }
    return replaced ? "replaced" : "created";
  }

  delete(userId: string, segments: string[]): boolean {
    const key = segments.join("/");
    const deleted = this.live(userId).delete(key);
    if (deleted && isKeptPath(segments)) {
      this.persist(userId, () => this.kept.remove(userId, [key]));
    }
    return deleted;
  }

  /** Whether a person has made a folder here that holds nothing real yet. */
  hasFolder(userId: string, segments: string[]): boolean {
    const folders = this.liveFolders(userId);
    const key = segments.join("/");
    if (!folders.has(key)) return false;
    folders.set(key, this.now());
    return true;
  }

  /** The names of the folders a person made directly inside another. */
  listFolders(userId: string, parent: string[]): string[] {
    const prefix = parent.length > 0 ? `${parent.join("/")}/` : "";
    return [...this.liveFolders(userId).keys()]
      .filter(
        (key) =>
          key.startsWith(prefix) && !key.slice(prefix.length).includes("/"),
      )
      .map((key) => key.slice(prefix.length))
      .sort();
  }

  makeFolder(userId: string, segments: string[]): void {
    const folders = this.liveFolders(userId);
    const key = segments.join("/");
    const known = folders.has(key);
    const now = this.now();
    folders.set(key, now);
    this.folders.set(userId, folders);
    if (!known && isKeptPath(segments)) {
      this.persist(userId, () =>
        this.kept.put(userId, { path: key, modified: now }),
      );
    }
  }

  /** Drop a folder a person made, with everything temporary inside it. */
  removeFolder(userId: string, segments: string[]): boolean {
    const key = segments.join("/");
    const inside = (candidate: string): boolean =>
      candidate === key || candidate.startsWith(`${key}/`);
    const folders = this.liveFolders(userId);
    if (!folders.has(key)) return false;
    const files = this.live(userId);
    const gone = [...folders.keys(), ...files.keys()].filter(inside);
    gone.forEach((name) => {
      folders.delete(name);
      files.delete(name);
    });
    if (isKeptPath(segments)) {
      this.persist(userId, () => this.kept.remove(userId, gone));
    }
    return true;
  }

  /**
   * A folder that now holds an entity is real: it and the folders above it
   * stop being the person's own.
   */
  forgetFolders(userId: string, segments: string[]): void {
    const folders = this.liveFolders(userId);
    segments.forEach((_, index) =>
      folders.delete(segments.slice(0, index + 1).join("/")),
    );
  }

  /** Move a temporary file to another temporary name. */
  rename(
    userId: string,
    from: string[],
    to: string[],
  ): "created" | "replaced" | "missing" {
    const file = this.get(userId, from);
    if (!file) return "missing";
    const outcome = this.put(userId, to, file.bytes);
    if (outcome === "full") return "missing";
    this.delete(userId, from);
    return outcome;
  }

  private foldersOf(userId: string): Map<string, number> {
    const folders = this.folders.get(userId) ?? new Map<string, number>();
    this.folders.set(userId, folders);
    return folders;
  }

  private filesOf(userId: string): Map<string, StoredScratchFile> {
    const files =
      this.files.get(userId) ?? new Map<string, StoredScratchFile>();
    this.files.set(userId, files);
    return files;
  }

  private liveFolders(userId: string): Map<string, number> {
    const folders = this.folders.get(userId) ?? new Map<string, number>();
    const now = this.now();
    [...folders].forEach(([key, touched]) => {
      if (idle(key, touched, now)) folders.delete(key);
    });
    if (folders.size === 0) this.folders.delete(userId);
    return folders;
  }

  /** A person's files that are still in use; idle ones are dropped here. */
  private live(userId: string): Map<string, StoredScratchFile> {
    const files =
      this.files.get(userId) ?? new Map<string, StoredScratchFile>();
    const now = this.now();
    [...files].forEach(([key, file]) => {
      if (idle(key, file.touched, now)) files.delete(key);
    });
    if (files.size === 0) this.files.delete(userId);
    return files;
  }
}
