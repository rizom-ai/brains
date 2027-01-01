import type { DriveClient } from "./drive-client";
import { sha256Hex } from "./hash";
import { imageFilesOf } from "./images";
import {
  isReadOnlyPath,
  isSyncedType,
  OTHER_BRAIN_MARK,
  type FileFlavor,
  type Placement,
} from "./paths";
import type { Context, LocalFile, Remote } from "./sync-context";
import { isBehindLink, type SyncVault } from "./vault";

/** Why nothing at a symbolic link, or under it, is synced. */
const LINK_REASON =
  "A symbolic link, which is not followed: put the file or the folder itself here.";

/** The type of the files at the vault's root. */
export const NOTE_TYPE = "note";

/** Lists both sides of a sync: the brain's synced files and the vault's. */
export class SyncListing {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  /** Where a path belongs, as the engine places it. */
  private readonly place: (
    path: string,
    types: ReadonlySet<string>,
  ) => Placement;

  constructor(
    vault: SyncVault,
    drive: DriveClient,
    place: (path: string, types: ReadonlySet<string>) => Placement,
  ) {
    this.vault = vault;
    this.drive = drive;
    this.place = place;
  }

  /** Every synced file the brain lists, folder by folder. */
  async listRemote(
    context: Context,
    /** Only these types' folders, when given; every folder otherwise. */
    only?: ReadonlySet<string>,
  ): Promise<Remote> {
    const root = await this.drive.list("");
    const typeFolders = root
      .filter((entry) => entry.folder && !entry.path.startsWith("."))
      .map((entry) => entry.path);
    const types = new Set(typeFolders);
    const files = new Map<string, string>();
    const take = (path: string, etag: string | undefined): void => {
      if (etag !== undefined && this.place(path, types).kind === "synced") {
        files.set(path, etag);
      }
    };
    if (only === undefined || only.has(NOTE_TYPE)) {
      root
        .filter((entry) => !entry.folder)
        .forEach((entry) => take(entry.path, entry.etag));
    }
    const walk = async (folder: string): Promise<void> => {
      for (const entry of await this.drive.list(folder)) {
        const name = entry.path.slice(entry.path.lastIndexOf("/") + 1);
        if (name.startsWith(".")) continue;
        if (entry.folder) await walk(entry.path);
        else take(entry.path, entry.etag);
      }
    };
    for (const type of typeFolders.filter(isSyncedType)) {
      if (only === undefined || isWanted(only, type)) await walk(type);
    }

    context.state.typeFolders = typeFolders;
    context.types = types;
    context.remote = { files, typeFolders };
    // Images known from before count too: a partial listing has not seen them.
    context.imageFiles = imageFilesOf([
      ...Object.keys(context.state.paths),
      ...files.keys(),
    ]);
    return context.remote;
  }

  /**
   * Note the vault's links, and report each one once: only the one on the way
   * to `asked`, when one file is asked about.
   */
  async findLinks(context: Context, asked?: string): Promise<void> {
    const before = new Set(context.links);
    context.links = (await this.vault.links?.()) ?? [];
    const found = context.links.filter(
      (link) =>
        !before.has(link) &&
        (asked === undefined || isBehindLink([link], asked)),
    );
    for (const path of found) {
      const placement = this.place(path, context.types);
      if (placement.kind === "ignored") continue;
      const [first = ""] = path.split("/");
      const placed = placement.kind === "synced" || context.types.has(first);
      context.report[placed ? "issues" : "localOnly"].push({
        path,
        reason: LINK_REASON,
      });
    }
  }

  /** The vault's synced files with their hashes, and the ones the brain has no place for. */
  async scanLocal(context: Context): Promise<Map<string, LocalFile>> {
    await this.findLinks(context);
    const local = new Map<string, LocalFile>();
    for (const path of await this.vault.listFiles()) {
      const placement = this.place(path, context.types);
      if (placement.kind === "ignored") continue;
      if (placement.kind === "local") {
        context.report.localOnly.push({ path, reason: placement.reason });
        continue;
      }
      if (placement.flavor === "image") context.vaultImages.add(path);
      const stat = await this.vault.stat(path);
      // Moved or deleted since it was listed: the next sync sees what became of it.
      if (!stat) {
        context.vanished.add(path);
        continue;
      }
      const known = context.state.paths[path];
      // A file whose size and time are as recorded is the file recorded.
      if (known?.size === stat.size && known.mtime === stat.mtime) {
        local.set(path, {
          flavor: placement.flavor,
          hash: known.hash,
          size: stat.size,
          mtime: stat.mtime,
          bytes: (): Promise<Uint8Array> => this.vault.read(path),
        });
        continue;
      }
      const bytes = await this.vault
        .read(path)
        .catch(async (error: unknown) => {
          // Gone since it was looked at: left for the next sync, as above.
          if (await this.vault.stat(path)) throw error;
          return undefined;
        });
      if (!bytes) {
        context.vanished.add(path);
        continue;
      }
      local.set(path, {
        ...localFile(placement.flavor, stat, bytes),
        hash: await sha256Hex(bytes),
      });
    }
    return local;
  }
}

export function localFile(
  flavor: FileFlavor,
  stat: { size: number; mtime: number },
  bytes: Uint8Array,
): Omit<LocalFile, "hash"> {
  return {
    flavor,
    size: stat.size,
    mtime: stat.mtime,
    bytes: async (): Promise<Uint8Array> => bytes,
  };
}

/**
 * Whether a folder is among those asked for: by its name, or, for a folder
 * of another brain's entries, by the `@` that stands for all of them.
 */
export function isWanted(wanted: ReadonlySet<string>, folder: string): boolean {
  return (
    wanted.has(folder) ||
    (isReadOnlyPath(folder) && wanted.has(OTHER_BRAIN_MARK))
  );
}
