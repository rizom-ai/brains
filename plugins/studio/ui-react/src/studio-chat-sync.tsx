/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { ChatClient, ChatContinuity } from "@brains/contracts/chat";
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
  const [failed, setFailed] = useState(false);
  const [conflict, setConflict] = useState<ChatContinuity["draft"]>();
  const resolve = useRef<(choice: "remote" | "local" | "retry") => void>(
    () => {},
  );
  const principal = studioPrincipalId();
  useEffect(() => {
    if (!principal) return;
    const text = (): string => store.read(draftKey).text;
    let base: ChatContinuity["draft"] | undefined;
    let alternate: ChatContinuity["draft"] | undefined;
    let busy = false,
      queued = false,
      closed = false,
      dirty = false;
    let last = text();
    let timer: number | undefined;
    const flush = async (): Promise<void> => {
      if (alternate || (closed && !dirty)) return;
      if (busy) {
        queued = true;
        return;
      }
      busy = true;
      const value = last;
      const writing = base && value !== base.text;
      try {
        const result = await sync({
          expectedUserId: principal,
          session,
          ...(base && writing
            ? { draft: { revision: base.revision, text: value } }
            : {}),
        });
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
        if (!closed) setFailed(false);
      } catch {
        // A failed read or write leaves the local draft intact. Offer a retry
        // without putting server error text or draft contents into the notice.
        if (!closed) setFailed(true);
      } finally {
        busy = false;
        if (queued) {
          queued = false;
          void flush();
        }
      }
    };
    resolve.current = (choice): void => {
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
    const refresh = (): void => void flush();
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", refresh);
    return (): void => {
      closed = true;
      unsubscribe();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", refresh);
      window.clearTimeout(timer);
      if (dirty && last !== base?.text) void flush();
    };
  }, [principal, draftKey, store, sync, session]);
  if (!conflict && !failed) return null;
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
          Draft sync unavailable.{" "}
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
