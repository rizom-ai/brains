import {
  entityTitle,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import type { Tool } from "@brains/mcp-service";
import {
  convertMarkdownLinks,
  convertWikiLinks,
  type LinkableEntry,
  type MarkdownLinkTarget,
  type WikiLinkConversion,
} from "@brains/utils/wiki-link";
import { z } from "@brains/utils/zod";
import type { SystemServices } from "./types";
import { createConfirmationGate, createSystemTool } from "./tool-helpers";

const convertLinksInputSchema = z.object({
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
});

interface EntryConversion {
  entity: BaseEntity;
  conversion: WikiLinkConversion;
}

const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

const named = (entity: BaseEntity): LinkableEntry => ({
  type: entity.entityType,
  id: entity.id,
  title: entityTitle(entity) ?? entity.id,
});

/** A page address without its trailing slash: `/posts/a/` is `/posts/a`. */
const pagePath = (url: URL): string =>
  decodeURIComponent(url.pathname).replace(/(?<=.)\/+$/, "");

/**
 * What a Markdown link names on this brain: an entry by `type:id`, the
 * address FAQ answers use, or an entry's page on the brain's site, by its
 * path or its full address. Anything else (another site, a page that is no
 * entry, a mail address) names nothing here and is left as written.
 */
function markdownLinkResolver(
  services: SystemServices,
  all: readonly BaseEntity[],
): (href: string) => MarkdownLinkTarget {
  const types = new Set(all.map((entity) => entity.entityType));
  const pages = new Map<string, LinkableEntry[]>();
  let site: string | undefined;
  for (const entity of all) {
    const page = services.pageUrlOf(entity);
    if (!page) continue;
    const url = new URL(page);
    site ??= url.origin;
    const path = pagePath(url);
    pages.set(path, [...(pages.get(path) ?? []), named(entity)]);
  }
  return (href) => {
    const address = /^([a-z][\w-]*):([^\s/#?]+)(?:#(.+))?$/i.exec(href);
    if (address?.[1] && address[2] && types.has(address[1])) {
      const [, type, id, heading] = address;
      return {
        entries: all
          .filter((entity) => entity.entityType === type && entity.id === id)
          .map(named),
        heading,
      };
    }
    if (!site || !(href.startsWith("/") || href.startsWith(`${site}/`)))
      return undefined;
    const url = new URL(href, site);
    const entries = pages.get(pagePath(url));
    if (!entries) return undefined;
    const heading = decodeURIComponent(url.hash.slice(1));
    return { entries, ...(heading ? { heading } : {}) };
  };
}

/**
 * Every entry with a link to another entry, and what converting its links
 * would do. Entries are named by their own title, else their id.
 */
async function planConversion(
  services: SystemServices,
  visibilityScope: BaseEntity["visibility"],
): Promise<EntryConversion[]> {
  const { entityService } = services;
  const all = (
    await Promise.all(
      entityService
        .getEntityTypes()
        // Every entry the caller may see: a list without a scope is public
        // only, and most links sit in team-only notes.
        .map((entityType) =>
          entityService.listEntities({
            entityType,
            options: { filter: { visibilityScope } },
          }),
        ),
    )
  ).flat();
  const byId = new Map<string, LinkableEntry[]>();
  for (const entity of all) {
    byId.set(entity.id, [...(byId.get(entity.id) ?? []), named(entity)]);
  }
  const resolve = markdownLinkResolver(services, all);
  return all
    .filter(
      (entity) =>
        entity.content.includes("[[") || entity.content.includes("]("),
    )
    .map((entity) => {
      const wiki = convertWikiLinks(entity.content, (id) => byId.get(id) ?? []);
      const markdown = convertMarkdownLinks(wiki.content, resolve);
      return {
        entity,
        conversion: {
          content: markdown.content,
          changes: [...wiki.changes, ...markdown.changes],
          unresolved: [...wiki.unresolved, ...markdown.unresolved],
        },
      };
    })
    .filter(
      ({ conversion }) =>
        conversion.changes.length > 0 || conversion.unresolved.length > 0,
    );
}

/** The report a person reviews before anything is written. */
function report(plan: EntryConversion[]): string {
  return plan
    .flatMap(({ entity, conversion }) => {
      const entry = `${entity.entityType}/${entity.id}`;
      return [
        ...conversion.changes.map(
          (change) => `${entry}: ${change.from} → ${change.to}`,
        ),
        ...conversion.unresolved.map(
          (left) => `${entry}: ${left.link} ${left.reason}`,
        ),
      ];
    })
    .join("\n");
}

/**
 * Writes the brain's links to entries in the one form, `[[type/id|words]]`.
 * The first call reports each change and each link it cannot place, and
 * writes nothing; only the confirmed call rewrites, each entry only if it
 * is unchanged since it was read. External links are not touched.
 */
export function createConvertLinksTool(services: SystemServices): Tool {
  const confirmationGate = createConfirmationGate({
    label: "link conversion",
    requestNoun: "the link conversion",
  });

  return createSystemTool(
    "convert-links",
    "Convert this brain's links to entries to the one form, [[type/id|words]]: a short [[id]] gains its type, a link without words gains the entry's title, and a Markdown link to one of this brain's entries (by type:id, or its page on the brain's site) becomes a link to the entry, keeping its words. Links to other brains and other sites are left as written. The first call returns a report of every change and of every link that cannot be placed (no such entry, or an id several types share) and writes nothing; only a confirmed call rewrites. Admin only.",
    convertLinksInputSchema,
    async (input, context) => {
      if ((context.userPermissionLevel ?? "public") !== "admin") {
        return {
          success: false,
          error: "Converting links requires admin permission.",
        };
      }
      const plan = await planConversion(
        services,
        permissionToVisibilityScope(context.userPermissionLevel),
      );
      const changing = plan.filter(
        ({ conversion }) => conversion.changes.length > 0,
      );
      const links = changing.reduce(
        (total, { conversion }) => total + conversion.changes.length,
        0,
      );
      const unplaced = plan.reduce(
        (total, { conversion }) => total + conversion.unresolved.length,
        0,
      );

      if (input.confirmed) {
        const gateError = confirmationGate.validateConfirmed(
          input.confirmationToken,
          input,
        );
        if (gateError) return gateError;
        const written = await Promise.all(
          changing.map(async ({ entity, conversion }) => {
            const result = await services.entityService.updateEntity({
              entity: { ...entity, content: conversion.content },
              options: { expectedContentHash: entity.contentHash },
            });
            return {
              entry: `${entity.entityType}/${entity.id}`,
              links: conversion.changes.length,
              result,
            };
          }),
        );
        const done = written.filter(({ result }) => !result.skipped);
        const changedMeanwhile = written
          .filter(({ result }) => result.skipped)
          .map(({ entry }) => entry);
        return {
          success: true,
          data: {
            entries: done.length,
            links: done.reduce((total, each) => total + each.links, 0),
            changedMeanwhile,
            unplaced,
          },
        };
      }

      if (changing.length === 0) {
        return {
          success: true,
          data: { entries: 0, links: 0, changedMeanwhile: [], unplaced },
        };
      }
      const left =
        unplaced > 0
          ? ` ${plural(unplaced, "link")} cannot be placed and ${unplaced === 1 ? "stays" : "stay"} as ${unplaced === 1 ? "it is" : "they are"}.`
          : "";
      return {
        needsConfirmation: true,
        toolName: "system_convert-links",
        summary: `Convert ${plural(links, "link")} in ${plural(changing.length, "entry", "entries")} to [[type/id|words]]?${left}`,
        preview: report(plan),
        args: confirmationGate.buildArgs((confirmationToken) => ({
          confirmed: true,
          confirmationToken,
        })),
      };
    },
    { visibility: "admin", sideEffects: "writes" },
  );
}
