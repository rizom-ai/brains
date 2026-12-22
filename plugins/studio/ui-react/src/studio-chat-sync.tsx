/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { ChatClient, ChatContinuity } from "@brains/contracts/chat";
import { ChatRecovery, chatRecoveryMessage } from "./chat-recovery";
import { studioPrincipalId } from "./ui-utils";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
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
  const [conflict, setConflict] = useState<ChatContinuity["draft"]>();
  const resolve = useRef<(choice: "remote" | "local" | "retry") => void>(
    () => {},
  );
  const principal = studioPrincipalId();
  useEffect(() => {
    if (!principal) return;
    const recovery = new ChatRecovery();
    const text = (): string => store.read(draftKey).text;
    let base: ChatContinuity["draft"] | undefined;
    let alternate: ChatContinuity["draft"] | undefined;
    let busy = false,
      queued = false,
      closed = false,
      dirty = false;
    let last = text();
    // A dropped response may hide a committed write. Even when the user has
    // reverted to the previous text, compare revisions before accepting a read.
    let uncertainWrite = false;
    let timer: number | undefined;
    const flush = async (): Promise<void> => {
      if (alternate || (closed && !dirty)) return;
      if (busy) {
        queued = true;
        return;
      }
      busy = true;
      const value = last;
      const writing = base && (uncertainWrite || value !== base.text);
      try {
        if (writing && value.length > 32000) {
          recovery.reset();
          if (!closed)
            setNotice(
              "Drafts over 32,000 characters stay in this tab. Shorten the draft to sync.",
            );
          return;
        }
        if (writing) uncertainWrite = true;
        const result = await sync({
          expectedUserId: principal,
          session,
          ...(base && writing
            ? { draft: { revision: base.revision, text: value } }
            : {}),
        });
        uncertainWrite = false;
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
          alternate = remote;
          if (!closed) setConflict(remote);
          return;
        }
        if (
          !writing &&
          (base ? last === base.text : !last && !dirty) &&
          last !== remote.text
        ) {
          if (closed) {
            queued = false;
            return;
          }
          last = remote.text;
          store.update(draftKey, { text: last });
        }
        base = remote;
        if (last !== remote.text) queued = true;
      } catch (cause) {
        if (!closed)
          setNotice(
            recovery.schedule(cause, () => void flush())
              ? "Draft not synced yet. Retrying…"
              : chatRecoveryMessage(cause, "Draft sync"),
          );
      } finally {
        busy = false;
        if (queued) {
          queued = false;
          void flush();
        }
      }
    };
    resolve.current = (choice): void => {
      recovery.reset();
      if (alternate) {
        base = alternate;
        alternate = undefined;
        setConflict(undefined);
        if (choice === "remote") {
          last = base.text;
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
      if (dirty && (uncertainWrite || last !== base?.text)) void flush();
    };
  }, [principal, draftKey, store, sync, session]);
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
