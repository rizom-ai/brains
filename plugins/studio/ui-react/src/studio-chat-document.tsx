/** @jsxImportSource react */
import { createContext, useContext, useState, type ReactElement } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import { audienceField, type EntityDetail, type EntityTypeInfo } from "./api";
import { visibleFieldValues } from "./entity-fields";
import { saveEntity } from "./mutations";
import { studioKeys } from "./queries";
import { useStudioApi } from "./studio-api-context";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { errorMessage } from "./studio-chat-errors";

interface EntryTools {
  types: EntityTypeInfo[];
  reference: (type: string, id: string, title: string) => void;
}
export const ChatEntryTools: React.Context<EntryTools | null> =
  createContext<EntryTools | null>(null);
export const ChatAnswer: React.Context<string> = createContext("");

export function EntryActions({
  entry,
}: {
  entry: EntityDetail;
}): ReactElement | null {
  const tools = useContext(ChatEntryTools);
  const answer = useContext(ChatAnswer);
  const [snapshot, setSnapshot] = useState<EntityDetail>();
  if (!tools) return null;
  const type = tools.types.find((item) => item.entityType === entry.entityType);
  return (
    <div className={chatClass("", chatLayout.actions)}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          tools.reference(
            entry.entityType,
            entry.id,
            entry.displayTitle ?? entry.id,
          )
        }
      >
        Reference in draft
      </Button>
      {type?.hasBody && type.capabilities.canUpdate && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSnapshot(entry)}
        >
          Edit beside reply
        </Button>
      )}
      {snapshot && (
        <DocumentEditor
          entry={snapshot}
          answer={answer}
          close={() => setSnapshot(undefined)}
        />
      )}
    </div>
  );
}

function DocumentEditor({
  entry,
  answer,
  close,
}: {
  entry: EntityDetail;
  answer: string;
  close: () => void;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const [body, setBody] = useState(entry.body);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState("");
  const { entityType, id } = entry;
  const changed = body !== entry.body;
  const save = async (): Promise<void> => {
    if (!changed || busy) return;
    setBusy(true);
    setError("");
    try {
      const schema = await api.fetchSchema(entityType, id);
      if (!schema.hasBody)
        throw new Error("This entry must be edited in the Library.");
      await saveEntity(api, {
        kind: "update",
        entityType,
        id,
        baseContentHash: entry.contentHash,
        body,
        frontmatter: visibleFieldValues(schema.fields, entry.frontmatter),
        ...audienceField(undefined, entry.audience),
      });
      for (const queryKey of [
        ["chat-entry-preview", entityType, id],
        studioKeys.entity(entityType, id),
        studioKeys.entities(entityType),
        studioKeys.workspaces(),
        studioKeys.syncStatus(),
      ])
        void cache.invalidateQueries({ queryKey });
      close();
    } catch (cause) {
      setError(
        errorMessage(cause, "Could not save. Your edits are still here."),
      );
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          if (changed) setDiscard(true);
          else close();
        }
      }}
    >
      <DialogContent fullScreen aria-describedby={undefined}>
        <div className={chatClass("", chatLayout.reader, chatLayout.editRoom)}>
          <div className={chatClass("", chatLayout.readerHead)}>
            <span className={chatClass("", chatLayout.reviewFlag)}>
              Edit entry · {entityType}
            </span>
            <DialogTitle>{entry.displayTitle ?? id}</DialogTitle>
          </div>
          <div className={chatClass("", chatLayout.split)}>
            <section
              className={chatClass("", chatLayout.readPane)}
              tabIndex={0}
              aria-label="Reference text"
            >
              <strong>{answer ? "Reply" : "Original text"}</strong>
              <p className={chatClass("", chatLayout.paragraph)}>
                {answer || entry.body}
              </p>
            </section>
            <textarea
              aria-label="Entry body"
              className={chatClass(
                "",
                chatLayout.findField,
                chatLayout.editBody,
              )}
              disabled={busy}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                setDiscard(false);
              }}
            />
          </div>
          {error && (
            <p role="alert" className={chatClass("", chatLayout.error)}>
              {error}
            </p>
          )}
          <div className={chatClass("", chatLayout.actions)}>
            {discard ? (
              <>
                <strong>Discard unsaved edits?</strong>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDiscard(false)}
                >
                  Keep editing
                </Button>
                <Button type="button" variant="outline" onClick={close}>
                  Discard edits
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={busy}
                  variant="outline"
                  onClick={() => (changed ? setDiscard(true) : close())}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!changed || busy}
                  xstyle={chatLayout.confirmButton}
                  onClick={() => void save()}
                >
                  {busy ? "Saving…" : "Save entry"}
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
