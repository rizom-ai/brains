import type { DriveClient, PutOptions } from "./drive-client";
import { bytesOf, sameBytes, sha256Hex, textOf } from "./hash";
import { imagesDown, imagesUp, stemOf } from "./images";
import { IMAGE_FOLDER, conflictCopyPath, extensionOf } from "./paths";
import type { StateStore, SyncState } from "./state";
import type { Context, LocalFile } from "./sync-context";
import type { SyncVault } from "./vault";

/**
 * Moves one file's version between the vault and the brain: fetching the
 * brain's, sending the vault's, deleting an entry, and setting aside a
 * version that lost.
 */
export class FileTransfer {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  private readonly store: StateStore;
  private readonly now: () => Date;

  constructor(
    vault: SyncVault,
    drive: DriveClient,
    store: StateStore,
    now: () => Date,
  ) {
    this.vault = vault;
    this.drive = drive;
    this.store = store;
    this.now = now;
  }

  /**
   * Where a version that lost is copied to: named by the file and the
   * moment, and numbered when a copy of that name is already there, so no
   * copy is written over another.
   */
  private async freeCopyPath(path: string): Promise<string> {
    const first = conflictCopyPath(path, this.now());
    const extension = extensionOf(first);
    const stem = first.slice(0, first.length - extension.length);
    const names = [
      first,
      ...Array.from(
        { length: 98 },
        (_, index) => `${stem} (${index + 2})${extension}`,
      ),
    ];
    for (const name of names) {
      if (!(await this.vault.exists(name))) return name;
    }
    return first;
  }

  /**
   * Copy a version that lost to Conflicts and take the brain's in its
   * place. False when the brain's was not taken: the person typed on
   * meanwhile, so the file is theirs, the copy is of text they have since
   * moved on from, and the next sync makes the conflict of what they typed.
   */
  async setAside(
    context: Context,
    path: string,
    local: LocalFile,
    conflictId: string | undefined,
  ): Promise<string | undefined> {
    const copy = await this.freeCopyPath(path);
    await this.vault.write(copy, await local.bytes());
    if (await this.download(context, path, local)) {
      keepOpen(context.state, {
        path,
        copy,
        ...(conflictId !== undefined && { conflictId }),
      });
      return copy;
    }
    await this.vault.trash(copy);
    if (conflictId !== undefined) context.state.settled.push(conflictId);
    return undefined;
  }

  /** Whether the brain's bytes are the vault's file, as the vault shows notes. */
  async sameAsVault(
    context: Context,
    file: LocalFile,
    stored: Uint8Array,
  ): Promise<boolean> {
    const local = await file.bytes();
    if (sameBytes(local, stored)) return true;
    if (file.flavor !== "text") return false;
    return textOf(local) === imagesDown(textOf(stored), context.imageFiles);
  }

  /** A file in both places that was never synced: the same, or a collision. */
  async meetNew(
    context: Context,
    path: string,
    file: LocalFile,
    etag: string,
  ): Promise<void> {
    const stored = await this.drive.get(path);
    if (stored && (await this.sameAsVault(context, file, stored.bytes))) {
      await this.record(context, path, stored.etag ?? etag, file);
      return;
    }
    // Two files made apart under one name: the brain's stays, this one is
    // kept as a conflict.
    await this.upload(context, path, file, { ifAbsent: true });
  }

  async record(
    context: Context,
    path: string,
    etag: string,
    file: { hash: string; size: number; mtime: number },
  ): Promise<void> {
    context.state.paths[path] = {
      etag,
      hash: file.hash,
      size: file.size,
      mtime: file.mtime,
    };
    await this.store.save(context.state);
  }

  /** Write the brain's version into the vault; a note the person changed meanwhile is left. */
  async download(
    context: Context,
    path: string,
    current: LocalFile | undefined,
  ): Promise<boolean> {
    const stored = await this.drive.get(path);
    if (!stored) {
      delete context.state.paths[path];
      return false;
    }
    const etag = stored.etag ?? context.remote?.files.get(path);
    if (etag === undefined) return false;
    const flavor = extensionOf(path) === ".md" ? "text" : "binary";
    const bytes =
      flavor === "text"
        ? bytesOf(imagesDown(textOf(stored.bytes), context.imageFiles))
        : stored.bytes;
    if (current && flavor === "text") {
      const written = await this.vault.replaceText(
        path,
        textOf(await current.bytes()),
        textOf(bytes),
      );
      if (!written) return false;
    } else {
      await this.vault.write(path, bytes);
    }
    await this.settle(context, path, etag, bytes);
    context.report.downloaded.push(path);
    return true;
  }

  /**
   * Record that the vault and the brain agree on `kept`. The file's size and
   * time are kept only while it still holds those bytes: a file changed
   * meanwhile, by a save during the upload, is hashed again by the next
   * sync, which then sees the change.
   */
  private async settle(
    context: Context,
    path: string,
    etag: string,
    kept: Uint8Array,
  ): Promise<void> {
    const hash = await sha256Hex(kept);
    const stat = await this.vault.stat(path);
    const unchanged =
      stat !== undefined &&
      (await sha256Hex(await this.vault.read(path))) === hash;
    context.state.paths[path] = unchanged
      ? { etag, hash, size: stat.size, mtime: stat.mtime }
      : { etag, hash };
    // The file is in both places: whatever delete was marked for it is over.
    context.state.deletes = context.state.deletes.filter(
      (marked) => marked !== path,
    );
    await this.store.save(context.state);
  }

  async loadVaultImages(context: Context): Promise<void> {
    context.vaultImages = new Set(
      (await this.vault.listFiles()).filter((name) =>
        name.startsWith(`${IMAGE_FOLDER}/`),
      ),
    );
  }

  /**
   * Make sure the brain holds an image a note embeds, before the note goes
   * up. Why the brain did not take it, when it did not.
   */
  private async ensureImage(
    context: Context,
    path: string,
  ): Promise<string | undefined> {
    if (context.state.paths[path] || context.remote?.files.has(path)) {
      return undefined;
    }
    if (!(await this.vault.exists(path))) return "It is not in the vault.";
    const bytes = await this.vault.read(path);
    const result = await this.drive.put(path, bytes, { ifAbsent: true });
    if ((result.status === 201 || result.status === 204) && result.etag) {
      await this.settle(context, path, result.etag, bytes);
      context.imageFiles.set(stemOf(path), path);
      context.report.uploaded.push(path);
      return undefined;
    }
    return result.message || `The brain refused it (${result.status}).`;
  }

  /** Send a file to the brain, and settle the vault with what the brain kept. */
  async upload(
    context: Context,
    path: string,
    file: LocalFile,
    mode: Pick<PutOptions, "ifMatch" | "ifAbsent">,
  ): Promise<void> {
    const local = await file.bytes();
    let send = local;
    if (file.flavor === "text") {
      const first = imagesUp(textOf(local), context.vaultImages);
      const refused = new Map<string, string>();
      for (const image of first.images) {
        const reason = await this.ensureImage(context, image);
        if (reason !== undefined) refused.set(image, reason);
      }
      // An image the brain did not take keeps its embed: a reference to an
      // image the brain does not hold would show nothing anywhere.
      const held = new Set(
        [...context.vaultImages].filter((image) => !refused.has(image)),
      );
      const up = imagesUp(textOf(local), held);
      const refusedNames = new Set(
        [...refused.keys()].flatMap((image) => [
          image,
          image.slice(IMAGE_FOLDER.length + 1),
        ]),
      );
      const outside = up.outside.filter((name) => !refusedNames.has(name));
      for (const [image, reason] of refused) {
        context.report.issues.push({
          path,
          reason: `The brain did not take ${image}, so the note keeps its embed: ${reason}`,
        });
      }
      if (outside.length > 0) {
        context.report.issues.push({
          path,
          reason: `The brain cannot show images from outside image/: ${outside.join(", ")}`,
        });
      }
      send = bytesOf(up.text);
    }
    const result = await this.drive.put(path, send, {
      ...mode,
      keepAsConflict: true,
    });
    if (result.status === 201 || result.status === 204) {
      if (result.stored === "conflict" || result.conflictId !== undefined) {
        await this.giveWay(context, path, local, result.conflictId ?? true);
        return;
      }
      const etag = result.etag;
      if (etag === undefined) return;
      let kept = local;
      if (file.flavor === "text" && result.stored === "other-form") {
        // The brain stores it in its own form: the vault shows that form,
        // unless the person changed the file meanwhile.
        const stored = await this.drive.get(path);
        if (stored) {
          const shown = imagesDown(textOf(stored.bytes), context.imageFiles);
          if (await this.vault.replaceText(path, textOf(local), shown)) {
            kept = bytesOf(shown);
          }
        }
      }
      await this.settle(context, path, etag, kept);
      context.report.uploaded.push(path);
      return;
    }
    if (result.status === 412) {
      // Lost, and nothing in the brain keeps it: the vault keeps the copy.
      await this.giveWay(context, path, local, false);
      return;
    }
    const reason =
      result.message || `The brain refused the file (${result.status}).`;
    if (mode.ifAbsent && !context.state.paths[path]) {
      context.report.localOnly.push({ path, reason });
    } else {
      context.report.issues.push({ path, reason });
    }
  }

  /**
   * A version lost: copy it to Conflicts, and take the brain's in its place.
   * `kept` says whether the brain's Inbox keeps it too, and as which conflict
   * when the brain named one.
   */
  private async giveWay(
    context: Context,
    path: string,
    local: Uint8Array,
    kept: string | boolean,
  ): Promise<void> {
    const inInbox = kept !== false;
    const current: LocalFile = {
      flavor: extensionOf(path) === ".md" ? "text" : "file",
      hash: await sha256Hex(local),
      size: local.byteLength,
      mtime: 0,
      bytes: async (): Promise<Uint8Array> => local,
    };
    const copy = await this.setAside(
      context,
      path,
      current,
      typeof kept === "string" ? kept : undefined,
    );
    if (copy !== undefined) {
      context.report.notices.push({ kind: "conflict", path, copy, inInbox });
    }
  }

  /** Delete an entry the person deleted, only as the version they last saw. */
  async deleteInBrain(context: Context, path: string): Promise<void> {
    const known = context.state.paths[path];
    const forget = (): void => {
      context.state.deletes = context.state.deletes.filter(
        (marked) => marked !== path,
      );
    };
    if (!known) {
      forget();
      return;
    }
    const status = await this.drive.delete(path, known.etag);
    if (status >= 500) {
      // Not a refusal: the delete is tried again at the next sync.
      context.report.issues.push({
        path,
        reason: `The brain could not delete this entry yet (${status}); it is tried again.`,
      });
      return;
    }
    forget();
    if (status === 204 || status === 200 || status === 404) {
      delete context.state.paths[path];
      await this.store.save(context.state);
      context.report.deletedInBrain.push(path);
      return;
    }
    // Changed since, or refused: the entry comes back into the vault.
    if (status !== 412) {
      context.report.issues.push({
        path,
        reason: `The brain kept this entry (${status}); it is back in the vault.`,
      });
    }
    await this.download(context, path, undefined);
  }
}

/** Record a conflict as waiting for the person; a copy is recorded once. */
function keepOpen(
  state: SyncState,
  conflict: SyncState["conflicts"][number],
): void {
  state.conflicts = [
    ...state.conflicts.filter((one) => one.copy !== conflict.copy),
    conflict,
  ];
}
