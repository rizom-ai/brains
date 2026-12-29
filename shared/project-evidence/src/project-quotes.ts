export interface Quote {
  source: number;
  quote: string;
}

/** The words of a text, without its markup, line breaks and typography. */
function plain(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[“”„«»"]/g, '"')
    .replace(/[‘’‚]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/^\s*(?:[-+*]|\d+[.)])\s+/gm, " ")
    .replace(/[*_`#>|~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Whether a text says these words, in this order, where "…" leaves some out. */
export function says(text: string, quote: string): boolean {
  const parts = quote
    .split(/\[?(?:…|\.{3})\]?/)
    .map(plain)
    .filter(Boolean);
  if (parts.join("").length < 3) return false;
  let rest = plain(text);
  return parts.every((part) => {
    const at = rest.indexOf(part);
    if (at < 0) return false;
    rest = rest.slice(at + part.length);
    return true;
  });
}

/**
 * The quotes that stand in a source. One under the wrong number is put right
 * when a single source says it; one that no source says is left out.
 */
export function foundQuotes(
  sources: readonly { text: string }[],
  quotes: readonly Quote[],
): Quote[] {
  return quotes.flatMap(({ source, quote }) => {
    const named = sources[source - 1];
    if (named && says(named.text, quote)) return [{ source, quote }];
    const [only, ...more] = sources.flatMap(({ text }, index) =>
      says(text, quote) ? [index + 1] : [],
    );
    return only !== undefined && !more.length ? [{ source: only, quote }] : [];
  });
}
