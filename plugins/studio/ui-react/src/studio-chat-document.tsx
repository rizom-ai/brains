/** @jsxImportSource react */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactElement,
} from "react";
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
  canvasOpen: boolean;
  openCanvas: (entry: EntityDetail, reply: string) => void;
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
          disabled={tools.canvasOpen}
          onClick={() => tools.openCanvas(entry, answer)}
        >
          {tools.canvasOpen
            ? "Close the open canvas first"
            : "Edit beside reply"}
        </Button>
      )}
    </div>
  );
}

export interface CanvasDocument {
  entry: EntityDetail;
  answer: string;
}
export function DocumentEditor({
  entry,
  answer,
  close,
  review,
  onDirty,
}: CanvasDocument & {
  close: () => void;
  review: ((text: string) => void) | undefined;
  onDirty: (value: boolean) => void;
}): ReactElement {
  const [expanded, setExpanded] = useState(true);
  const [compare, setCompare] = useState(!answer);
  const [folded, setFolded] = useState(false);
  const api = useStudioApi();
  const cache = useQueryClient();
  const [body, setBody] = useState(entry.body);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState("");
  const { entityType, id } = entry;
  const changed = body !== entry.body;
  useEffect(() => {
    onDirty(changed);
  }, [changed, onDirty]);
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
  const title = entry.displayTitle ?? id;
  if (!expanded)
    return (
      <section
        aria-label="Document canvas"
        className={chatClass("", chatLayout.canvas)}
      >
        <div className={chatClass("", chatLayout.actions)}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={!folded}
            onClick={() => setFolded(!folded)}
          >
            {folded ? "Show canvas" : "Fold canvas"}
            {changed ? " · Unsaved" : ""}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setCompare(true);
              setExpanded(true);
            }}
          >
            Compare &amp; save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!review || !body.trim() || body.length > 30000}
            onClick={() => {
              if (!review) return;
              review(
                `Suggest edits to the following draft of ${title}. Reply in chat only. Do not change the saved entry.\n\n${body}`,
              );
              setFolded(true);
            }}
          >
            Ask for edits
          </Button>
        </div>
        {!folded && (
          <>
            <strong>{title}</strong>
            {body.length > 30000 && (
              <small>
                Ask for edits supports up to 30,000 characters. You can still
                compare and save this entry.
              </small>
            )}
            <textarea
              aria-label="Canvas draft"
              className={chatClass(
                "",
                chatLayout.findField,
                chatLayout.canvasBody,
              )}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </>
        )}
      </section>
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          setDiscard(false);
          setExpanded(false);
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
              <strong>{compare ? "Original text" : "Reply"}</strong>
              {answer && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompare(!compare)}
                >
                  {compare ? "View reply" : "Compare original"}
                </Button>
              )}
              <p className={chatClass("", chatLayout.paragraph)}>
                {compare ? entry.body : answer}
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
                  Close canvas
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setExpanded(false)}
                >
                  Keep beside chat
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
