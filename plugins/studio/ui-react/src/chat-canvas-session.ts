import {
  chatCanvasLimit,
  ChatApiError,
  type ChatCanvas,
  type ChatCanvasState,
  type ChatClient,
} from "@brains/contracts/chat";
import { ChatRecovery, chatRecoveryMessage } from "./chat-recovery";
import { ApiError } from "./api-errors";
import type { EntityDetail } from "./api";

export interface CanvasDocument {
  entry: EntityDetail;
  answer: string;
  draft: ChatCanvas;
  restored: boolean;
}
interface Snapshot {
  notice?: string;
  document?: CanvasDocument;
  conflict?: ChatCanvasState;
  status: "local" | "pending" | "synced" | "failed" | "too-large";
}
interface Connection {
  session: string;
  expectedUserId: string;
  sync: ChatClient["syncCanvas"];
  load: (type: string, id: string) => Promise<EntityDetail>;
}

/** One writer per mounted conversation. No document text enters browser storage,
 * message history, query keys, or the assistant's context. */
export class CanvasSession {
  private state: Snapshot = { status: "local" };
  private listeners = new Set<() => void>();
  private revision: string | undefined;
  private dirty = false;
  private running: Promise<void> | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private readonly connection: Connection | undefined;
  private closing = false;
  private connected = false;
  private recovery = new ChatRecovery();
  constructor(connection?: Connection) {
    this.connection = connection;
  }
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return (): void => {
      this.listeners.delete(fn);
    };
  };
  snapshot = (): Snapshot => this.state;
  hasDocument = (): boolean => Boolean(this.state.document);
  atRisk = (): boolean =>
    Boolean(this.state.document && (this.dirty || this.state.conflict));
  private publish(state: Snapshot): void {
    if (state.status !== "failed" || state.conflict) this.recovery.reset();
    this.state = state;
    for (const fn of this.listeners) fn();
  }
  application = (
    entry: EntityDetail,
    body: string,
    sources: NonNullable<ChatCanvas["application"]>,
  ): void => {
    if (
      entry.entityType !== "opportunity" ||
      body.length > chatCanvasLimit ||
      !sources.some(
        (s) => s.entityType === entry.entityType && s.id === entry.id,
      )
    )
      return;
    this.open(entry, "", { body, application: sources });
  };
  open = (
    entry: EntityDetail,
    answer: string,
    application?: Pick<ChatCanvas, "application" | "body">,
  ): void => {
    if (this.state.document) return;
    this.change({
      entry,
      answer,
      restored: false,
      draft: {
        entityType: entry.entityType,
        id: entry.id,
        baseContentHash: entry.contentHash,
        body: entry.body,
        cursor: 0,
        folded: false,
        ...application,
      },
    });
  };
  edit = (
    patch: Partial<
      Pick<ChatCanvas, "body" | "cursor" | "folded" | "application">
    >,
  ): void => {
    const doc = this.state.document;
    if (!doc || this.closing) return;
    this.change({ ...doc, draft: { ...doc.draft, ...patch } });
  };
  rebase = (entry: EntityDetail): void => {
    const doc = this.state.document;
    if (entry.entityType !== doc?.entry.entityType || entry.id !== doc.entry.id)
      return;
    this.change({
      ...doc,
      entry,
      draft: { ...doc.draft, baseContentHash: entry.contentHash },
    });
  };
  private change(document: CanvasDocument): void {
    const tooLarge = document.draft.body.length > chatCanvasLimit;
    this.generation++;
    this.dirty = true;
    this.publish({
      ...this.state,
      document,
      status: !this.connection ? "local" : tooLarge ? "too-large" : "pending",
    });
    clearTimeout(this.timer);
    if (this.connection && !tooLarge && !this.state.conflict)
      this.timer = setTimeout(this.refresh, 350);
  }
  refresh = (): void => {
    this.recovery.reset();
    void this.flush(true);
  };
  async flush(refresh = false): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.closing) return false;
    if (!this.connection) return true;
    if (
      !refresh &&
      !this.dirty &&
      !this.running &&
      this.state.status === "synced"
    )
      return true;
    this.running ??= this.drain(this.connection).finally(() => {
      this.running = undefined;
    });
    await this.running;
    return (
      !this.dirty && !this.state.conflict && this.state.status === "synced"
    );
  }
  private async drain(connection: Connection): Promise<void> {
    const { sync, load, ...identity } = connection;
    try {
      while (!this.state.conflict && this.state.status !== "too-large") {
        const snapshot = this.state.document;
        const generation = this.generation;
        const writing = this.dirty && this.revision !== undefined && snapshot;
        const canvas = writing
          ? { revision: this.revision ?? "", value: writing.draft }
          : null;
        const { revision, value, conflict } = await sync({
          ...identity,
          canvas,
        });
        // A write may have committed before the connection dropped. The same
        // working copy needs no human conflict decision, even on a retry.
        const alreadySaved =
          writing &&
          conflict &&
          value &&
          JSON.stringify(value) === JSON.stringify(writing.draft);
        if (
          (conflict && !alreadySaved) ||
          (!writing && this.dirty && revision !== (this.revision ?? ""))
        ) {
          this.publish({ ...this.state, conflict: { revision, value } });
          return;
        }
        if (writing) {
          this.revision = revision;
          if (generation !== this.generation) continue;
          this.dirty = false;
          this.publish({ ...this.state, status: "synced" });
          return;
        }
        if (this.dirty) {
          this.revision = revision;
          continue;
        }
        if (!value) {
          this.revision = revision;
          this.publish({ status: "synced" });
          return;
        }
        // The entry API is authoritative for both access and current frontmatter.
        const entry = await load(value.entityType, value.id);
        if (generation !== this.generation) {
          if (this.revision !== revision) {
            this.publish({ ...this.state, conflict: { revision, value } });
            return;
          }
          continue;
        }
        const unchanged = this.revision === revision;
        this.revision = revision;
        const document =
          snapshot?.entry.id === value.id &&
          snapshot.entry.entityType === value.entityType
            ? { ...snapshot, entry, draft: unchanged ? snapshot.draft : value }
            : { entry, answer: "", draft: value, restored: true };
        this.publish({ document, status: "synced" });
        return;
      }
    } catch (cause) {
      this.failed(cause, true);
    }
  }
  private failed(cause: unknown, allowRetry = false): void {
    const notice = chatRecoveryMessage(cause, "Canvas");
    if (
      (cause instanceof ChatApiError || cause instanceof ApiError) &&
      [401, 403, 404].includes(cause.status)
    ) {
      this.dirty = false;
      this.revision = undefined;
      clearTimeout(this.timer);
      this.recovery.reset();
      this.publish({ status: "failed", notice });
      return;
    }
    // Network failures leave the working copy available for retry.
    const retrying =
      allowRetry &&
      this.connected &&
      !this.closing &&
      this.recovery.schedule(cause, () => void this.flush(true));
    this.publish({
      ...this.state,
      status: "failed",
      notice: retrying ? "Canvas sync interrupted. Retrying…" : notice,
    });
  }
  resolve = async (useOther: boolean): Promise<void> => {
    const remote = this.state.conflict;
    if (!remote || !this.connection) return;
    if (useOther) {
      const generation = this.generation;
      try {
        const value = remote.value;
        const entry = value
          ? await this.connection.load(value.entityType, value.id)
          : null;
        if (this.generation !== generation || this.state.conflict !== remote)
          return;
        this.revision = remote.revision;
        this.dirty = false;
        this.publish(
          value && entry
            ? {
                status: "synced",
                document: { entry, draft: value, answer: "", restored: true },
              }
            : { status: "synced" },
        );
      } catch (cause) {
        if (this.state.conflict === remote) this.failed(cause);
      }
    } else if (this.state.document) {
      this.revision = remote.revision;
      this.change(this.state.document);
      this.publish({
        document: this.state.document,
        status: this.state.status,
      });
      await this.flush();
    }
  };
  async close(
    expected: ChatCanvas | undefined = this.state.document?.draft,
  ): Promise<boolean> {
    if (this.closing) return false;
    this.closing = true;
    this.recovery.reset();
    try {
      clearTimeout(this.timer);
      await this.running;
      // A focus refresh can finish while an explicit entry save is in flight.
      // Never clear a newer remote draft just because its predecessor saved.
      if (this.state.document?.draft !== expected || this.state.conflict)
        return false;
      return await this.clearDraft();
    } finally {
      this.closing = false;
    }
  }
  private async clearDraft(): Promise<boolean> {
    const connection = this.connection;
    if (!connection || this.revision === undefined) {
      this.dirty = false;
      this.publish({ status: "local" });
      return true;
    }
    try {
      const { sync, session, expectedUserId } = connection;
      const { revision, value, conflict } = await sync({
        session,
        expectedUserId,
        canvas: { revision: this.revision, value: null },
      });
      if (conflict) {
        this.publish({ ...this.state, conflict: { revision, value } });
        return false;
      }
      this.revision = revision;
      this.dirty = false;
      this.publish({ status: "synced" });
      return true;
    } catch (cause) {
      // A failed clear must leave the editor open for retry unless access was lost.
      this.failed(cause);
      return false;
    }
  }
  connect = (): (() => void) => {
    if (!this.connection) return (): void => {};
    this.connected = true;
    this.refresh();
    const leave = (): void => {
      if (this.dirty) this.refresh();
    };
    window.addEventListener("focus", this.refresh);
    window.addEventListener("online", this.refresh);
    window.addEventListener("pagehide", leave);
    return (): void => {
      this.connected = false;
      this.recovery.reset();
      window.removeEventListener("focus", this.refresh);
      window.removeEventListener("online", this.refresh);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  };
}
