/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { ChatClient } from "@brains/contracts/chat";
import { ChatRecovery, chatRecoveryMessage } from "./chat-recovery";
import { studioPrincipalId } from "./ui-utils";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import {
  draftRequestMachine,
  draftSyncMachine,
  type DraftRequest,
  type DraftSync,
} from "./chat-draft-sync-machine";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

/** One serialized writer per open draft. Never move upload references between devices. */
export function ChatDraftSync({
  store,
  draftKey,
  session,
  sync,
}: {
  store: StudioChatDraftStore;
  draftKey: string;
  session: string | null;
  sync: ChatClient["syncChat"];
}): ReactElement | null {
  const [notice, setNotice] = useState("");
  const [shown, show] = useState<DraftSync>({ kind: "unread" });
  const resolve = useRef<(choice: "remote" | "local" | "retry") => void>(
    () => {},
  );
  const principal = studioPrincipalId();
  useEffect(() => {
    if (!principal) return;
    const recovery = new ChatRecovery();
    const text = (): string => store.read(draftKey).text;
    // Known sync state and request are kept apart: edits, a retry and leaving
    // the page can each ask for a request while one still runs.
    const now: { sync: DraftSync; request: DraftRequest } = {
      sync: { kind: "unread" },
      request: "resting",
    };
    const move = (
      step: Parameters<typeof draftSyncMachine.next>[1],
      next: DraftSync,
    ): void => {
      now.sync = stepped(draftSyncMachine, now.sync, step, next);
      if (!closed) show(now.sync);
    };
    const queue = (): void => {
      now.request = draftRequestMachine.take(now.request, "queue");
    };
    let closed = false,
      dirty = false;
    let last = text();
    let timer: number | undefined;
    const flush = async (): Promise<void> => {
      const { sync: known } = now;
      if (known.kind === "conflict" || (closed && !dirty)) return;
      if (now.request !== "resting") {
        queue();
        return;
      }
      now.request = draftRequestMachine.take(now.request, "start");
      const value = last;
      const base = known.kind === "unread" ? undefined : known.base;
      // A dropped response may hide a committed write. Even when the user has
      // reverted to the previous text, compare revisions before accepting a read.
      const writing =
        base && (known.kind === "uncertain" || value !== base.text);
      try {
        if (writing && value.length > 32000) {
          recovery.reset();
          if (!closed)
            setNotice(
              "Drafts over 32,000 characters stay in this tab. Shorten the draft to sync.",
            );
          return;
        }
        if (writing) move("write", { kind: "uncertain", base });
        const result = await sync({
          expectedUserId: principal,
          session,
          ...(base && writing
            ? { draft: { revision: base.revision, text: value } }
            : {}),
        });
        if (base) move("learn", { kind: "known", base });
        recovery.reset();
        if (!closed) setNotice("");
        const remote = result.draft;
        if (closed && !dirty) return;
        if (
          result.conflict ||
          (base &&
            !writing &&
            base.revision !== remote.revision &&
            last !== base.text &&
            last !== remote.text) ||
          (!base &&
            (remote.text || remote.revision) &&
            remote.text !== last &&
            (last || dirty))
        ) {
          move("clash", { kind: "conflict", remote });
          return;
        }
        if (
          !writing &&
          (base ? last === base.text : !last && !dirty) &&
          last !== remote.text
        ) {
          if (closed) {
            now.request = draftRequestMachine.take(now.request, "drop");
            return;
          }
          last = remote.text;
          store.update(draftKey, { text: last });
        }
        move("learn", { kind: "known", base: remote });
        if (last !== remote.text) queue();
      } catch (cause) {
        if (!closed)
          setNotice(
            recovery.schedule(cause, () => void flush())
              ? "Draft not synced yet. Retrying…"
              : chatRecoveryMessage(cause, "Draft sync"),
          );
      } finally {
        const isAgain = now.request === "running-again";
        now.request = draftRequestMachine.take(now.request, "end");
        if (isAgain) void flush();
      }
    };
    resolve.current = (choice): void => {
      recovery.reset();
      if (now.sync.kind === "conflict") {
        const { remote } = now.sync;
        move("choose", { kind: "known", base: remote });
        if (choice === "remote") {
          last = remote.text;
          store.update(draftKey, { text: last });
        }
      }
      void flush();
    };
    const unsubscribe = store.subscribe(() => {
      if (last === text()) return;
      last = text();
      dirty = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void flush(), last ? 550 : 0);
    });
    const refresh = (): void => {
      recovery.reset();
      void flush();
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", refresh);
    return (): void => {
      closed = true;
      recovery.reset();
      window.removeEventListener("online", refresh);
      unsubscribe();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", refresh);
      window.clearTimeout(timer);
      const { sync: known } = now;
      if (dirty && (known.kind !== "known" || last !== known.base.text))
        void flush();
    };
  }, [principal, draftKey, store, sync, session]);
  const conflict = shown.kind === "conflict" ? shown.remote : undefined;
  if (!conflict && !notice) return null;
  return (
    <div className={chatClass("", chatLayout.impact)} role="status">
      {conflict ? (
        <>
          <strong>Draft changed on another device</strong>
          <pre className={chatClass("", chatLayout.source)}>
            {conflict.text || "Draft cleared"}
          </pre>
          <div className={chatClass("", chatLayout.actions)}>
            <Button
              type="button"
              variant="outline"
              onClick={() => resolve.current("local")}
            >
              Keep this draft
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => resolve.current("remote")}
            >
              Use other version
            </Button>
          </div>
        </>
      ) : (
        <>
          {notice}{" "}
          <Button
            type="button"
            variant="ghost"
            onClick={() => resolve.current("retry")}
          >
            Retry sync
          </Button>
        </>
      )}
    </div>
  );
}
