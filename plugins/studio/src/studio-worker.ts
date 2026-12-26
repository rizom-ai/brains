import { RIZOM_CLIMATE_BACKGROUNDS as backgrounds } from "@brains/brand-rizom/colors";
import { DEFAULT_FAVICON_SVG } from "@brains/contracts";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";

// Never compete with the public site's root worker, including a Studio
// mounted at / itself. The scope must include the bare mount, not just /…/.
export function studioWorkerRegistration(base: string, nonce: string): string {
  if (!base) return "";
  return `<script nonce="${Bun.escapeHTML(nonce)}" data-scope="${Bun.escapeHTML(base)}">
    if ("serviceWorker" in navigator) {
      const scope = document.currentScript.dataset.scope;
      navigator.serviceWorker.register(scope + "/sw.js", {scope}).catch(function (error) {
        console.warn("Studio offline page unavailable", error);
      });
    }
    </script>`;
}

export function studioWorkerRoutes(base: string): WebRouteDefinition[] {
  if (!base) return [];
  return [
    {
      path: `${base}/sw.js`,
      method: "GET",
      public: true,
      handler: () =>
        new Response(worker, {
          headers: {
            "Content-Type": "text/javascript; charset=utf-8",
            "Cache-Control": "no-cache",
            "Service-Worker-Allowed": base,
          },
        }),
    },
  ];
}

// Ship the page inside the worker. Even an unexpected redirect during install
// cannot put a login page or an authenticated response into Cache Storage.
const offline = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio · Brain unreachable</title>
<style>
body{margin:0;min-height:100dvh;display:grid;place-items:center;background:${backgrounds.paper};color:${backgrounds.instrument};font:1rem/1.5 system-ui,sans-serif}
main{margin:2rem;max-width:25rem}header{display:flex;align-items:center;gap:.75rem;font:600 .875rem monospace}
svg{width:2rem}h1{font:500 clamp(2rem,8vw,3rem)/1.05 Georgia,serif;letter-spacing:-.035em;margin:2rem 0 1rem}
a{display:inline-block;padding:.75rem 1.25rem;margin-top:1rem;border-radius:.5rem;background:${backgrounds.instrument};color:${backgrounds.paper};text-decoration:none;font-weight:600}
a:hover{text-decoration:underline}a:focus-visible{outline-offset:4px}
</style></head><body><main>
<header>${DEFAULT_FAVICON_SVG}Studio</header>
<h1>We can’t reach the brain.</h1><p>Studio needs a connection. Check yours or try again in a moment.</p>
<a href="">Try again</a>
</main></body></html>`;

// One entry per mount. A new worker replaces only this public page and waits
// normally for open editors and streams to finish before taking control.
const worker = `"use strict";
const scope = new URL(self.registration.scope);
const cacheName = "studio-offline-" + scope.pathname;
const page = scope.href + "/offline";
function offline() {
  return new Response(${JSON.stringify(offline)}, {
    status: 503, headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}
  });
}
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.put(page, offline())));
});
// Use a fixed 1, not an unread count: iOS can hide a numberless badge.
// Badging is optional and must never prevent the visible notification.
async function badge() {
  try { await self.navigator?.setAppBadge?.(1); } catch {}
}
// An older worker can still be active while another Studio tab is open.
self.addEventListener("message", event => {
  if (event.data === "studio:can-test-push") event.ports[0]?.postMessage(true);
});
// Only a fixed category crosses the push service. Never render payload text,
// take an action, or navigate to a URL supplied by a push or notification.
self.addEventListener("push", event => {
  const kind = event.data?.text();
  if (kind !== "inbox" && kind !== "approval" && kind !== "assignment" && kind !== "test") return;
  event.waitUntil(Promise.all([
    self.registration.showNotification("Studio", {
      body: kind === "test" ? "Test notification. This device can receive reminders." : "Open Studio to review what needs your attention.",
      icon: scope.href + "/icons/icon-192.png",
      tag: "studio-" + kind, renotify: false, data: kind
    }),
    badge()
  ]));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const kind = event.notification.data;
  const url = kind === "inbox" ? scope.href + "/workspaces/unified-inbox%3Ainbox"
    : kind === "approval" || kind === "assignment" ? scope.origin + "/chat"
    : kind === "test" ? scope.href + "/workspaces/studio%3Aaccount?section=notifications"
    : null;
  if (url) event.waitUntil(self.clients.openWindow(url));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path && path !== "/" && !/^\\/(entities|groups|workspaces|images|documents)(\\/|$)/.test(path)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(page)) || offline();
  }));
});`;
