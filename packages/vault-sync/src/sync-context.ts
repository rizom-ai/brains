import type { FileFlavor } from "./paths";
import type { SyncState } from "./state";
import type { SyncReport } from "./sync-report";

export interface Remote {
  /** Every synced file the brain lists, with its version. */
  files: Map<string, string>;
  typeFolders: string[];
}

export interface LocalFile {
  flavor: FileFlavor;
  hash: string;
  size: number;
  mtime: number;
  bytes(): Promise<Uint8Array>;
}

export interface Context {
  state: SyncState;
  report: SyncReport;
  types: ReadonlySet<string>;
  /** The brain's image files by entity id, for links in notes. */
  imageFiles: Map<string, string>;
  /** The vault's files in `image/`. */
  vaultImages: Set<string>;
  /**
   * Files the vault listed and that were gone when they were read: the
   * vault changed while it was read, so this sync judges none of them.
   */
  vanished: Set<string>;
  /**
   * The symbolic links in the vault, which are not followed: no file at one
   * or under it is judged, sent, fetched or deleted.
   */
  links: string[];
  remote?: Remote;
}
