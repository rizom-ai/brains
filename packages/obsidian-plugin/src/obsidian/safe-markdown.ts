/** Code, fenced or inline; a fence left open runs to the end. */
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;

/**
 * The brain's answer, made safe to show as markdown. What it says may come
 * from an entry someone else wrote, so nothing in it may make the app fetch
 * something on its own: an image becomes a link, and HTML is shown as text.
 * Code is left as it is.
 */
export function safeMarkdown(text: string): string {
  return text
    .split(CODE)
    .map((part, index) =>
      // Every second part is code, as the pattern has one group.
      index % 2 === 1
        ? part
        : part
            // An image, or an embed of a file, is fetched when shown.
            .replace(/!\[/g, "[")
            // A tag, a closing tag or a comment; a comparison is not one.
            .replace(/<(?=[a-zA-Z/!])/g, "&lt;"),
    )
    .join("");
}

/** A source's address, when it is one the web is reached by. */
export function safeLink(url: string | undefined): string | undefined {
  if (url === undefined) return undefined;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : undefined;
  } catch {
    // Not an address.
    return undefined;
  }
}
