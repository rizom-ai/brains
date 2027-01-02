import {
  entityTitle,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import type { Tool } from "@brains/mcp-service";
import { outsidePeerContent } from "@brains/operation-context";
import {
  convertMarkdownLinks,
  convertWikiLinks,
  findMarkdownLinks,
  type LinkableEntry,
  type MarkdownLinkTarget,
  type WikiLinkConversion,
} from "@brains/utils/wiki-link";
import { getErrorMessage } from "@brains/utils/error";
import { headerlessDocument } from "@brains/utils/markdown-frontmatter";
import { percentDecoded } from "@brains/utils/percent-encoding";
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

const named = (
  services: SystemServices,
  entity: BaseEntity,
): LinkableEntry => ({
  type: entity.entityType,
  id: entity.id,
  title:
    entityTitle(
      entity,
      services.entityService.getEntityReadForm(entity.entityType),
    ) ?? entity.id,
});

/** A person typed the address: a percent sign may be only that. */
const decoded = (address: string): string => percentDecoded(address) ?? address;

/** A page address without its trailing slash: `/posts/a/` is `/posts/a`. */
const pagePath = (url: URL): string =>
  decoded(url.pathname).replace(/(?<=.)\/+$/, "");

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
    pages.set(path, [...(pages.get(path) ?? []), named(services, entity)]);
  }
  return (href) => {
    const address = /^([a-z][\w-]*):([^\s/#?]+)(?:#(.+))?$/i.exec(href);
    if (address?.[1] && address[2] && types.has(address[1])) {
      const [, type, id, heading] = address;
      return {
        entries: all
          .filter((entity) => entity.entityType === type && entity.id === id)
          .map((entity) => named(services, entity)),
        heading,
      };
    }
    if (!site || !(href.startsWith("/") || href.startsWith(`${site}/`)))
      return undefined;
    const url = new URL(href, site);
    const entries = pages.get(pagePath(url));
    if (!entries) return undefined;
    const heading = decoded(url.hash.slice(1));
    return { entries, ...(heading ? { heading } : {}) };
  };
}

/**
 * Whether an entry still reads as its type with this body: what a write
 * checks, asked before writing. A declared type lists its body alone, its
 * fields in metadata, and reads only the whole document: the body is read
 * back under the header the type writes for it, as the write stores it.
 */
function readsBack(
  services: SystemServices,
  entity: BaseEntity,
  content: string,
): boolean {
  try {
    const document =
      services.entityService.getEntityReadForm(entity.entityType) === "document"
        ? content
        : services.entityService.serializeEntity({
            ...entity,
            content: headerlessDocument(content),
          });
    // Validated as the document the write frames, never a body read for a header.
    services.entityRegistry.validateEntity(entity.entityType, {
      ...services.entityService.deserializeEntity(document, entity.entityType),
      ...entity.metadata,
      ...entity,
      content: document,
    });
    return true;
  } catch {
    // The rewritten body no longer parses as its type; the caller leaves it.
    return false;
  }
}

/**
 * An entry's links in the one form. A Markdown link can be part of what
 * the entry's own format stores, such as a FAQ's list of sources, which
 * reads its items back as `[title](reference)`: such a link is kept as
 * written. A link is converted only when the entry still reads back with it
 * converted, each address on its own.
 */
function convertEntry(
  services: SystemServices,
  entity: BaseEntity,
  byId: ReadonlyMap<string, LinkableEntry[]>,
  resolve: (href: string) => MarkdownLinkTarget,
): WikiLinkConversion {
  const wiki = convertWikiLinks(entity.content, (id) => byId.get(id) ?? []);
  const only =
    (hrefs: ReadonlySet<string>): ((href: string) => MarkdownLinkTarget) =>
    (href) =>
      hrefs.has(href) ? resolve(href) : undefined;
  const all = new Set(findMarkdownLinks(wiki.content).map((link) => link.href));
  const whole = convertMarkdownLinks(wiki.content, resolve);
  const accepted = readsBack(services, entity, whole.content)
    ? all
    : [...all].reduce<ReadonlySet<string>>((kept, href) => {
        const trial = new Set([...kept, href]);
        return readsBack(
          services,
          entity,
          convertMarkdownLinks(wiki.content, only(trial)).content,
        )
          ? trial
          : kept;
      }, new Set());
  const markdown = convertMarkdownLinks(wiki.content, only(accepted));
  if (!readsBack(services, entity, markdown.content)) {
    return {
      content: entity.content,
      changes: [],
      unresolved: [
        {
          link: "its links",
          reason: `would no longer read as a ${entity.entityType} converted, so they stay as written`,
        },
      ],
    };
  }
  return {
    content: markdown.content,
    changes: [...wiki.changes, ...markdown.changes],
    unresolved: [...wiki.unresolved, ...markdown.unresolved],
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
          // Each entry is rewritten from itself alone, never from the others.
          outsidePeerContent(() =>
            entityService.listEntities({
              entityType,
              options: { filter: { visibilityScope } },
            }),
          ),
        ),
    )
  ).flat();
  const byId = new Map<string, LinkableEntry[]>();
  for (const entity of all) {
    byId.set(entity.id, [
      ...(byId.get(entity.id) ?? []),
      named(services, entity),
    ]);
  }
  const resolve = markdownLinkResolver(services, all);
  return all
    .filter(
      (entity) =>
        entity.content.includes("[[") || entity.content.includes("]("),
    )
    .map((entity) => ({
      entity,
      conversion: convertEntry(services, entity, byId, resolve),
    }))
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
    "Convert this brain's links to entries to the one form, [[type/id|words]]: a short [[id]] gains its type, a link without words gains the entry's title, and a Markdown link to one of this brain's entries (by type:id, or its page on the brain's site) becomes a link to the entry, keeping its words. Links to other brains and other sites are left as written, and so is a link that is part of what an entry stores, such as a FAQ's list of sources. The first call returns a report of every change and of every link that cannot be placed (no such entry, or an id several types share) and writes nothing; only a confirmed call rewrites. Admin only.",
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
        // Each entry is its own write: one refused write leaves the others
        // written, and the answer names it rather than hiding them.
        const written = await Promise.all(
          changing.map(async ({ entity, conversion }) => {
            const entry = `${entity.entityType}/${entity.id}`;
            const links = conversion.changes.length;
            try {
              const result = await services.entityService.updateEntity({
                entity: { ...entity, content: conversion.content },
                options: {
                  expectedContentHash: entity.contentHash,
                  carriesNoReadContent: true,
                },
              });
              return {
                entry,
                links,
                outcome: result.skipped ? "changed" : "written",
              } as const;
            } catch (error) {
              return {
                entry,
                links,
                outcome: "refused",
                reason: getErrorMessage(error),
              } as const;
            }
          }),
        );
        const done = written.filter(({ outcome }) => outcome === "written");
        const changedMeanwhile = written
          .filter(({ outcome }) => outcome === "changed")
          .map(({ entry }) => entry);
        const refused = written.flatMap((each) =>
          each.outcome === "refused"
            ? [{ entry: each.entry, reason: each.reason }]
            : [],
        );
        return {
          success: true,
          ...(refused.length > 0 && {
            message: `${plural(refused.length, "entry", "entries")} refused the rewrite and kept ${refused.length === 1 ? "its" : "their"} links: ${refused.map(({ entry }) => entry).join(", ")}.`,
          }),
          data: {
            entries: done.length,
            links: done.reduce((total, each) => total + each.links, 0),
            changedMeanwhile,
            refused,
            unplaced,
          },
        };
      }

      if (changing.length === 0) {
        return {
          success: true,
          data: {
            entries: 0,
            links: 0,
            changedMeanwhile: [],
            refused: [],
            unplaced,
          },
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
    {
      visibility: "admin",
      sideEffects: "writes",
      // A one-time migration, run directly: no conversation carries it.
      agentTool: false,
      outputSchema: z.looseObject({
        entries: z.number(),
        links: z.number(),
        unplaced: z.number(),
        changedMeanwhile: z.array(z.string()),
        refused: z.array(z.object({ entry: z.string(), reason: z.string() })),
      }),
    },
  );
}
