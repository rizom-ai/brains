import { getErrorMessage } from "@brains/utils/error";
import {
  DriveAuthError,
  DriveOfflineError,
  DriveUnavailableError,
} from "./drive-errors";
import type { DriveClient } from "./drive-client";
import type { GeneratedFiles } from "./generated";
import { bytesOf, sha256Hex } from "./hash";
import { isSyncedType } from "./paths";
import type { SyncState } from "./state";
import type { Context } from "./sync-context";
import type { SyncVault } from "./vault";

/** Writes the editor's files for the brain's types into the vault. */
export class VaultFilesWriter {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  private readonly generated: GeneratedFiles | undefined;

  constructor(
    vault: SyncVault,
    drive: DriveClient,
    generated: GeneratedFiles | undefined,
  ) {
    this.vault = vault;
    this.drive = drive;
    this.generated = generated;
  }

  /**
   * The editor's files for the brain's types. The brain's are kept as it
   * writes them; a person's is written only where missing, and is theirs
   * from then on. A file being typed in is left for the next sync.
   */
  async writeVaultFiles(context: Context): Promise<void> {
    const { state } = context;
    const generated = this.generated;
    if (generated === undefined) return;
    try {
      const shapes = await this.drive.vaultShapes();
      if (shapes === undefined) return;
      // Kept before anything is written, so a step that fails is tried again.
      state.generatedSetUp ??= Object.keys(state.generated).length > 0;
      const files = generated.files(
        shapes.filter((shape) => isSyncedType(shape.entityType)),
      );
      for (const file of files) {
        if (this.vault.isBusy(file.path)) continue;
        const bytes = bytesOf(file.content);
        const hash = await sha256Hex(bytes);
        if (await this.vault.exists(file.path)) {
          const current = await sha256Hex(await this.vault.read(file.path));
          if (current === hash) {
            state.generated[file.path] = hash;
            continue;
          }
          // A person's file is theirs once they change it. One still as the
          // engine wrote it follows the brain, so it gains new types.
          if (
            file.owner === "person" &&
            state.generated[file.path] !== current
          ) {
            continue;
          }
        }
        await this.vault.write(file.path, bytes);
        state.generated[file.path] = hash;
      }
      await this.removeRetiredVaultFiles(
        generated,
        state,
        new Set(files.map((file) => file.path)),
      );
      if (Object.keys(state.generated).length > 0) {
        await generated.written?.(!state.generatedSetUp);
        state.generatedSetUp = true;
      }
    } catch (error) {
      if (
        error instanceof DriveOfflineError ||
        error instanceof DriveUnavailableError ||
        error instanceof DriveAuthError
      ) {
        throw error;
      }
      // These files are a convenience: notes sync without them.
      context.report.issues.push({
        path: generated.folder,
        reason: `The files for the brain's types could not be written: ${getErrorMessage(error)}`,
      });
    }
  }

  /**
   * Files the engine wrote for a type the brain no longer has: the brain's
   * go, and a person's goes when they never changed it.
   */
  private async removeRetiredVaultFiles(
    generated: GeneratedFiles,
    state: SyncState,
    wanted: ReadonlySet<string>,
  ): Promise<void> {
    for (const [path, written] of Object.entries(state.generated)) {
      if (wanted.has(path)) continue;
      if (await this.vault.exists(path)) {
        const untouched =
          (await sha256Hex(await this.vault.read(path))) === written;
        if (generated.ownerOf(path) === "brain" || untouched) {
          await this.vault.trash(path);
        }
      }
      delete state.generated[path];
    }
  }
}
