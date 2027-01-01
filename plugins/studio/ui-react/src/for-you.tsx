/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import type { ForYouItem } from "./for-you-items";
import { isPlainLinkClick } from "./link-click";
import { Face, SquareFace } from "./room-face";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { useStudioLinkNavigation } from "./studio-link-navigation";
import { roomStyles } from "./studio-rooms.styles";
import { useForYou } from "./use-for-you";

const SHOWN = 5;

/** The one list of what waits for them. Nothing when nothing does. */
export function ForYou({
  apiPath,
  onOpened,
}: {
  apiPath: string;
  onOpened?: (() => void) | undefined;
}): ReactElement | null {
  const { items, isPartial, mark } = useForYou(apiPath);
  const [showsAll, showAll] = useState(false);
  /** What was last marked done (on) or taken back, and whether it was saved. */
  const [last, setLast] = useState<{
    item: ForYouItem;
    on: boolean;
    failed: boolean;
  }>();
  const set = async (item: ForYouItem, on: boolean): Promise<void> => {
    const isKept = (await mark?.(item.key, on)) ?? false;
    setLast(on || !isKept ? { item, on, failed: !isKept } : undefined);
  };
  if (items.length === 0 && !isPartial && !last) return null;
  const shown = showsAll ? items : items.slice(0, SHOWN);
  return (
    <section
      aria-label="For you"
      className={chatClass("studio-for-you", roomStyles.forYou)}
    >
      <h3 className={chatClass("", chatLayout.dayLabel, roomStyles.forYouHead)}>
        For you
        {items.length > 0 && (
          <span
            className={chatClass("studio-for-you-count", roomStyles.count)}
            role="img"
            aria-label={
              items.length === 1
                ? "1 thing waits for you"
                : `${items.length} things wait for you`
            }
          >
            {items.length}
          </span>
        )}
      </h3>
      {shown.map((item) => (
        <Waiting
          key={item.key}
          item={item}
          onOpened={onOpened}
          onDone={
            mark && !item.endsByItself
              ? (): void => void set(item, true)
              : undefined
          }
        />
      ))}
      {items.length > SHOWN && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => showAll(!showsAll)}
        >
          {showsAll ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
      <div role="status" className={chatClass("", roomStyles.forYouNote)}>
        {last?.failed && (
          <>
            That was not saved.{" "}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void set(last.item, last.on)}
            >
              Try it again
            </Button>
          </>
        )}
        {last && !last.failed && (
          <>
            Done.{" "}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void set(last.item, false)}
            >
              Undo
            </Button>
          </>
        )}
        {isPartial && "Not everything could be checked just now."}
      </div>
    </section>
  );
}

function Waiting({
  item,
  onDone,
  onOpened,
}: {
  item: ForYouItem;
  onDone: (() => void) | undefined;
  onOpened: (() => void) | undefined;
}): ReactElement {
  const navigate = useStudioLinkNavigation();
  return (
    <div className={chatClass("", roomStyles.waiting)}>
      <a
        href={item.url}
        className={chatClass(
          "",
          chatLayout.session,
          roomStyles.row,
          roomStyles.waitingLink,
        )}
        onClick={(event) => {
          if (!navigate || !isPlainLinkClick(event)) return;
          event.preventDefault();
          navigate(item.url);
          onOpened?.();
        }}
      >
        {item.person ? (
          <Face person={item.person} />
        ) : (
          <SquareFace name={item.title} />
        )}
        <span className={chatClass("", roomStyles.rowCopy)}>
          <strong className={chatClass("", chatLayout.sessionTitle)}>
            {item.title}
          </strong>
          <small className={chatClass("", roomStyles.preview)}>
            {item.detail}
          </small>
        </span>
      </a>
      {onDone && (
        <button
          type="button"
          className={chatClass("", chatLayout.pin)}
          aria-label={`Mark done: ${item.title}`}
          title="Mark done"
          onClick={onDone}
        >
          ✓
        </button>
      )}
    </div>
  );
}
