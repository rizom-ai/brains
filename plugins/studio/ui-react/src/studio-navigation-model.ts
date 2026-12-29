import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import {
  STUDIO_MEDIA_PAGES,
  type GroupingNavigation,
  type MediaNavigation,
} from "./grouping-url-query";
import {
  studioArea,
  studioTypeGroup,
  SYSTEM_TYPE_GROUPS,
  type StudioArea,
} from "./studio-areas";
import {
  MOBILE_GROUPING_PREFIX,
  workspaceBadge,
} from "./studio-navigation-parts";
import {
  STUDIO_APPEARANCE_ID,
  STUDIO_CAPABILITIES_ID,
  STUDIO_MODELS_ID,
  STUDIO_SHARED_WORKSPACE_ID,
} from "../../src/account-workspace";
import { STUDIO_CHAT_WORKSPACE_ID } from "../../src/chat-workspace";

export interface NavigationTypeGroup {
  /** None where the section holds only this list. */
  label?: string | undefined;
  types: EntityTypeInfo[];
  /** Pages listed before the types. */
  workspaces?: StudioWorkspaceInfo[];
  /** Pages listed after them. */
  trailing?: StudioWorkspaceInfo[];
}

/** One of Studio's five fixed sections, as navigation lists it. */
export interface NavigationSection {
  id: StudioArea;
  label: string;
  available: boolean;
  /** What the section's pages ask attention for, together. */
  badge?: number;
}

/** Sections browsed in place: their heading opens the list, not a page. */
export const LEAF_AREAS: readonly StudioArea[] = [
  "library",
  "publish",
  "brain",
];

const PROJECTS_ID = "studio:projects";

/** The page the menu marks: a project's own Tasks or Calendar is in Projects. */
export function menuWorkspace(
  activeWorkspace: string | null,
  query: Readonly<Record<string, unknown>>,
): string | null {
  return activeWorkspace !== null && query["projectScope"] !== undefined
    ? PROJECTS_ID
    : activeWorkspace;
}

export interface NavigationModelInput {
  types: EntityTypeInfo[];
  workspaces?: StudioWorkspaceInfo[] | undefined;
  workspaceBadges?: Record<string, number> | undefined;
  groupings?: GroupingNavigation | undefined;
  active: string | null;
  activeWorkspace?: string | null | undefined;
  media?: MediaNavigation | undefined;
}

/** Everything Studio's navigation shows, as both the sidebar and the phone sheet read it. */
export interface NavigationModel {
  /** The types navigation lists: a contained type lives inside its container. */
  types: EntityTypeInfo[];
  /** The listed type the open route belongs to. */
  active: string | null;
  /** Home's page, and Chat's: each section in its own right. */
  overviewWorkspace: StudioWorkspaceInfo | undefined;
  chatWorkspace: StudioWorkspaceInfo | undefined;
  /** Pages listed under Home, such as Inbox and Tasks. */
  homeWorkspaces: StudioWorkspaceInfo[];
  /** Additional conversation destinations contributed by plugins. */
  chatWorkspaces: StudioWorkspaceInfo[];
  /** All admitted content types, including empty ones. */
  libraryTypes: EntityTypeInfo[];
  mediaPages: typeof STUDIO_MEDIA_PAGES;
  libraryWorkspaces: StudioWorkspaceInfo[];
  publishWorkspaces: StudioWorkspaceInfo[];
  /** The brain's own machinery, and pages plugins place in Brain. */
  brainTypeGroups: NavigationTypeGroup[];
  currentArea: StudioArea | null;
  /** The open grouping, workspace or type, as one navigation key. */
  destination: string | null;
  sections: readonly NavigationSection[];
}

/** The sum of a set of workspaces' badges; none when nothing asks. */
function sectionBadge(
  workspaces: (StudioWorkspaceInfo | undefined)[],
  badges: Record<string, number> | undefined,
): number | undefined {
  const total = workspaces.reduce(
    (sum, workspace) => sum + workspaceBadge(workspace, badges),
    0,
  );
  return total > 0 ? total : undefined;
}

/**
 * Whether a section lists destinations under its heading: always for the
 * sections browsed in place, and for Home and Chat when they hold pages
 * besides their own.
 */
export function sectionHasList(
  model: Pick<NavigationModel, "homeWorkspaces" | "chatWorkspaces">,
  area: StudioArea,
): boolean {
  if (area === "home") return model.homeWorkspaces.length > 0;
  if (area === "chat") return model.chatWorkspaces.length > 0;
  return LEAF_AREAS.includes(area);
}

/** Brain's pages by what a person comes to do, so none is only "the rest". */
const BRAIN_GROUPS = [
  "Identity",
  "Intelligence",
  "Site & dashboard",
  "People & access",
  "Services",
  "Upkeep",
] as const;
type BrainGroup = (typeof BRAIN_GROUPS)[number];

function brainWorkspaceGroup(id: string): BrainGroup {
  switch (id) {
    case STUDIO_MODELS_ID:
    case STUDIO_CAPABILITIES_ID:
      return "Intelligence";
    case STUDIO_APPEARANCE_ID:
      return "Site & dashboard";
    case "admin:administration":
    case "web-chat:guest-chat":
      return "People & access";
    case "public-spend:spending":
    case "studio:capacity":
    case "studio:cleanup":
    case "studio:history":
      return "Upkeep";
    // What the brain is connected to, where a plugin's own page belongs too.
    default:
      return "Services";
  }
}

function brainTypeGroup(id: string): BrainGroup {
  if (id === "profile") return "Identity";
  if (id === "site-info" || id === "siteInfo" || id === "settings")
    return "Site & dashboard";
  // Peer brains, beside the people who may use this one.
  if (id === "agent") return "People & access";
  if (id === "grouping-definitions") return "Intelligence";
  const group = SYSTEM_TYPE_GROUPS.find((item) =>
    item.types.some((type) => type === id),
  );
  return group?.label === "Intelligence" || group?.label === "Identity"
    ? group.label
    : "Upkeep";
}

const CONTENT_ORDER = [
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
const INSIGHT_ORDER = ["topic", "opportunity", "reference"];
/** The page of what the brain learned from its channels, beside its topics. */
const MEMORY_ID = "conversation-memory:memory";

/** Place each type and page once, independently of activity or count. A topic
 * can collect entries and a reference can publish, but both belong in Insights.
 * A page a plugin adds is content of its own, under its own name. */
export function libraryShelves(model: NavigationModel): {
  content: EntityTypeInfo[];
  insights: EntityTypeInfo[];
  collections: EntityTypeInfo[];
  more: EntityTypeInfo[];
  sharedPages: StudioWorkspaceInfo[];
  contentPages: StudioWorkspaceInfo[];
  insightPages: StudioWorkspaceInfo[];
} {
  const content: EntityTypeInfo[] = [];
  const insights: EntityTypeInfo[] = [];
  const collections: EntityTypeInfo[] = [];
  const more: EntityTypeInfo[] = [];
  for (const info of model.libraryTypes) {
    if (INSIGHT_ORDER.includes(info.entityType)) insights.push(info);
    else if (info.collection) collections.push(info);
    else if (
      CONTENT_ORDER.includes(info.entityType) ||
      info.publishRequires !== undefined
    )
      content.push(info);
    else more.push(info);
  }
  const rank = (info: EntityTypeInfo): number => {
    const index = CONTENT_ORDER.indexOf(info.entityType);
    return index < 0 ? CONTENT_ORDER.length : index;
  };
  content.sort((a, b) => rank(a) - rank(b));
  insights.sort(
    (a, b) =>
      INSIGHT_ORDER.indexOf(a.entityType) - INSIGHT_ORDER.indexOf(b.entityType),
  );
  const pages = model.libraryWorkspaces;
  return {
    content,
    insights,
    collections,
    more,
    sharedPages: pages.filter(({ id }) => id === STUDIO_SHARED_WORKSPACE_ID),
    contentPages: pages.filter(
      ({ id }) => id !== STUDIO_SHARED_WORKSPACE_ID && id !== MEMORY_ID,
    ),
    insightPages: pages.filter(({ id }) => id === MEMORY_ID),
  };
}

export function deriveNavigationModel(
  input: NavigationModelInput,
): NavigationModel {
  const types = input.types.filter((info) => info.containedIn === undefined);
  const active =
    input.types.find((info) => info.entityType === input.active)?.containedIn ??
    input.active;
  const workspaces = input.workspaces ?? [];
  const inSection = (section: StudioArea): StudioWorkspaceInfo[] =>
    workspaces.filter((workspace) => studioArea(null, workspace) === section);
  const overviewWorkspace = workspaces.find(
    (workspace) => workspace.id === "studio:overview",
  );
  const chatWorkspace = workspaces.find(
    (workspace) => workspace.id === STUDIO_CHAT_WORKSPACE_ID,
  );
  const chatWorkspaces = inSection("chat").filter(
    (workspace) => workspace !== chatWorkspace,
  );
  const homeWorkspaces = inSection("home").filter(
    (workspace) => workspace !== overviewWorkspace,
  );
  const libraryWorkspaces = inSection("library");
  const publishWorkspaces = inSection("publish");
  const brain = inSection("brain");
  // Chat has a dedicated project browser. Do not offer a second, generic
  // creation form under Brain that asks people to choose a storage ID.
  const system = types.filter(
    (info) =>
      info.classification === "system" &&
      !(chatWorkspace && info.entityType === "project"),
  );
  const mediaPages = STUDIO_MEDIA_PAGES.filter(
    (page) => input.media?.counts[page.key] !== undefined,
  );
  const libraryTypes = types.filter(
    (info) =>
      studioTypeGroup(info) === "Content" &&
      // A page that is the kind's list as well is listed in its place.
      !workspaces.some(
        ({ opens }) => opens?.list && opens.entityType === info.entityType,
      ) &&
      !mediaPages.some((page) => page.entityType === info.entityType),
  );
  const brainTypeGroups = BRAIN_GROUPS.map((label) => {
    const groupTypes = system.filter(
      (type) => brainTypeGroup(type.entityType) === label,
    );
    const workspaces = brain.filter(
      (page) => brainWorkspaceGroup(page.id) === label,
    );
    return {
      label,
      types: groupTypes,
      ...(workspaces.length ? { workspaces } : {}),
    };
  }).filter((group) => group.types.length > 0 || group.workspaces?.length);
  const openWorkspace = workspaces.find(
    (workspace) => workspace.id === input.activeWorkspace,
  );
  const currentArea =
    input.groupings?.active || input.media?.active
      ? "library"
      : openWorkspace
        ? studioArea(null, openWorkspace)
        : studioArea(
            types.find((type) => type.entityType === active) ?? null,
            null,
          );
  const destination = input.media?.active
    ? `page:${input.media.active}`
    : input.groupings?.active
      ? `${MOBILE_GROUPING_PREFIX}${input.groupings.active}`
      : (input.activeWorkspace ?? active);
  const badges = input.workspaceBadges;
  const withBadge = (
    section: NavigationSection,
    badge: number | undefined,
  ): NavigationSection =>
    badge === undefined ? section : { ...section, badge };
  const sections: readonly NavigationSection[] = [
    withBadge(
      {
        id: "home",
        label: "Home",
        available: overviewWorkspace !== undefined || homeWorkspaces.length > 0,
      },
      // Home's own count already takes in what its pages ask for, the
      // Inbox's among them; without it, the pages are counted.
      overviewWorkspace
        ? sectionBadge([overviewWorkspace], badges)
        : sectionBadge(homeWorkspaces, badges),
    ),
    withBadge(
      {
        id: "library",
        label: "Library",
        available:
          libraryTypes.length > 0 ||
          mediaPages.length > 0 ||
          libraryWorkspaces.length > 0 ||
          (input.groupings?.items.length ?? 0) > 0,
      },
      sectionBadge(libraryWorkspaces, badges),
    ),
    withBadge(
      {
        id: "publish",
        label: "Publish",
        available: publishWorkspaces.length > 0,
      },
      sectionBadge(publishWorkspaces, badges),
    ),
    withBadge(
      {
        id: "chat",
        label: "Chat",
        available: chatWorkspace !== undefined || chatWorkspaces.length > 0,
      },
      sectionBadge([chatWorkspace, ...chatWorkspaces], badges),
    ),
    withBadge(
      {
        id: "brain",
        label: "Brain",
        available: brainTypeGroups.length > 0,
      },
      sectionBadge(brain, badges),
    ),
  ];
  return {
    types,
    active,
    overviewWorkspace,
    chatWorkspace,
    homeWorkspaces,
    chatWorkspaces,
    libraryTypes,
    mediaPages,
    libraryWorkspaces,
    publishWorkspaces,
    brainTypeGroups,
    currentArea,
    destination,
    sections,
  };
}
