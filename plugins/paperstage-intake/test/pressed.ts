/** The button on the page a mailed link opens, pressed: what the browser sends. */
export function pressed(
  link: string,
  headers: Record<string, string> = {},
): Request {
  const { origin, pathname, searchParams } = new URL(link);
  return new Request(`${origin}${pathname}`, {
    method: "POST",
    headers: { origin, ...headers },
    body: new URLSearchParams({ t: searchParams.get("t") ?? "" }),
  });
}
