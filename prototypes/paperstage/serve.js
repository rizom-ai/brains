// Serves the prototype: `bun prototypes/paperstage/serve.js`, then open http://localhost:4321
import { join, normalize } from "node:path";

const root = import.meta.dir;
const port = Number(process.env.PORT ?? 4321);

Bun.serve({
  port,
  async fetch(request) {
    let path = decodeURIComponent(new URL(request.url).pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(root))
      return new Response("Forbidden", { status: 403 });
    const body = Bun.file(file);
    return (await body.exists())
      ? new Response(body, { headers: { "cache-control": "no-store" } })
      : new Response("Not found", { status: 404 });
  },
});

console.log(`Paperstage prototype on http://localhost:${port}`);
