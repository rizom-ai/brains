import { readImageBytes } from "@brains/image";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

type Reads = Pick<ServiceRuntime, "entityReads">;

/**
 * Where a picture in an issue is served from. The site has a copy only once
 * it was built with a published page that shows the picture, and an issue is
 * published by sending it: in the mail it would be missing. The address holds
 * no provider's name, as mail that was sent keeps it.
 */
const PICTURES_PATH = "/newsletter-pictures";

/** As the site's own copy: the address stays when the bytes change. */
const HEADERS = {
  "Cache-Control": "public, max-age=3600",
  "X-Content-Type-Options": "nosniff",
  // Opened by its address an SVG is a document here: no script of it runs.
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; sandbox",
};

/** A picture anyone may see: one that is not public is in no mail. */
async function publicPicture(
  { entityReads }: Reads,
  id: string,
): Promise<BaseEntity | null> {
  return entityReads.hasEntityType("image")
    ? entityReads.getEntityRaw({ entityType: "image", id })
    : null;
}

/** A picture's address for readers of an issue, when it has one. */
export async function pictureAddress(
  runtime: Reads & Pick<ServiceRuntime, "siteUrl">,
  id: string,
): Promise<string | undefined> {
  if (!runtime.siteUrl || !(await publicPicture(runtime, id))) return undefined;
  return new URL(`${PICTURES_PATH}/${encodeURIComponent(id)}`, runtime.siteUrl)
    .href;
}

export function pictureRoutes(runtime: Reads): WebRouteDefinition[] {
  return [
    {
      path: PICTURES_PATH,
      match: "prefix",
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const id = new URL(request.url).pathname.slice(
          PICTURES_PATH.length + 1,
        );
        const picture = await publicPicture(runtime, decoded(id));
        const read =
          picture && (await readImageBytes(runtime.entityReads, picture));
        return read
          ? new Response(new Uint8Array(read.bytes), {
              headers: { ...HEADERS, "Content-Type": read.mediaType },
            })
          : new Response("Not found", { status: 404 });
      },
    },
  ];
}

/** A name from an address; one that is not encoded well names nothing else. */
export function decoded(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
