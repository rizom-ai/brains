/** The drive's address for a brain's address: `<origin>/dav/`. */
export function driveUrl(address: string): URL {
  const trimmed = address.trim().replace(/\/+$/, "");
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const url = new URL(withScheme);
  url.pathname = `${url.pathname.replace(/\/+$/, "").replace(/\/dav$/, "")}/dav/`;
  url.search = "";
  url.hash = "";
  return url;
}

/** Path segments as they go into a URL; `(` and `)` too, for Markdown. */
export function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(/\(/g, "%28").replace(/\)/g, "%29"),
    )
    .join("/");
}
