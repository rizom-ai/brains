/** One file or folder the drive lists. */
export interface DriveEntry {
  /** Below the drive's root, `/`-separated, without a trailing slash. */
  path: string;
  folder: boolean;
  /** The version, quoted as the drive sends it. */
  etag?: string | undefined;
}

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function unescapeXml(value: string): string {
  return value.replace(
    /&(amp|lt|gt|quot|apos);/g,
    (entity) => XML_ENTITIES[entity] ?? entity,
  );
}

function elementText(xml: string, name: string): string | undefined {
  const match = new RegExp(
    `<(?:[A-Za-z]+:)?${name}>([\\s\\S]*?)</(?:[A-Za-z]+:)?${name}>`,
  ).exec(xml);
  return match?.[1] === undefined ? undefined : unescapeXml(match[1]);
}

/** The entries of a 207 Multi-Status answer, below the drive's root. */
export function parseMultistatus(xml: string, rootPath: string): DriveEntry[] {
  const responses = xml.match(
    /<(?:[A-Za-z]+:)?response>[\s\S]*?<\/(?:[A-Za-z]+:)?response>/g,
  );
  return (responses ?? []).flatMap((response): DriveEntry[] => {
    const href = elementText(response, "href");
    if (href === undefined) return [];
    const pathname = href.startsWith("http") ? new URL(href).pathname : href;
    if (!pathname.startsWith(rootPath)) return [];
    const path = pathname
      .slice(rootPath.length)
      .replace(/\/$/, "")
      .split("/")
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment))
      .join("/");
    const folder = /<(?:[A-Za-z]+:)?collection\s*\/>/.test(response);
    const etag = elementText(response, "getetag");
    return [{ path, folder, ...(etag !== undefined && { etag }) }];
  });
}
