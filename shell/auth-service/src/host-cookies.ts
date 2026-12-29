import { isSecureRequest } from "./secure-request";

/** What the cookies were called before the prefix, and the path each was set for. */
const OLD_COOKIES = [
  { name: "brains_auth_session", path: "/" },
  { name: "brains_brain_sign_in", path: "/auth/brain-sign-in" },
] as const;

/**
 * A cookie's name, bound to this host. A browser takes a `__Host-` cookie only
 * with `Secure`, `Path=/` and no `Domain`, so a sibling subdomain can neither
 * plant one nor receive it. `Secure` is left off on plain http://localhost
 * alone (see {@link isSecureRequest}), and there the name is unprefixed.
 */
export function hostCookieName(name: string, secure: boolean): string {
  return secure ? `__Host-${name}` : name;
}

/**
 * Tells a browser still holding a cookie from before the prefix to drop it.
 * It signs nobody in; it is only kept from lingering.
 */
export function clearOldCookies(
  request: Request,
  response: Response,
): Response {
  const cookies = request.headers.get("cookie");
  if (!cookies || !isSecureRequest(request)) return response;
  const held = OLD_COOKIES.filter(
    ({ name }) => getCookie(cookies, name) !== undefined,
  );
  if (held.length === 0) return response;
  const headers = new Headers(response.headers);
  for (const { name, path } of held)
    headers.append(
      "Set-Cookie",
      `${name}=; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=0; Secure`,
    );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function getCookie(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const cookie of cookieHeader.split(";")) {
    const [rawKey, ...rawValue] = cookie.trim().split("=");
    if (rawKey === name) {
      return rawValue.join("=");
    }
  }
  return undefined;
}
