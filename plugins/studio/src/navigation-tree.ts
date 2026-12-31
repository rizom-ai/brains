/**
 * Studio's navigation, as one tree. The sidebar, the folded rail, the phone's
 * drawer, the path in the header, the section pages and ⌘K all read this one,
 * so a page has the same place and the same name wherever it is listed.
 *
 * Every page has exactly one place. A section is a page and then its pages:
 * nothing is three levels deep. Pages that show one thing are the tabs of one
 * item (`parts`), and a thing's settings are behind its page's ••• (`menu`).
 */
import type { StudioWorkspaceDescriptor } from "@brains/sdk/internal/service-runtime";
import {
  STUDIO_CHAT_ROUTE_PATH,
  STUDIO_CHAT_WORKSPACE_ID,
} from "./chat-workspace";
import type { StudioMediaCounts } from "./editor-contracts";
import {
  studioCollectionPath,
  studioDocumentsPath,
  studioGroupingPath,
  studioImagesPath,
  studioWorkspacePath,
} from "./studio-paths";

type StudioSection = StudioWorkspaceDescriptor["section"];

/** A section of the menu. What is placed on Account is on the Account page. */
export type StudioArea = Exclude<StudioSection, "account">;

export type NavigationPageKind = "workspace" | "type" | "grouping" | "media";

export interface NavigationPage {
  /** Its address in the tree: the kind and the id. */
  readonly key: string;
  readonly kind: NavigationPageKind;
  readonly id: string;
  readonly label: string;
  /** What the page is for, as a section's map says it. */
  readonly about?: string | undefined;
  /** How many entries it holds. */
  readonly tally?: number | undefined;
}

/** One line of the menu. */
export interface NavigationItem extends NavigationPage {
  /** The pages that together show this one thing, itself first; else none. */
  readonly parts: readonly NavigationPage[];
  /** Its settings, behind •••. */
  readonly menu: readonly NavigationPage[];
}

export interface NavigationSection {
  readonly id: StudioArea;
  readonly label: string;
  /** The page the section opens on. */
  readonly landing: NavigationPage;
  readonly items: readonly NavigationItem[];
  /** Whether the menu lists the items: not where the section is its only page. */
  readonly listed: boolean;
  /** What the section's own page keeps behind •••. */
  readonly menu: readonly NavigationPage[];
  /** Pages of other sections the section's ••• leads to. */
  readonly shortcuts: readonly NavigationPage[];
  /** Pages only the section's own page lists. */
  readonly offMenu: readonly NavigationPage[];
}

export interface NavigationTypeInput {
  readonly entityType: string;
  readonly label: string;
  readonly singularLabel: string;
  readonly isSingleton: boolean;
  readonly classification: string;
  readonly count: number;
  readonly collection?: boolean | undefined;
  readonly containedIn?: string | undefined;
  readonly publishRequires?: readonly string[] | undefined;
}

export interface NavigationWorkspaceInput {
  readonly id: string;
  readonly label: string;
  readonly section: StudioSection;
  readonly description?: string | undefined;
  readonly opens?:
    | {
        readonly entityType: string;
        readonly list?: Readonly<Record<string, string>> | undefined;
      }
    | undefined;
}

export interface NavigationInput {
  readonly types: readonly NavigationTypeInput[];
  readonly workspaces: readonly NavigationWorkspaceInput[];
  readonly groupings: readonly {
    readonly key: string;
    readonly label: string;
  }[];
  readonly mediaCounts: StudioMediaCounts;
}

const workspaceKey = (id: string): string => `workspace:${id}`;
const typeKey = (id: string): string => `type:${id}`;
const GROUPS = "groups";

interface ItemPlan {
  /** Names the item where its parts have names of their own. */
  readonly label?: string;
  readonly about?: string;
  readonly parts: readonly string[];
  readonly menu?: readonly string[];
}

interface SectionPlan {
  readonly id: StudioArea;
  readonly label: string;
  readonly landing: string;
  readonly items: readonly ItemPlan[];
  readonly menu?: readonly string[];
  readonly shortcuts?: readonly {
    readonly key: string;
    readonly label: string;
  }[];
}

/** An item that is one page. */
const only = (key: string): ItemPlan => ({ parts: [key] });

/** The most types the Library's menu lists; All types has every one. */
const LIBRARY_TYPES = 7;

/** The Library's order. A type not named here follows, by name. */
const LIBRARY_ORDER = [
  "note",
  "refined-note",
  "link",
  "post",
  "newsletter",
  "social-post",
  "deck",
  "pamphlet",
  "case-study",
  "book",
  "guide",
  "doc",
];

const ALL_TYPES = workspaceKey("studio:types");
const LINKEDIN_IMPORT = workspaceKey("linkedin-import:linkedin");

/**
 * Where each page Studio knows belongs. A page not named here follows the
 * others of the section it names, so a plugin's page always has one place.
 */
const PLAN: readonly SectionPlan[] = [
  {
    id: "home",
    label: "Home",
    landing: workspaceKey("studio:overview"),
    items: [
      only(workspaceKey("unified-inbox:inbox")),
      only(workspaceKey("comments:comments")),
      only(workspaceKey("studio:history")),
    ],
  },
  {
    id: "work",
    label: "Work",
    landing: workspaceKey("studio:work"),
    items: [
      only(workspaceKey("action-board:board")),
      only(typeKey("action-item")),
      only(workspaceKey("studio:projects")),
      only(typeKey("project")),
      only(workspaceKey("opportunity-agenda:opportunities")),
      only(typeKey("opportunity")),
      only(workspaceKey("calendar:calendar")),
    ],
  },
  {
    id: "library",
    label: "Library",
    landing: workspaceKey("studio:library"),
    items: [
      only(workspaceKey("studio:shared")),
      // The types come here, then everything below.
      only("media:images"),
      only("media:documents"),
      {
        label: "Groups",
        about: "Entries by project, place or any other group.",
        parts: [GROUPS],
        menu: [typeKey("grouping-definitions")],
      },
    ],
    menu: [workspaceKey("studio:cleanup")],
    shortcuts: [{ key: LINKEDIN_IMPORT, label: "Import from LinkedIn" }],
  },
  {
    id: "publish",
    label: "Publishing",
    landing: workspaceKey("studio:publishing"),
    items: [
      only(workspaceKey("content-pipeline:publishing")),
      {
        parts: [workspaceKey("site-builder:site")],
        menu: [
          typeKey("site-info"),
          typeKey("siteInfo"),
          typeKey("settings"),
          // The words on its pages.
          typeKey("site-content"),
          typeKey("ask-content"),
          workspaceKey("studio:appearance"),
        ],
      },
      only(workspaceKey("analytics:traffic")),
    ],
  },
  {
    id: "chat",
    label: "Chat",
    landing: workspaceKey("web-chat:chat"),
    items: [
      {
        parts: [workspaceKey("web-chat:guest-chat")],
        menu: [workspaceKey("public-spend:spending")],
      },
    ],
  },
  {
    id: "brain",
    label: "Brain",
    landing: workspaceKey("studio:brain"),
    items: [
      {
        label: "Identity",
        about: "Who the brain speaks for, its character and its style.",
        parts: [
          typeKey("anchor-profile"),
          typeKey("profile"),
          typeKey("brain-character"),
          typeKey("style-guide"),
        ],
      },
      only(typeKey("skill")),
      only(typeKey("prompt")),
      only(typeKey("playbook")),
      only(typeKey("swot")),
      {
        // Memory shows both; their full lists are behind it.
        parts: [workspaceKey("conversation-memory:memory")],
        menu: [typeKey("decision"), typeKey("insight")],
      },
      only(typeKey("agent")),
      only(workspaceKey("studio:capabilities")),
    ],
  },
  {
    id: "settings",
    label: "Settings",
    landing: workspaceKey("studio:settings"),
    items: [
      only(workspaceKey("admin:administration")),
      {
        label: "Connections",
        parts: [
          workspaceKey("studio:connections"),
          workspaceKey("linkedin-publishing:linkedin"),
          LINKEDIN_IMPORT,
        ],
      },
      only(workspaceKey("studio:models")),
      only(workspaceKey("directory-sync:sync")),
      only(workspaceKey("notifications:notifications")),
      only(workspaceKey("studio:capacity")),
      only(workspaceKey("studio:account")),
    ],
  },
];

/** Names and descriptions for types whose own say too little in a menu. */
const TYPE_WORDS: Record<string, { label?: string; about: string }> = {
  "action-item": { label: "Tasks", about: "What has to be done." },
  opportunity: { about: "Grants, clients and calls you may pursue." },
  "grouping-definitions": {
    label: "Group definitions",
    about: "Which groups there are, and what may be in them.",
  },
  skill: { about: "What the brain says it can do." },
  prompt: { about: "The instructions the brain writes with." },
  playbook: { about: "Steps the brain follows for a recurring job." },
  swot: { label: "Assessments", about: "Strengths, gaps and risks it sees." },
  agent: { about: "Other brains this one knows and talks to." },
};

/** The sections whose own page is worth opening before their pages. */
const KEEPS_LANDING: readonly StudioArea[] = ["home", "library", "chat"];

function workspacePage({
  id,
  label,
  description,
}: NavigationWorkspaceInput): NavigationPage {
  return {
    key: workspaceKey(id),
    kind: "workspace",
    id,
    label,
    ...(description && { about: description }),
  };
}

function typePage(info: NavigationTypeInput): NavigationPage {
  const words = TYPE_WORDS[info.entityType];
  return {
    key: typeKey(info.entityType),
    kind: "type",
    id: info.entityType,
    label: words?.label ?? (info.isSingleton ? info.singularLabel : info.label),
    ...(words && { about: words.about }),
    ...(!info.isSingleton && { tally: info.count }),
  };
}

/** The types with a place outside the Library's list of types. */
export const TYPES_PLACED_ELSEWHERE: ReadonlySet<string> = new Set([
  // Stored files have pages of their own.
  "image",
  "document",
  ...PLAN.flatMap(({ items, menu = [] }) => [
    ...items.flatMap((item) => [...item.parts, ...(item.menu ?? [])]),
    ...menu,
  ]).flatMap((key) =>
    key.startsWith("type:") ? [key.slice("type:".length)] : [],
  ),
]);

/** The types the Library lists, in its order whatever they hold. */
function libraryTypes(input: NavigationInput): NavigationTypeInput[] {
  const elsewhere = new Set([
    ...TYPES_PLACED_ELSEWHERE,
    // A page that is the kind's list as well is listed in its place.
    ...input.workspaces.flatMap(({ opens }) =>
      opens?.list ? [opens.entityType] : [],
    ),
  ]);
  const place = ({
    entityType,
    collection,
    publishRequires,
  }: NavigationTypeInput): number => {
    const named = LIBRARY_ORDER.indexOf(entityType);
    if (named >= 0) return named;
    if (publishRequires && !collection) return LIBRARY_ORDER.length;
    return LIBRARY_ORDER.length + (collection ? 2 : 1);
  };
  return input.types
    .filter(
      (info) =>
        info.classification !== "system" &&
        info.containedIn === undefined &&
        !elsewhere.has(info.entityType),
    )
    .sort(
      (left, right) =>
        place(left) - place(right) || left.label.localeCompare(right.label),
    );
}

/** Studio's sections for one person; one without pages is left out. */
export function navigationTree(input: NavigationInput): NavigationSection[] {
  const library = libraryTypes(input);
  const libraryIds = new Set(library.map(({ entityType }) => entityType));
  const paged = new Set(
    input.workspaces.flatMap(({ opens }) =>
      opens?.list ? [opens.entityType] : [],
    ),
  );
  const workspaces = new Map(
    input.workspaces.map((workspace) => [workspace.id, workspace]),
  );
  // A project has its own page; its stored type is no second place for it.
  if (workspaces.has("studio:projects") || workspaces.has("web-chat:chat"))
    paged.add("project");
  const pages = new Map<string, NavigationPage>([
    ...input.workspaces
      .filter(({ section }) => section !== "account")
      .map((workspace): [string, NavigationPage] => [
        workspaceKey(workspace.id),
        workspacePage(workspace),
      ]),
    ...input.types
      .filter(
        ({ entityType, containedIn }) =>
          containedIn === undefined &&
          !paged.has(entityType) &&
          entityType !== "image" &&
          entityType !== "document",
      )
      .map((info): [string, NavigationPage] => [
        typeKey(info.entityType),
        typePage(info),
      ]),
    ...(["images", "documents"] as const).flatMap(
      (id): [string, NavigationPage][] => {
        const tally = input.mediaCounts[id];
        return tally === undefined
          ? []
          : [
              [
                `media:${id}`,
                {
                  key: `media:${id}`,
                  kind: "media",
                  id,
                  label: id === "images" ? "Images" : "Documents",
                  tally,
                },
              ],
            ];
      },
    ),
  ]);
  const groupings = input.groupings.map(({ key, label }): NavigationPage => ({
    key: `grouping:${key}`,
    kind: "grouping",
    id: key,
    label,
  }));
  const placed = new Set<string>([
    ALL_TYPES,
    ...PLAN.flatMap((plan) => [
      plan.landing,
      ...plan.items.flatMap(({ parts, menu = [] }) => [...parts, ...menu]),
      ...(plan.menu ?? []),
    ]),
  ]);
  const found = (keys: readonly string[]): NavigationPage[] =>
    keys.flatMap((key) =>
      key === GROUPS ? groupings : (pages.get(key) ?? []),
    );
  const itemOf = (page: NavigationPage): NavigationItem => ({
    ...page,
    parts: [],
    menu: [],
  });
  const plannedItems = (plan: ItemPlan): NavigationItem[] => {
    const parts = found(plan.parts);
    const menu = found(plan.menu ?? []);
    const [first] = parts;
    // Without the page they belong to, its settings are pages themselves.
    if (!first) return menu.map(itemOf);
    // Alone, a part goes by its own name: the page it opens has no other.
    const together = parts.length > 1 ? plan : undefined;
    const label = together?.label ?? first.label;
    const about = together?.about ?? first.about;
    return [
      {
        ...first,
        label,
        ...(about && { about }),
        parts: parts.length > 1 ? parts : [],
        menu,
      },
    ];
  };

  return PLAN.flatMap((plan): NavigationSection[] => {
    const planned = plan.items.flatMap(plannedItems);
    const added = input.workspaces
      .filter(
        ({ id, section }) =>
          section === plan.id && !placed.has(workspaceKey(id)),
      )
      .map((workspace) => itemOf(workspacePage(workspace)));
    const menu = found(plan.menu ?? []);
    const shortcuts = (plan.shortcuts ?? []).flatMap(({ key, label }) => {
      const page = pages.get(key);
      return page ? [{ ...page, label }] : [];
    });
    let items = [...planned, ...added];
    let offMenu: NavigationPage[] = [];
    if (plan.id === "library") {
      const shared = planned.filter(({ id }) => id === "studio:shared");
      const shown = library
        .filter(({ entityType, count }) => entityType === "note" || count > 0)
        .slice(0, LIBRARY_TYPES);
      offMenu = library.filter((info) => !shown.includes(info)).map(typePage);
      const allTypes = pages.get(ALL_TYPES);
      items = [
        ...shared,
        ...shown.map((info) => itemOf(typePage(info))),
        ...added,
        ...planned.filter((item) => !shared.includes(item)),
        ...(allTypes && offMenu.length > 0 ? [itemOf(allTypes)] : []),
      ];
    } else if (plan.id === "brain") {
      offMenu = input.types.flatMap(({ entityType, classification }) => {
        const page = pages.get(typeKey(entityType));
        return page &&
          classification === "system" &&
          !libraryIds.has(entityType) &&
          !placed.has(page.key)
          ? [page]
          : [];
      });
      offMenu.sort((left, right) => left.label.localeCompare(right.label));
    }
    const own = pages.get(plan.landing);
    const [first] = items;
    if (KEEPS_LANDING.includes(plan.id) ? !own && !first : !first) {
      const [spare] = [...menu, ...offMenu];
      if (!spare || KEEPS_LANDING.includes(plan.id)) return [];
    }
    // A section of one page is that page: no overview of one thing.
    const single =
      !KEEPS_LANDING.includes(plan.id) &&
      items.length === 1 &&
      menu.length + offMenu.length === 0;
    const landing = single ? (first ?? own) : (own ?? first);
    if (!landing) return [];
    return [
      {
        id: plan.id,
        label: plan.label,
        landing: {
          key: landing.key,
          kind: landing.kind,
          id: landing.id,
          label: landing.label,
          ...(landing.about && { about: landing.about }),
        },
        items,
        listed: !single && items.length > 0,
        menu,
        shortcuts,
        offMenu,
      },
    ];
  });
}

/** Every page of a section once, its own first. */
export function sectionPages(
  section: NavigationSection | undefined,
): NavigationPage[] {
  if (!section) return [];
  const pages = [
    section.landing,
    ...section.items.flatMap((item) => [
      ...(item.parts.length > 0 ? item.parts : [item]),
      ...item.menu,
    ]),
    ...section.menu,
    ...section.offMenu,
  ];
  return pages.filter(
    (page, index) => pages.findIndex(({ key }) => key === page.key) === index,
  );
}

/** Where an open page is: its section, and the menu line it belongs to. */
export interface NavigationPlace {
  readonly section: NavigationSection;
  readonly item?: NavigationItem | undefined;
  readonly page: NavigationPage;
}

export function navigationPlace(
  tree: readonly NavigationSection[],
  key: string | null,
): NavigationPlace | null {
  if (key === null) return null;
  for (const section of tree) {
    const page = sectionPages(section).find((entry) => entry.key === key);
    if (!page) continue;
    const item = section.items.find(
      (entry) =>
        entry.key === key ||
        [...entry.parts, ...entry.menu].some((part) => part.key === key),
    );
    return { section, ...(item && { item }), page };
  }
  return null;
}

/** Where a page is served. */
export function navigationPageHref(
  routePath: string,
  { kind, id }: Pick<NavigationPage, "kind" | "id">,
): string {
  switch (kind) {
    case "workspace":
      return id === STUDIO_CHAT_WORKSPACE_ID
        ? STUDIO_CHAT_ROUTE_PATH
        : studioWorkspacePath(routePath, id);
    case "type":
      return studioCollectionPath(routePath, id);
    case "grouping":
      return studioGroupingPath(routePath, id);
    case "media":
      return id === "images"
        ? studioImagesPath(routePath)
        : studioDocumentsPath(routePath);
  }
}
