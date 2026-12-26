import { RIZOM_CLIMATE_BACKGROUNDS as backgrounds } from "@brains/brand-rizom/colors";
import { consoleAppHead } from "@brains/console-theme";
import { DEFAULT_FAVICON_PATH, DEFAULT_FAVICON_SVG } from "@brains/contracts";
import {
  DRAWN_ICONS,
  TOUCH_ICON_PATH,
  drawIconPng,
  type ManifestIcon,
} from "@brains/installable";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { STUDIO_CHAT_ROUTE_PATH } from "./chat-workspace";
import { studioWorkerRegistration, studioWorkerRoutes } from "./studio-worker";

const version = Bun.hash(DEFAULT_FAVICON_SVG + backgrounds.paper).toString(16);
const manifestPath = (base: string): string => `${base}/app.webmanifest`;
const iconUrl = (base: string, path: string): string =>
  `${base}/icons${path}?v=${version}`;

export function studioAppHead(base: string, nonce: string): string {
  const head = consoleAppHead({
    manifest: manifestPath(base),
    icon: iconUrl(base, DEFAULT_FAVICON_PATH),
    touchIcon: iconUrl(base, TOUCH_ICON_PATH),
    backgrounds,
    nonce,
  });
  return head + studioWorkerRegistration(base, nonce);
}

// The lantern is independent of the brain and mount. Draw each size only on
// its first request, sharing the in-flight render with concurrent requests.
const pngs = DRAWN_ICONS.map(({ path, size, opaque, listed }) => {
  let bytes: Promise<Buffer<ArrayBuffer>> | undefined;
  return {
    path,
    size,
    listed,
    read: (): Promise<Buffer<ArrayBuffer>> =>
      (bytes ??= drawIconPng(
        DEFAULT_FAVICON_SVG,
        size,
        opaque ? backgrounds.paper : undefined,
      ).then((png) => Buffer.from(png, "base64"))),
  };
});

const iconCache = "public, max-age=31536000, immutable";

/** The profile and Chat route are live, and readable only after registration. */
export function studioAppRoutes(
  base: string,
  identity: () => { name: string; hasChat: boolean },
): WebRouteDefinition[] {
  const start = base || "/";
  const icons: ManifestIcon[] = [
    {
      src: iconUrl(base, DEFAULT_FAVICON_PATH),
      sizes: "any",
      type: "image/svg+xml",
    },
    ...pngs
      .filter((icon) => icon.listed)
      .map(({ path, size }) => ({
        src: iconUrl(base, path),
        sizes: `${size}x${size}`,
        type: "image/png",
      })),
  ];
  return [
    {
      path: manifestPath(base),
      method: "GET",
      public: true,
      handler: (): Response => {
        const { name, hasChat } = identity();
        return Response.json(
          {
            id: start,
            start_url: start,
            scope: "/",
            display: "standalone",
            name: `${name} Studio`,
            short_name: name,
            theme_color: backgrounds.paper,
            background_color: backgrounds.paper,
            icons,
            shortcuts: [
              { name: "Home", url: start },
              ...(hasChat
                ? [{ name: "Chat", url: STUDIO_CHAT_ROUTE_PATH }]
                : []),
            ],
          },
          {
            headers: {
              "Content-Type": "application/manifest+json",
              "Cache-Control": "no-cache",
            },
          },
        );
      },
    },
    {
      path: `${base}/icons${DEFAULT_FAVICON_PATH}`,
      method: "GET",
      public: true,
      handler: () =>
        new Response(DEFAULT_FAVICON_SVG, {
          headers: {
            "Content-Type": "image/svg+xml",
            "Cache-Control": iconCache,
          },
        }),
    },
    ...pngs.map(({ path, read }): WebRouteDefinition => ({
      path: `${base}/icons${path}`,
      method: "GET",
      public: true,
      handler: async () =>
        new Response(await read(), {
          headers: { "Content-Type": "image/png", "Cache-Control": iconCache },
        }),
    })),
    ...studioWorkerRoutes(base),
  ];
}
