import type { StudioPalette } from "../../src/palette-contract";

/** What choosing a palette item does. */
export type PaletteCommand =
  | { kind: "ask-entry" }
  /** Publish the entry being edited, through its own confirmation. */
  | { kind: "publish-entry" }
  | { kind: "ask-brain"; question: string }
  /** A new entry, from the starter it names, if any. */
  | { kind: "create"; entityType: string; starter?: string }
  | { kind: "climate" }
  | { kind: "open"; href: string }
  /** A page's action, run with no input; then its page opens. */
  | { kind: "run"; workspaceId: string; actionId: string; href: string };

export interface PaletteItem {
  id: string;
  title: string;
  sub?: string | undefined;
  kbd?: string | undefined;
  command: PaletteCommand;
}

export interface PaletteSection {
  id: string;
  label: string;
  items: PaletteItem[];
}

/** A starter as the palette offers it. */
export interface PaletteStarter {
  id: string;
  label: string;
  description: string;
}

/** A type as the palette needs it: whether a new entry can be started. */
export interface PaletteType {
  entityType: string;
  singularLabel: string;
  classification: string;
  isSingleton: boolean;
  canCreate: boolean;
  /** What a new entry can start from, as the Library's New offers it. */
  starters?: readonly PaletteStarter[] | undefined;
}

/** Actions shown before anything is typed, so pages stay in view. */
const IDLE_ACTIONS = 4;

/** Recent entries shown before anything is typed. */
const RECENT_SHOWN = 4;

/** An entry opened lately, as the palette lists it. */
export interface PaletteRecent {
  /** `type:id`, to leave out the entry already open. */
  key: string;
  title: string;
  sub?: string | undefined;
  href: string;
}

function matches(title: string, query: string): boolean {
  return title.toLowerCase().includes(query.toLowerCase());
}

/** Keep the server's ordering within equally good title matches. */
function titleRank(title: string, query: string): number {
  const text = title.toLowerCase();
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  return text.includes(query) ? 2 : 3;
}

export const paletteScopes = ["All", "Entries", "Pages", "Actions"] as const;
export type PaletteScope = (typeof paletteScopes)[number];

/** Recent work and shortcuts at rest; when searching, lead with the best match. */
export function paletteSections(input: {
  query: string;
  scope?: PaletteScope;
  types: readonly PaletteType[];
  hasChat: boolean;
  /** The entry being edited, when Ask can be about it. */
  openEntry: {
    typeLabel: string;
    key?: string | undefined;
    /** Its type can be published from here. */
    canPublish?: boolean | undefined;
    /** Ask can be about it; unsaid is yes. */
    canAsk?: boolean | undefined;
  } | null;
  remote: StudioPalette | null;
  /** The entries this browser opened last, most recent first. */
  recent?: readonly PaletteRecent[] | undefined;
}): PaletteSection[] {
  const query = input.query.trim();
  const scope = input.scope ?? "All";
  // Before anything is typed, where the person was last comes first.
  const recent: PaletteItem[] = query
    ? []
    : (input.recent ?? [])
        .filter((entry) => entry.key !== input.openEntry?.key)
        .slice(0, RECENT_SHOWN)
        .map((entry) => ({
          id: `recent:${entry.key}`,
          title: entry.title,
          ...(entry.sub !== undefined && { sub: entry.sub }),
          command: { kind: "open" as const, href: entry.href },
        }));
  // What can be done with the open entry, from what its type can do.
  const open = input.openEntry;
  const forOpen: PaletteItem[] = open
    ? [
        ...(input.hasChat && open.canAsk !== false
          ? [
              {
                id: "ask-entry",
                title: `Ask about this ${open.typeLabel}`,
                kbd: "⌘J",
                command: { kind: "ask-entry" as const },
              },
            ]
          : []),
        ...(open.canPublish
          ? [
              {
                id: "publish-entry",
                title: `Publish this ${open.typeLabel}`,
                command: { kind: "publish-entry" as const },
              },
            ]
          : []),
      ].filter((item) => !query || matches(item.title, query))
    : [];
  const creatable = input.types.filter(
    (type) =>
      type.canCreate && !type.isSingleton && type.classification !== "system",
  );
  // Each type's empty entry, with its starters' entries beside it once
  // something is typed, as the Library's New offers them.
  const creates: PaletteItem[] = creatable.map(emptyEntry);
  const startedCreates: PaletteItem[] = creatable.flatMap((type) => [
    ...(type.starters ?? []).map((starter): PaletteItem => ({
      id: `create:${type.entityType}:${starter.id}`,
      title: `New ${noun(type)}: ${starter.label}`,
      sub: starter.description,
      command: {
        kind: "create",
        entityType: type.entityType,
        starter: starter.id,
      },
    })),
    emptyEntry(type),
  ]);
  const climate: PaletteItem = {
    id: "climate",
    title: "Switch light and dark",
    command: { kind: "climate" },
  };
  const actions: PaletteItem[] = query
    ? [...startedCreates, climate].filter(
        (item) =>
          matches(item.title, query) ||
          (item.sub !== undefined && matches(item.sub, query)),
      )
    : [
        ...(scope === "Actions" ? creates : creates.slice(0, IDLE_ACTIONS - 1)),
        climate,
      ];
  const remote: PaletteSection[] = (input.remote?.groups ?? []).map(
    (group) => ({
      id: group.id,
      label: group.label,
      items: group.items.map((item): PaletteItem => ({
        id: `${group.id}:${item.id}`,
        title: item.title,
        sub: item.sub,
        command: item.run
          ? { kind: "run", ...item.run, href: item.href }
          : { kind: "open", href: item.href },
      })),
    }),
  );
  // What the pages offer joins the palette's own actions, after them.
  const pageActions = remote
    .filter((section) => section.id === "actions")
    .flatMap((section) => section.items);
  const allActions = [...actions, ...pageActions];
  const sections = [
    { id: "recent", label: "Recent", items: recent },
    ...(forOpen.length > 0 && input.openEntry
      ? [
          {
            id: "for-open",
            label: `For this ${input.openEntry.typeLabel}`,
            items: forOpen,
          },
        ]
      : []),
    ...(allActions.length > 0
      ? [{ id: "actions", label: "Actions", items: allActions }]
      : []),
    ...remote.filter((section) => section.id !== "actions"),
  ].filter(({ id, items }) => {
    if (!items.length) return false;
    if (scope === "Entries") return id === "entries" || id === "recent";
    if (scope === "Actions") return id === "actions" || id === "for-open";
    return scope === "All" || id === "pages";
  });
  if (!query) return sections;

  const needle = query.toLowerCase();
  const rank = (item: PaletteItem): number =>
    item.sub?.toLowerCase() === needle ? 0 : titleRank(item.title, needle);
  // Prefer opening over acting on a tie. Keep the order of each type's
  // starters and the server's ordering of equally relevant search hits.
  const destination = (section: PaletteSection): boolean =>
    section.id === "pages" || section.id === "entries";
  for (const section of sections) {
    if (destination(section)) section.items.sort((a, b) => rank(a) - rank(b));
  }
  sections.sort(
    (a, b) =>
      Math.min(...a.items.map(rank)) - Math.min(...b.items.map(rank)) ||
      Number(destination(b)) - Number(destination(a)),
  );
  if (input.hasChat && scope === "All") {
    sections.push({
      id: "chat",
      label: "Chat",
      items: [
        {
          id: "ask-brain",
          title: `Ask your brain “${query}”`,
          command: { kind: "ask-brain", question: query },
        },
      ],
    });
  }
  return sections;
}

/** The next item to highlight, wrapping at either end; -1 when none. */
export function stepActive(
  index: number,
  delta: number,
  count: number,
): number {
  if (count === 0) return -1;
  return (((index + delta) % count) + count) % count;
}

/** What one entry of a type is called, in a sentence. */
function noun(type: PaletteType): string {
  return type.singularLabel.toLowerCase();
}

/** A type's empty entry; beside starters, it says it is the empty one. */
function emptyEntry(type: PaletteType): PaletteItem {
  return {
    id: `create:${type.entityType}`,
    title: `New ${noun(type)}`,
    ...((type.starters?.length ?? 0) > 0 && { sub: `Empty ${noun(type)}` }),
    command: { kind: "create", entityType: type.entityType },
  };
}
