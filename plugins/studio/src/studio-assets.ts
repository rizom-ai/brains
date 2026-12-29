import { join } from "node:path";
import type { z } from "@brains/utils/zod";
import { studioAssetManifestSchema, studioAssetPathSchema } from "./ui-assets";

// Studio and web-chat share dist/ui in the bundled @rizom/brain. Studio's
// generated manifest maps its public asset names to package-owned files.
const uiAssetDirectory = join(import.meta.dir, "..", "dist", "ui");
const uiAssetManifestFile = join(
  uiAssetDirectory,
  "studio-asset-manifest.json",
);
export async function readStudioAssetManifest(): Promise<
  z.output<typeof studioAssetManifestSchema>
> {
  return studioAssetManifestSchema.parse(
    await Bun.file(uiAssetManifestFile).json(),
  );
}

function isSafeStudioAssetPath(value: string): boolean {
  return studioAssetPathSchema.safeParse(value).success;
}

/** One bundled Studio UI file, by the public name its manifest gives it. */
export async function serveStudioAsset(
  request: Request,
  assetPrefix: string,
): Promise<Response> {
  const notFound = (): Response =>
    new Response("Studio UI asset not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(`${assetPrefix}/`)) {
    return notFound();
  }

  let publicPath: string;
  try {
    publicPath = decodeURIComponent(pathname.slice(assetPrefix.length + 1));
  } catch {
    return notFound();
  }
  if (!isSafeStudioAssetPath(publicPath)) {
    return notFound();
  }

  let manifest: z.output<typeof studioAssetManifestSchema>;
  try {
    manifest = await readStudioAssetManifest();
  } catch {
    // Missing builds fail closed, without caching the temporary error.
    return notFound();
  }

  const relativeFile = manifest.assets[publicPath];
  if (!relativeFile || !isSafeStudioAssetPath(relativeFile)) {
    return notFound();
  }
  const file = Bun.file(join(uiAssetDirectory, relativeFile));
  if (!(await file.exists())) {
    return notFound();
  }
  return new Response(file, {
    headers: {
      "Content-Type": relativeFile.endsWith(".map")
        ? "application/json; charset=utf-8"
        : relativeFile.endsWith(".css")
          ? "text/css; charset=utf-8"
          : "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
