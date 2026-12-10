import { sha256Hex } from "@brains/utils/hash";
import { PASTE_PAGE_PATH } from "./state";

/**
 * Scripts the paperstage pages load from `/paperstage/<name>`. A page names
 * each by its content (`?v=<hash>`, as the site's own runtime scripts are),
 * so after an update a browser or an edge never runs an old copy against a
 * new page; that address may be kept for good. The bare address, or an old
 * version's, answers with today's script and must be asked again each time.
 */
const CACHE_FOR_GOOD = "public, max-age=31536000, immutable";
const CACHE_REVALIDATE = "no-cache";

const version = (body: string): string => sha256Hex(body).slice(0, 12);

/** The address a page loads a script from: its path and its content's version. */
export function scriptSrc(name: string, body: string): string {
  return `${PASTE_PAGE_PATH}/${name}?v=${version(body)}`;
}

/** A script, kept for good when asked for by its current version. */
export function scriptResponse(body: string, request?: Request): Response {
  const asked = request ? new URL(request.url).searchParams.get("v") : null;
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control":
        asked === version(body) ? CACHE_FOR_GOOD : CACHE_REVALIDATE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
