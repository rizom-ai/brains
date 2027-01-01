import { afterEach, expect, it } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import {
  dashboardAppearancePath,
  defaultDashboardAppearance,
} from "@brains/contracts/dashboard-appearance";
import type { Shell } from "@brains/core";
import { stageImageEntity } from "@brains/image";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { GIF, PNG } from "./helpers/binary-asset-fixture";
import { createFullPresetApp } from "./helpers/full-preset-app";

const ORIGIN = "https://brain.test";

let app: App | undefined;
let directory = "";
afterEach(async () => {
  await app?.stop();
  await rm(directory, { recursive: true, force: true });
});

/**
 * Under the package, not the system temp dir: the site's stylesheet imports
 * Tailwind, which resolves from the build's own directory.
 */
async function bootBrain(): Promise<Shell> {
  const cache = join(import.meta.dir, "..", ".cache");
  await mkdir(cache, { recursive: true });
  directory = await mkdtemp(join(cache, "files-follow-"));
  app = createFullPresetApp(directory);
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  return app.getShell();
}

it("shows a library picture on the site and the dashboard whoever else shows it, and never one from a private entry", async () => {
  const shell = await bootBrain();
  const service = shell.getEntityService();
  const write = async (
    entityType: string,
    id: string,
    fields: Record<string, unknown>,
    body: string,
  ): Promise<void> => {
    await service.createEntityFromMarkdown({
      input: { entityType, id, markdown: generateMarkdown(fields, body) },
    });
  };
  const image = async (
    id: string,
    bytes: Buffer,
    source: { sourceEntityType?: string; sourceEntityId?: string } = {},
  ): Promise<void> => {
    const staged = await stageImageEntity(
      service,
      { bytes },
      { title: id, ...source },
    );
    await service.createEntity({
      entity: { ...staged.entity, id },
      stagedAsset: staged.stagedAsset,
    });
  };
  // The logo and the portrait were put in the library by themselves.
  await image("garden-logo", PNG);
  await image("portrait", GIF);
  const shown =
    "![Me](entity://image/portrait)\n\n![Scan](entity://image/diary-scan)";
  await write(
    "note",
    "diary",
    { title: "Diary", visibility: "restricted", coverImageId: "portrait" },
    `${shown}\n\n![Logo](entity://image/garden-logo)`,
  );
  await image("diary-scan", PNG, {
    sourceEntityType: "note",
    sourceEntityId: "diary",
  });
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const call = async (
    path: string,
    init: { method: "GET" } | { method: "POST"; body: string },
  ): Promise<Response> => {
    const url = new URL(path, ORIGIN);
    const route = shell
      .getPluginWebRoutes()
      .find(
        ({ fullPath, definition }) =>
          fullPath === url.pathname && definition.method === init.method,
      );
    if (!route) throw new Error(`No ${init.method} ${path}`);
    return route.definition.handler(
      new Request(url, {
        ...init,
        // Only the settings are an Admin's; anyone sees the dashboard.
        ...(init.method === "POST" && {
          headers: {
            "Content-Type": "application/json",
            Origin: ORIGIN,
            Cookie: cookie.split(";")[0] ?? "",
          },
        }),
      }),
    );
  };
  const choose = async (logoId: string, revision: number): Promise<number> =>
    (
      await call(dashboardAppearancePath, {
        method: "POST",
        body: JSON.stringify({
          ...defaultDashboardAppearance,
          coverId: "portrait",
          logoId,
          revision,
        }),
      })
    ).status;
  const served = async (slot: string, revision: number): Promise<string> => {
    const response = await call(
      `${dashboardAppearancePath}/image?slot=${slot}&revision=${revision}`,
      { method: "GET" },
    );
    return Buffer.from(await response.arrayBuffer()).toString("base64");
  };
  expect(await choose("diary-scan", 0)).toBe(400);
  expect(await choose("garden-logo", 0)).toBe(200);
  expect(await served("logo", 1)).toBe(PNG.toString("base64"));
  expect(await served("cover", 1)).toBe(GIF.toString("base64"));
  expect(await choose("portrait", 1)).toBe(200);
  expect(await served("logo", 2)).toBe(GIF.toString("base64"));

  // A public post shows the portrait, and the scan that is the diary's.
  await write(
    "post",
    "garden",
    {
      title: "The garden",
      slug: "garden",
      status: "published",
      publishedAt: "2025-11-20T00:00:00.000Z",
      excerpt: "A garden",
      author: "Alex",
      coverImageId: "portrait",
    },
    shown,
  );

  const build = shell
    .getJobQueueService()
    .getHandler("site-builder:site-build");
  const progress = CallbackProgressReporter.from(async () => {});
  if (!build || !progress) throw new Error("The brain builds no site");
  const outputDir = join(directory, "site-production");
  expect(
    await build.process(
      { environment: "production", outputDir },
      "production-build",
      progress,
      new AbortController().signal,
    ),
  ).toMatchObject({ success: true });
  expect((await readdir(join(outputDir, "images"))).sort()).toEqual([
    "portrait.gif",
  ]);
  const page = await readFile(
    join(outputDir, "posts/garden/index.html"),
    "utf8",
  );
  expect(page).toContain('src="/images/portrait.gif"');
  expect(page).not.toContain("/images/diary-scan");
}, 120_000);
