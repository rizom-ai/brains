/** @jsxImportSource react */
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
} from "@brains/app-ui-react";
import type { ChatCard, ChatSession } from "@brains/contracts/chat";
import { wikiLinkMarkdown } from "@brains/utils/wiki-link";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { conversationEntry } from "./chat-conversations";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { useStudioApi } from "./studio-api-context";

export interface ReferenceContext {
  draftKey: string;
  session: ChatSession | undefined;
  cards: readonly ChatCard[];
}

interface Entry {
  entityType: string;
  entityId: string;
  title: string;
}

/** Only local links can be written as a reference to this brain's library. */
function recentEntries({ session, cards }: ReferenceContext): Entry[] {
  const entry = session && conversationEntry(session);
  const entries = new Map<string, Entry>();
  if (entry) entries.set(`${entry.entityType}:${entry.entityId}`, entry);
  for (const card of [...cards].reverse()) {
    if (card.kind !== "sources") continue;
    for (const source of card.sources) {
      const { entityType, entityId, brain, address, title } = source;
      if (!entityType || !entityId || brain || address) continue;
      const key = `${entityType}:${entityId}`;
      if (!entries.has(key))
        entries.set(key, { entityType, entityId, title: title ?? entityId });
      if (entries.size >= 6) return [...entries.values()];
    }
  }
  return [...entries.values()];
}

export function ChatReference(props: {
  context: ReferenceContext;
  phone: boolean;
  disabled: boolean;
  onInsert: (link: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Entry[] | "failed" | null>(null);
  const term = query.trim();
  useEffect(() => {
    if (!open || term.length < 2) return;
    let current = true;
    const wait = window.setTimeout(() => {
      void api.fetchPalette(term).then(
        (palette) => {
          if (!current) return;
          const items =
            palette.groups.find((group) => group.id === "entries")?.items ?? [];
          setResults(
            items
              .flatMap(({ id, title }) => {
                const split = id.indexOf(":");
                if (split < 1 || split === id.length - 1) return [];
                return [
                  {
                    entityType: id.slice(0, split),
                    entityId: id.slice(split + 1),
                    title,
                  },
                ];
              })
              .slice(0, 8),
          );
        },
        () => {
          if (current) setResults("failed");
        },
      );
    }, 160);
    return (): void => {
      current = false;
      window.clearTimeout(wait);
    };
  }, [api, open, term]);
  const entries = !open
    ? []
    : !term
      ? recentEntries(props.context)
      : Array.isArray(results)
        ? results
        : [];
  function choose(entry: Entry): void {
    chosen.current = wikiLinkMarkdown({
      type: entry.entityType,
      id: entry.entityId,
      words: entry.title,
    });
    setOpen(false);
  }
  return (
    <>
      <Button
        type="button"
        size={props.phone ? "icon" : "sm"}
        variant="ghost"
        aria-label="Reference a saved entry"
        aria-haspopup="dialog"
        disabled={props.disabled}
        onClick={(event) => {
          trigger.current = event.currentTarget;
          setQuery("");
          setResults(null);
          setOpen(true);
        }}
      >
        {props.phone ? "@" : "@ Reference"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const link = chosen.current;
            chosen.current = null;
            if (link && !props.disabled) props.onInsert(link);
            else trigger.current?.focus();
          }}
        >
          <DialogTitle>Reference a saved entry</DialogTitle>
          <div className={chatClass("", chatLayout.cards)}>
            <p className={chatClass("", chatLayout.cardText)}>
              Add a link to your draft. Nothing is sent until you send the
              message.
            </p>
            <Input
              aria-label="Find a saved entry"
              placeholder="Search by title…"
              value={query}
              maxLength={200}
              onChange={(event) => {
                const value = event.target.value;
                if (value.trim() !== term) setResults(null);
                setQuery(value);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing)
                  return;
                event.preventDefault();
                if (entries[0] && term) choose(entries[0]);
              }}
            />
            <span role="status" className={chatClass("", chatLayout.kicker)}>
              {!term
                ? entries.length
                  ? "From this conversation"
                  : "Search your library by title"
                : term.length < 2
                  ? "Type at least two characters"
                  : !results
                    ? "Searching…"
                    : results === "failed"
                      ? "Couldn’t search the library. Try again."
                      : entries.length
                        ? "Matching entries"
                        : "No matching entries"}
            </span>
            {entries.map((entry) => (
              <button
                type="button"
                key={`${entry.entityType}:${entry.entityId}`}
                className={chatClass(
                  "",
                  chatLayout.button,
                  chatLayout.reference,
                )}
                onClick={() => choose(entry)}
              >
                <strong>{entry.title}</strong>
                <span className={chatClass("", chatLayout.sourceType)}>
                  {entry.entityType} · {entry.entityId}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
