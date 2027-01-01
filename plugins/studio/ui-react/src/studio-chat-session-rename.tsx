/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Button, Input, useAction } from "@brains/app-ui-react";
import { getErrorMessage } from "@brains/utils/error";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { StudioStatus } from "./studio-status";

export function StudioChatSessionRename(props: {
  title: string;
  onRename: (title: string) => Promise<void>;
}): ReactElement {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(props.title);
  const renaming = useAction();
  const pending = renaming.running;
  const input = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  const trigger = useRef<HTMLSpanElement | null>(null);
  const finish = (): void => {
    setEditing(false);
    renaming.clear();
    requestAnimationFrame(() =>
      trigger.current?.querySelector("button")?.focus(),
    );
  };
  const rename = async (): Promise<void> => {
    if (!title.trim()) return;
    const refused = "Rename failed. Your proposed title is kept.";
    await renaming.run(
      async ({ current }) => {
        await props.onRename(title.trim());
        if (current()) finish();
      },
      { failed: (cause) => getErrorMessage(cause, refused) || refused },
    );
  };
  return (
    <>
      <span ref={trigger}>
        <Button
          type="button"
          variant="ghost"
          aria-expanded={editing}
          disabled={editing}
          onClick={() => {
            setTitle(props.title);
            setEditing(true);
          }}
        >
          Rename
        </Button>
      </span>
      {editing && (
        <form
          className={chatClass(
            "studio-chat-rename",
            chatLayout.sessionControls,
          )}
          onSubmit={(event) => {
            event.preventDefault();
            void rename();
          }}
        >
          <label>
            Conversation title
            <Input
              ref={input}
              xstyle={chatLayout.sessionFilterSelect}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              maxLength={48}
              disabled={pending}
            />
          </label>
          <div className={chatClass("", chatLayout.actions)}>
            <Button type="submit" disabled={pending || !title.trim()}>
              {pending ? "Renaming…" : "Save title"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={finish}
            >
              Cancel
            </Button>
          </div>
          {renaming.failure && (
            <StudioStatus tone="error">{renaming.failure}</StudioStatus>
          )}
        </form>
      )}
    </>
  );
}
