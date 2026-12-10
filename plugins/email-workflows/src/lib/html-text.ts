/**
 * Plain text from an email's HTML part: script, style and comment blocks are
 * dropped, every tag becomes a space, common entities are decoded once, and
 * whitespace collapses to single spaces. Readable enough for a model to
 * classify; not a renderer.
 */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
      .replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** One pass, so `&amp;lt;` becomes `&lt;` and not `<`. */
function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g,
    (entity, decimal?: string, hex?: string, name?: string) => {
      if (name !== undefined)
        return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
      const codePoint = Number.parseInt(
        decimal ?? hex ?? "",
        decimal ? 10 : 16,
      );
      return codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : entity;
    },
  );
}
