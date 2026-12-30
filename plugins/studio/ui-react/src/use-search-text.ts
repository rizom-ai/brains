import { useEffect, useRef, useState } from "react";

/** How long a search box sits still before it becomes a request. */
const SEARCH_DEBOUNCE_MS = 250;

/** What a search field holds beside the query the address does. */
interface SearchText {
  text: string;
  query: string;
  /** The queries asked for that the address does not hold yet. */
  asked: readonly string[];
}

/** The address holds another query. One the field asked for leaves what was
 * typed since; any other, as by Back or a cleared filter, is shown. */
function followed(held: SearchText, query: string): SearchText {
  const at = held.asked.indexOf(query);
  return at >= 0 || held.text.trim() === query
    ? { ...held, query, asked: held.asked.slice(at + 1) }
    : { text: query, query, asked: [] };
}

/**
 * A search field's text, kept as it is typed, spaces and all, apart from the
 * query it becomes once it sits still. A query has no space around it.
 */
export function useSearchText(
  query: string,
  ask: (query: string) => void,
): [text: string, setText: (text: string) => void] {
  const [held, setHeld] = useState<SearchText>({
    text: query,
    query,
    asked: [],
  });
  const now = held.query === query ? held : followed(held, query);
  if (now !== held) setHeld(now);
  const latestAsk = useRef(ask);
  useEffect(() => {
    latestAsk.current = ask;
  });
  const wanted = now.text.trim();
  useEffect(() => {
    if (wanted === query) return undefined;
    const timer = setTimeout(() => {
      setHeld((last) => ({ ...last, asked: [...last.asked, wanted] }));
      latestAsk.current(wanted);
    }, SEARCH_DEBOUNCE_MS);
    return (): void => clearTimeout(timer);
  }, [wanted, query]);
  return [now.text, (text): void => setHeld((last) => ({ ...last, text }))];
}
