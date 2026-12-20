import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  siteBuildStagingContract,
  type SiteBuildStagingPayload,
} from "@brains/contracts";
import { feedItemSchema, renderRssFeed } from "@brains/site-composition";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type {
  AnyEntityDefinition,
  EntityOf,
} from "./entity-definition-contract";
import type { EntityFeedDeclaration } from "./entity-publishing-contract";
import { parseDefinitionEntity } from "./entity-schema";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";

/** A declared type's syndication feed, written into every site build. */

/** A feed path stays inside the build output: relative, no parent steps. */
export const feedPathSchema: z.ZodString = z
  .string()
  .min(1)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.includes("\\") &&
      path.split("/").every((segment) => segment !== "" && segment !== ".."),
    { message: "A feed path is relative to the build output" },
  );

/** Builds run in the worker, so every process answers. */
export function answerFeedStaging(
  host: DeclaredEntityHost,
  feed: EntityFeedDeclaration<EntityOf<AnyEntityDefinition>> | undefined,
): Release[] {
  if (!feed) return [];
  return [
    host
      .context()
      .messaging.answer(
        siteBuildStagingContract,
        (payload) => stageFeed(host, feed, payload),
        { everyProcess: true },
      ),
  ];
}

/**
 * Write this type's feed into the staged build. A failure is reported
 * rather than thrown, so the build fails and keeps the previous generation
 * instead of publishing one without the feed.
 */
async function stageFeed(
  host: DeclaredEntityHost,
  feed: EntityFeedDeclaration<EntityOf<AnyEntityDefinition>>,
  payload: SiteBuildStagingPayload,
): Promise<void> {
  try {
    await writeFeed(host, feed, payload);
  } catch (error) {
    host.logger().error(`Failed to write the ${host.entityType} feed`, error);
    payload.reportFailure(
      `${host.entityType} feed generation failed: ${getErrorMessage(error)}`,
    );
  }
}

async function writeFeed(
  host: DeclaredEntityHost,
  feed: EntityFeedDeclaration<EntityOf<AnyEntityDefinition>>,
  payload: SiteBuildStagingPayload,
): Promise<void> {
  // A preview carries everything so an author sees unpublished work in
  // place; a production build carries what the type counts as published.
  const stored = await host.context().entityService.listEntities({
    entityType: host.entityType,
    options: {
      limit: 1000,
      publishedOnly: payload.environment === "production",
    },
  });
  const build = Object.freeze({ environment: payload.environment });
  const items = stored.flatMap((entity) => {
    const item = feed.toItem(
      parseDefinitionEntity(host.definition, entity),
      build,
    );
    if (!item) return [];
    // Readers show HTML: each body as the site renders it.
    const parsed = feedItemSchema.parse(item);
    return [{ ...parsed, content: payload.renderMarkdown(parsed.content) }];
  });
  if (items.length === 0) return;

  // The channel links the site as configured and the feed hangs off it;
  // item links join the site and the route with one slash. This is the
  // feed the blog plugin class wrote, byte for byte.
  const siteUrl = payload.siteConfig.url ?? "https://example.com";
  const siteRoot = siteUrl.replace(/\/+$/u, "");
  const xml = renderRssFeed(
    items,
    {
      title: payload.siteConfig.title ?? feed.title ?? "Feed",
      description:
        payload.siteConfig.description ?? feed.description ?? "Latest updates",
      link: siteUrl,
      selfLink: `${siteUrl}/${feed.path}`,
    },
    (item) =>
      `${siteRoot}/${payload
        .generateEntityUrl(host.entityType, item.slug)
        .replace(/^\/+/u, "")}`,
  );
  const target = join(payload.outputDir, feed.path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, xml, "utf8");
}
