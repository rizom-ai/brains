import { MCP_INTERACTION_ID, WEBDAV_INTERACTION_ID } from "@brains/contracts";
import { studioAssetManifestSchema } from "../src/ui-assets";
import { createTempDataDir, type MockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { RegisteredWebRoute } from "@brains/plugins";
import type { z } from "@brains/utils/zod";
import {
  createEditorTestShell,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
} from "./editor-api-fixture";

async function readAssetManifest(): Promise<
  z.output<typeof studioAssetManifestSchema>
> {
  return studioAssetManifestSchema.parse(
    await Bun.file(
      new URL("../dist/ui/studio-asset-manifest.json", import.meta.url),
    ).json(),
  );
}
function mcpInteraction(): Parameters<MockShell["registerInteraction"]>[0] {
  return {
    id: MCP_INTERACTION_ID,
    pluginId: "mcp",
    label: "MCP",
    href: "/mcp",
    kind: "protocol",
    visibility: "trusted",
  };
}

function webdavInteraction(): Parameters<MockShell["registerInteraction"]>[0] {
  return {
    id: WEBDAV_INTERACTION_ID,
    pluginId: "webdav",
    label: "Drive",
    href: "/dav/",
    kind: "protocol",
    visibility: "trusted",
  };
}

describe("studio editor shell", () => {
  it("redirects to passkey login without a session", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login?return_to=%2Fstudio");
  });

  it("serves the editor shell with an auth session", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const manifest = await readAssetManifest();
    expect(html).toContain(`/studio/assets/${manifest.entrypoints.script}`);
    expect(html).toContain(`/studio/assets/${manifest.entrypoints.stylesheet}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).not.toContain("sveltia");
    expect(html).toContain('rel="manifest" href="/studio/app.webmanifest"');
  });

  it("refuses to be framed, so no other site can overlay a click on Studio", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
  });

  it("runs only the scripts Studio ships, and posts forms only here or to this computer", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const open = (): Promise<Response> | Response =>
      findRoute(plugin, "/studio").handler(apiRequest("/studio", { cookie }));

    const response = await open();
    const policy = response.headers.get("content-security-policy") ?? "";
    const directives = new Map(
      policy.split("; ").map((directive) => {
        const [name = "", ...sources] = directive.split(" ");
        return [name, sources];
      }),
    );
    const nonce = /'nonce-([\w-]{36})'/.exec(policy)?.[1];
    expect(directives.get("script-src")).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
    ]);
    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("connect-src")).toEqual(["'self'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'none'"]);
    // `brain vault` waits on this computer for the app password Connect posts.
    expect(directives.get("form-action")).toEqual([
      "'self'",
      "http://127.0.0.1:*",
      "http://localhost:*",
    ]);
    // The Site page frames the preview, whatever its address; documents are blobs.
    expect(directives.get("frame-src")).toEqual([
      "'self'",
      "blob:",
      "http:",
      "https:",
    ]);

    const html = await response.text();
    const inline = html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? [];
    expect(inline.length).toBeGreaterThan(0);
    expect(inline.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual(
      [],
    );
    // Every page has a nonce of its own.
    expect((await open()).headers.get("content-security-policy")).not.toBe(
      policy,
    );
  });

  it("serves native Studio Chat at the canonical /chat URL without redirecting", async () => {
    const shell = createEditorTestShell();
    const getPluginWebRoutes = shell.getPluginWebRoutes.bind(shell);
    shell.getPluginWebRoutes = (): RegisteredWebRoute[] => [
      ...getPluginWebRoutes(),
      {
        pluginId: "web-chat",
        fullPath: "/api/chat",
        definition: {
          path: "/api/chat",
          method: "POST",
          role: "chat-api",
          public: true,
          handler: (_request: Request): Response => new Response(),
        },
      },
      {
        pluginId: "web-chat",
        fullPath: "/api/chat/actions",
        definition: {
          path: "/api/chat/actions",
          method: "POST",
          public: true,
          handler: (_request: Request): Response => new Response(),
        },
      },
    ];
    shell.addPlugin({
      id: "web-chat",
      version: "0.0.0-test",
      type: "interface",
      packageName: "@brains/web-chat",
      register: async () => ({ tools: [], resources: [] }),
    });
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/chat").handler(
      apiRequest("/chat?session=thread-1", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('rel="manifest" href="/studio/app.webmanifest"');
    const manifest = await findRoute(plugin, "/studio/app.webmanifest").handler(
      apiRequest("/studio/app.webmanifest"),
    );
    expect(await manifest.json()).toMatchObject({
      shortcuts: [
        { name: "Home", url: "/studio" },
        { name: "Chat", url: "/chat" },
      ],
    });
    expect(html).toContain(
      `/studio/assets/${(await readAssetManifest()).entrypoints.script}`,
    );
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).not.toContain('class="console-strip"');
    expect(html).not.toContain("data-console-surface=");
    expect(html).toContain(
      'href="/logout?return_to=%2Fchat%3Fsession%3Dthread-1"',
    );
  });

  it("serves the Account view inside the shell to an active Public session", async () => {
    const shell = createEditorTestShell();
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-account-view-"),
    });
    await authPlugin.register(shell);
    const person = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Public account holder",
      role: "public",
      status: "active",
    });
    const session = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession(person.userId);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", {
        cookie: session.cookie,
      }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).toContain(
      'data-studio-principal-name="Public account holder"',
    );
    expect(html).toContain('data-studio-principal-role="public"');
  });

  it("gives the Account view the brain's MCP address when MCP serves over HTTP", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).toContain(
      'data-studio-mcp-url="https://yeehaa.io/mcp"',
    );
  });

  it("builds the MCP address from the forwarded public origin", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const request = new Request(
      "http://internal:8080/studio/workspaces/studio%3Aaccount",
      {
        headers: {
          Cookie: cookie,
          "X-Forwarded-Proto": "https",
          "X-Forwarded-Host": "yeehaa.io",
        },
      },
    );

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      request,
    );

    expect(await response.text()).toContain(
      'data-studio-mcp-url="https://yeehaa.io/mcp"',
    );
  });

  it("gives the Account view the brain's drive address when the WebDAV plugin serves one", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(webdavInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).toContain(
      'data-studio-dav-url="https://yeehaa.io/dav/"',
    );
  });

  it("omits the drive address without the WebDAV plugin", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).not.toContain("data-studio-dav-url");
  });

  it("omits the MCP address without an HTTP MCP interface", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).not.toContain("data-studio-mcp-url");
  });

  it("omits the MCP address for a person whose role cannot use it", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-account-mcp-"),
    });
    await authPlugin.register(shell);
    const person = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Public account holder",
      role: "public",
      status: "active",
    });
    const session = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession(person.userId);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", {
        cookie: session.cookie,
      }),
    );

    expect(await response.text()).not.toContain("data-studio-mcp-url");
  });

  it("serves the authenticated shell for a deep entity route", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/entities").handler(
      apiRequest("/studio/entities/note/journal%2Fday-one", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).toContain(
      'href="/logout?return_to=%2Fstudio%2Fentities%2Fnote%2Fjournal%252Fday-one"',
    );
  });

  it("registers the editor asset route", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const manifest = await readAssetManifest();
    const assetRoute = findRoute(plugin, "/studio/assets");
    expect(assetRoute.match).toBe("prefix");

    const response = await assetRoute.handler(
      apiRequest(`/studio/assets/${manifest.entrypoints.script}`),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    for (const path of [
      "app.js",
      "app.css",
      "studio-app-obsolete.js",
      "studio-app.js",
    ]) {
      const missing = await assetRoute.handler(
        apiRequest(`/studio/assets/${path}`),
      );
      expect(missing.status).toBe(404);
      expect(missing.headers.get("cache-control")).toBe("no-store");
    }
    const css = await assetRoute.handler(
      apiRequest(`/studio/assets/${manifest.entrypoints.stylesheet}`),
    );
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");

    // Rebuilds/cache restores can retain older chunks. Test a published asset,
    // not an arbitrary obsolete file that the manifest correctly refuses.
    const accountChunk = Object.keys(manifest.assets).find((asset) =>
      /^studio-chunks\/account-view-.*\.js$/.test(asset),
    );
    if (!accountChunk) throw new Error("Missing built Account chunk");
    const chunkResponse = await assetRoute.handler(
      apiRequest(`/studio/assets/${accountChunk}`),
    );
    expect(chunkResponse.status).toBe(200);
    expect(chunkResponse.headers.get("content-type")).toContain(
      "text/javascript",
    );

    const traversal = await assetRoute.handler(
      apiRequest("/studio/assets/%2F..%2Fpackage.json"),
    );
    expect(traversal.status).toBe(404);
  });
});
