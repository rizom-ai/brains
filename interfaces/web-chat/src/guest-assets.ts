import { ASK_BOX_SCRIPT_PATH } from "@brains/contracts";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { join } from "path";
import {
  ASK_BOX_BOOT_PATH,
  ASK_BOX_LOADER_SCRIPT,
  ASK_BOX_VERSION_PATH,
  askBoxBootScript,
} from "./ask-box-boot";
import { guestPageStyles, uiAssetDirectory } from "./chat-page";

/**
 * The Ask box and guest chat assets: the boot and loader scripts, the built
 * bundles and the page styles, each served only while guest chat may be
 * reached from where the request came.
 */
export class GuestAssets {
  private readonly canServeGuestAssets: (request: Request) => Promise<boolean>;

  constructor(canServeGuestAssets: (request: Request) => Promise<boolean>) {
    this.canServeGuestAssets = canServeGuestAssets;
  }

  routes(): WebRouteDefinition[] {
    const routes: WebRouteDefinition[] = [];
    for (const extension of ["js", "css"] as const) {
      routes.push({
        path: `/ask/assets/dashboard.${extension}`,
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? this.handleBuiltUiFile(
                join(uiAssetDirectory, `dashboard.${extension}`),
                extension === "js"
                  ? "text/javascript; charset=utf-8"
                  : "text/css; charset=utf-8",
              )
            : new Response("Not found", {
                status: 404,
                headers: { "Cache-Control": "no-store" },
              }),
      });
    }
    const notFound = (): Response =>
      new Response("Not found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    routes.push(
      {
        path: ASK_BOX_SCRIPT_PATH,
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? new Response(ASK_BOX_LOADER_SCRIPT, {
                headers: {
                  "Content-Type": "text/javascript; charset=utf-8",
                  "Cache-Control": "no-cache",
                },
              })
            : notFound(),
      },
      {
        path: ASK_BOX_VERSION_PATH,
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? Response.json(
                { version: await this.guestAssetVersion() },
                { headers: { "Cache-Control": "no-store" } },
              )
            : notFound(),
      },
      {
        path: ASK_BOX_BOOT_PATH,
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? new Response(askBoxBootScript(await this.guestAssetVersion()), {
                headers: { "Content-Type": "text/javascript; charset=utf-8" },
              })
            : notFound(),
      },
    );
    for (const extension of ["js", "css"] as const) {
      routes.push({
        path: `/ask/assets/ask.${extension}`,
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? this.handleBuiltUiFile(
                join(uiAssetDirectory, `ask.${extension}`),
                extension === "js"
                  ? "text/javascript; charset=utf-8"
                  : "text/css; charset=utf-8",
              )
            : new Response("Not found", {
                status: 404,
                headers: { "Cache-Control": "no-store" },
              }),
      });
    }
    routes.push({
      path: "/ask/assets/guest.js",
      method: "GET",
      public: true,
      preview: true,
      handler: async (request): Promise<Response> =>
        (await this.canServeGuestAssets(request))
          ? this.handleBuiltUiFile(
              join(uiAssetDirectory, "guest.js"),
              "text/javascript; charset=utf-8",
            )
          : new Response("Not found", {
              status: 404,
              headers: { "Cache-Control": "no-store" },
            }),
    });
    routes.push(
      {
        path: "/ask/assets/page.css",
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? new Response(guestPageStyles, {
                headers: { "Content-Type": "text/css; charset=utf-8" },
              })
            : new Response("Not found", {
                status: 404,
                headers: { "Cache-Control": "no-store" },
              }),
      },
      {
        path: "/ask/assets/guest.css",
        method: "GET",
        public: true,
        preview: true,
        handler: async (request): Promise<Response> =>
          (await this.canServeGuestAssets(request))
            ? this.handleBuiltUiFile(
                join(uiAssetDirectory, "guest.css"),
                "text/css; charset=utf-8",
              )
            : new Response("Not found", {
                status: 404,
                headers: { "Cache-Control": "no-store" },
              }),
      },
    );
    return routes;
  }

  private guestAssetVersionPromise: Promise<string> | undefined;

  /**
   * Names this build of the Ask box: its boot and the guest bundle it loads.
   * A release changes it, so their versioned addresses are never served from
   * an older cache. A failed read is not kept: the next request reads again.
   */
  private guestAssetVersion(): Promise<string> {
    this.guestAssetVersionPromise ??= Promise.all(
      [
        join(uiAssetDirectory, "guest.js"),
        join(uiAssetDirectory, "guest.css"),
      ].map(async (path) => {
        const file = Bun.file(path);
        return (await file.exists()) ? file.text() : "";
      }),
    )
      .then((files) =>
        Bun.hash([askBoxBootScript(""), ...files].join("\0")).toString(36),
      )
      .catch((error: unknown) => {
        this.guestAssetVersionPromise = undefined;
        throw error;
      });
    return this.guestAssetVersionPromise;
  }

  private async handleBuiltUiFile(
    path: string,
    contentType: string,
  ): Promise<Response> {
    const file = Bun.file(path);
    if (!(await file.exists())) {
      return new Response("Web chat UI asset not built", { status: 404 });
    }

    return new Response(file, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-cache",
      },
    });
  }
}
