import {
  paperstageScript,
  paperstageWorkshop,
} from "@brains/paperstage-format";
import { PAGE_HEADERS } from "./page";
import { scriptResponse, scriptSrc } from "./scripts";

/** The workshop is a local-only editor. No drafts are uploaded. Serve the
 * packaged examples, not arbitrary files or the brain's private artwork. */
export function workshopResponse(
  segment: string,
  request: Request,
): Response | undefined {
  if (segment === "workshop") {
    const html = paperstageWorkshop.html
      .replace("./paperstage.js", scriptSrc("paperstage.js", paperstageScript))
      .replace(
        "./workshop.js",
        scriptSrc("workshop.js", paperstageWorkshop.script),
      );
    return new Response(html, { headers: PAGE_HEADERS });
  }
  if (segment === "workshop.js")
    return scriptResponse(paperstageWorkshop.script, request);
  if (!segment.startsWith("art/")) return undefined;
  const name = segment.slice(4);
  const { art } = paperstageWorkshop;
  if (!Object.hasOwn(art, name))
    return new Response("Not found", { status: 404 });
  const data = art[name];
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Uint8Array.fromBase64(data), {
    headers: {
      "Content-Type": name.endsWith(".svg") ? "image/svg+xml" : "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
