import type { ConsoleJumpDestination } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { entityTypeLabels, type EntityDisplayLabel } from "./config";
import type { StudioPalette, StudioPaletteItem } from "./palette-contract";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import { entityDisplayTitle } from "./entity-display-title";
import { ownView, readWorkEntity } from "./group-notes";
import { getTypeCapabilities } from "./editor-access";
import type { RecentLocations } from "./palette-contract";
import { studioEntityPath, studioWorkspacePath } from "./studio-paths";
import type { StudioPaletteWorkspaceAction } from "@brains/sdk/internal/service-runtime";

/** The fewest letters worth a search; one matches almost everything. */
const MIN_SEARCH = 2;
const MAX_ENTRIES = 6;

/** At most this many pages, so entries stay in view. */
const MAX_PAGES = 8;

function matches(destination: ConsoleJumpDestination, query: string): boolean {
  const needle = query.toLowerCase();
  return [
    destination.title,
    destination.sub ?? "",
    ...(destination.keywords ?? []),
  ].some((text) => text.toLowerCase().includes(needle));
}

function pageItem(
  destination: ConsoleJumpDestination,
  needle: string,
): StudioPaletteItem {
  // When a provider matched, show why its workspace is here.
  const keyword =
    needle && !destination.title.toLowerCase().includes(needle)
      ? destination.keywords?.find((word) =>
          word.toLowerCase().includes(needle),
        )
      : undefined;
  const sub = keyword?.slice(0, 200) ?? destination.sub;
  return {
    id: destination.id,
    title: destination.title,
    ...(sub ? { sub } : {}),
    href: destination.href,
  };
}

/**
 * The palette for one query: the pages the caller may open (the main ones
 * before anything is typed), then the entries a search found. A group with
 * nothing in it is left out.
 */
export function paletteGroups(input: {
  query: string;
  destinations: readonly ConsoleJumpDestination[];
  entries: readonly StudioPaletteItem[];
  actions?: readonly StudioPaletteWorkspaceAction[] | undefined;
  routePath?: string | undefined;
}): StudioPalette {
  const query = input.query.trim();
  const needle = query.toLowerCase();
  const actions = (input.actions ?? [])
    .filter(
      (action) =>
        !needle ||
        action.label.toLowerCase().includes(needle) ||
        action.workspaceLabel.toLowerCase().includes(needle),
    )
    .map((action) => {
      const state = action.query
        ? `?${new URLSearchParams(action.query).toString()}`
        : "";
      const page = `${studioWorkspacePath(input.routePath ?? "", action.workspaceId)}${state}`;
      return {
        id: `${action.workspaceId}:${action.name}`,
        title: action.label,
        sub: action.workspaceLabel,
        // One that asks for something opens its page with its form showing;
        // one that asks for nothing runs from here.
        ...(action.opens
          ? { href: `${page}#action-${action.name}` }
          : {
              href: page,
              run: { workspaceId: action.workspaceId, actionId: action.name },
            }),
      };
    });
  const pages = input.destinations
    .filter((destination) =>
      query ? matches(destination, query) : destination.primary === true,
    )
    .map((destination) => pageItem(destination, needle))
    .sort(
      (a, b) =>
        Number(b.title.toLowerCase() === needle) -
        Number(a.title.toLowerCase() === needle),
    )
    .slice(0, MAX_PAGES);
  return {
    groups: [
      ...(actions.length > 0
        ? [{ id: "actions" as const, label: "Actions", items: actions }]
        : []),
      ...(pages.length > 0
        ? [{ id: "pages" as const, label: "Pages", items: pages }]
        : []),
      ...(input.entries.length > 0
        ? [
            {
              id: "entries" as const,
              label: "Entries",
              items: [...input.entries],
            },
          ]
        : []),
    ],
  };
}

/**
 * The entries a palette query finds, read in the caller's own view. Chat asks
 * for related reading, not incidental matches on the Brain's own identity.
 */
export async function paletteEntries(input: {
  context: StudioContext;
  routePath: string;
  query: string;
  recent?: RecentLocations;
  related?: boolean;
  access: StudioRequestAccess;
  entityDisplay: Partial<Record<string, EntityDisplayLabel>> | undefined;
}): Promise<StudioPaletteItem[]> {
  if (input.recent) {
    const { context, access } = input;
    const matches = await Promise.all(
      input.recent.map(async ({ entityType, id }) => {
        if (!(await getTypeCapabilities(context, entityType, access)))
          return null;
        const work = await readWorkEntity(context, access, { entityType, id });
        return (
          work && {
            id: `${entityType}:${id}`,
            title: entityDisplayTitle(context, work.entity) ?? id,
            sub: entityTypeLabels(entityType, input.entityDisplay?.[entityType])
              .label,
            href: studioEntityPath(input.routePath, entityType, id),
          }
        );
      }),
    );
    return matches.filter((item) => item !== null);
  }
  const query = input.query.trim();
  if (query.length < MIN_SEARCH) return [];
  const results = await input.context.entityService.search({
    query,
    options: {
      limit: MAX_ENTRIES,
      ...(await ownView(input.context, input.access)),
      ...(input.related && { minScore: 0.5 }),
    },
  });
  const entries = input.related
    ? results.filter(
        ({ entity }) =>
          entity.entityType !== "anchor-profile" &&
          entity.entityType !== "brain-character",
      )
    : results;
  // A small library may return nearly everything. Keep close alternatives
  // together, without filling a question's results with much weaker hits.
  const best = entries[0]?.score;
  const matches =
    input.related && best !== undefined
      ? entries.filter(({ score }) => score >= best - 0.03)
      : entries;
  return Promise.all(
    matches.map(async ({ entity }) => ({
      id: `${entity.entityType}:${entity.id}`,
      title: await foundTitle(input, entity),
      sub: entityTypeLabels(
        entity.entityType,
        input.entityDisplay?.[entity.entityType],
      ).label,
      href: studioEntityPath(input.routePath, entity.entityType, entity.id),
    })),
  );
}

/**
 * A search hit comes without its header. A type that keeps its title only
 * there, such as a decision, is read as stored to name it.
 */
async function foundTitle(
  { context, access }: { context: StudioContext; access: StudioRequestAccess },
  hit: BaseEntity,
): Promise<string> {
  const title = entityDisplayTitle(context, hit);
  if (title) return title;
  const { entityType, id } = hit;
  const work = await readWorkEntity(context, access, { entityType, id });
  return (work && entityDisplayTitle(context, work.entity)) ?? id;
}
