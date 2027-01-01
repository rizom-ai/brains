/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { EditorView } from "@codemirror/view";
import {
  type CSSProperties,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from "react";
import { insertLink, type LinkChoice } from "./body-wikilink";
import { linkPickerStyles as s } from "./body-link-picker.styles";

/** An entry the link search can offer. */
export interface LinkableEntry {
  type: string;
  id: string;
  title: string;
  /** The entry's type as people say it: "Field note". */
  typeLabel: string;
}

/** Sent from the editor (the bar, ⌘K) to open the link search. */
export const PICK_LINK_EVENT = "studio:pick-link";

export function openLinkPicker(view: EditorView): void {
  view.dom.dispatchEvent(new CustomEvent(PICK_LINK_EVENT, { bubbles: true }));
}

const WEB_ADDRESS = /^(https?:\/\/|www\.)\S+$/i;

const PICKER_WIDTH = 340;
/** Below the words while a search and its results fit there; else above. */
const ROOM_BELOW = 300;

/**
 * Where the picker sits, in the window: below the words, or above them near
 * the window's foot, never past its sides. On a phone, edge to edge just
 * above the formatting bar that rides the keyboard.
 */
function pickerPlace(
  view: EditorView,
  from: number,
  host: HTMLElement | null,
): { style: CSSProperties; above: boolean } {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (width <= 640) {
    // The bar's layout height and the keyboard's cover, not its drawn box,
    // which may still be sliding in.
    const bar = host?.querySelector<HTMLElement>(
      '[role="toolbar"][aria-label="Formatting"]',
    );
    const viewport = window.visualViewport;
    const keyboard = viewport
      ? Math.max(0, height - viewport.height - viewport.offsetTop)
      : 0;
    return {
      style: {
        left: 8,
        right: 8,
        bottom: keyboard + (bar?.offsetHeight ?? 0) + 8,
      },
      above: true,
    };
  }
  const at = view.coordsAtPos(from);
  const frame = view.scrollDOM.getBoundingClientRect();
  const left = Math.min(
    Math.max(8, at?.left ?? frame.left),
    width - PICKER_WIDTH - 8,
  );
  const top = at?.top ?? frame.top;
  const bottom = at?.bottom ?? frame.top;
  return height - bottom >= ROOM_BELOW
    ? { style: { left, top: bottom + 6 }, above: false }
    : { style: { left, bottom: height - top + 6 }, above: true };
}

/**
 * Linking: a search of the brain's entries by title, or a web address.
 * It sits by the selected words, or the cursor; above them when the search
 * would not fit below, so the search stays by the words.
 */
export function BodyLinkPicker(props: {
  view: EditorView;
  host: RefObject<HTMLElement | null>;
  findEntries: (query: string) => Promise<LinkableEntry[]>;
  onClose: () => void;
}): ReactElement {
  const { view, host, findEntries, onClose } = props;
  const listId = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const range = view.state.selection.main;
  // Selected writing is a local label, never a search request.
  const [query, setQuery] = useState("");
  const [generation, recheck] = useState(0);
  useEffect(() => {
    const refresh = (): void => {
      setResult(undefined);
      setActive(0);
      recheck((value) => value + 1);
    };
    window.addEventListener("studio:recheck-access", refresh);
    return (): void =>
      window.removeEventListener("studio:recheck-access", refresh);
  }, []);
  const [result, setResult] = useState<{
    query: string;
    entries: LinkableEntry[] | null;
  }>();
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState(() =>
    pickerPlace(view, range.from, host.current),
  );
  // It follows what it sits by: the words as the writing scrolls or is drawn
  // again (their line shows its Markdown only while the writing has focus,
  // which the search takes), and on a phone the bar, which may still be
  // showing as it opens, and the keyboard.
  useEffect(() => {
    const from = range.from;
    const update = (): void => setPlace(pickerPlace(view, from, host.current));
    const bar = host.current?.querySelector(
      '[role="toolbar"][aria-label="Formatting"]',
    );
    const resized = new ResizeObserver(update);
    if (bar) resized.observe(bar);
    const redrawn = new MutationObserver(update);
    redrawn.observe(view.contentDOM, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    view.scrollDOM.addEventListener("scroll", update, { passive: true });
    return (): void => {
      resized.disconnect();
      redrawn.disconnect();
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      view.scrollDOM.removeEventListener("scroll", update);
    };
  }, [view, host, range.from]);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    let current = true;
    const words = query.trim();
    if (!words || WEB_ADDRESS.test(words)) return;
    const wait = window.setTimeout(() => {
      findEntries(words).then(
        (entries) => {
          if (!current) return;
          setResult({ query, entries: entries.slice(0, 8) });
          setActive(0);
        },
        () => {
          if (current) setResult({ query, entries: null });
        },
      );
    }, 120);
    return (): void => {
      current = false;
      window.clearTimeout(wait);
    };
  }, [query, findEntries, generation]);

  const address = WEB_ADDRESS.test(query.trim())
    ? query.trim().replace(/^www\./i, "https://www.")
    : null;
  // A new query must retire the old choices before the debounce, including Enter.
  const results = result?.query === query ? result.entries : undefined;
  const choices: LinkChoice[] = address
    ? [{ kind: "web", url: address }]
    : (results ?? []).map((entry) => ({
        kind: "entry",
        type: entry.type,
        id: entry.id,
        title: entry.title,
      }));
  const choose = (choice: LinkChoice): void => {
    view.dispatch(insertLink(view.state, choice));
    onClose();
    view.focus();
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      view.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) =>
        choices.length ? (index + step + choices.length) % choices.length : 0,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = choices[active];
      if (choice) choose(choice);
    }
  };

  return (
    <div
      {...stylex.props(s.picker, place.above && s.above)}
      style={place.style}
      data-link-picker=""
    >
      <input
        ref={input}
        {...stylex.props(s.input)}
        value={query}
        placeholder="Search your entries, or paste an address"
        aria-label="Link to"
        role="combobox"
        aria-expanded={choices.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          choices.length ? `${listId}-${active}` : undefined
        }
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          setResult(undefined);
          setActive(0);
        }}
        onKeyDown={keys}
        onBlur={(event) => {
          // Leaving the picker for the writing closes it.
          if (!event.currentTarget.parentElement?.contains(event.relatedTarget))
            onClose();
        }}
      />
      {query.trim() && !address && !choices.length && (
        <span role="status" {...stylex.props(s.kind)}>
          {results === undefined
            ? "Searching…"
            : results === null
              ? "Search unavailable. Edit your search to try again."
              : "No matching entries."}
        </span>
      )}
      <ul
        id={listId}
        role="listbox"
        hidden={choices.length === 0}
        {...stylex.props(s.list)}
      >
        {address ? (
          <li
            id={`${listId}-0`}
            role="option"
            aria-selected={active === 0}
            {...stylex.props(s.option, active === 0 && s.optionActive)}
            onMouseDown={(event) => {
              event.preventDefault();
              choose({ kind: "web", url: address });
            }}
          >
            <span {...stylex.props(s.title)}>Link to {address}</span>
          </li>
        ) : (
          results?.map((entry, index) => (
            <li
              key={`${entry.type}/${entry.id}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={active === index}
              {...stylex.props(s.option, active === index && s.optionActive)}
              onMouseDown={(event) => {
                event.preventDefault();
                choose({
                  kind: "entry",
                  type: entry.type,
                  id: entry.id,
                  title: entry.title,
                });
              }}
            >
              <span {...stylex.props(s.title)}>{entry.title}</span>
              <span {...stylex.props(s.kind)}>{entry.typeLabel}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
