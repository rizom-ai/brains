import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import type { GroupingNavigation } from "./grouping-url-query";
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
  STUDIO_MODELS_ID,
} from "../../src/account-workspace";
import { STUDIO_CHAT_WORKSPACE_ID } from "../../src/chat-workspace";

export interface NavigationTypeGroup {
  /** None where the section holds only this list. */
  label?: string | undefined;
  types: EntityTypeInfo[];
  workspaces?: StudioWorkspaceInfo[];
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

export interface NavigationModelInput {
  types: EntityTypeInfo[];
  workspaces?: StudioWorkspaceInfo[] | undefined;
  workspaceBadges?: Record<string, number> | undefined;
  groupings?: GroupingNavigation | undefined;
  active: string | null;
  activeWorkspace?: string | null | undefined;
  /** Types this person opened, most recent first, as this browser recalls. */
  recentTypes?: readonly string[] | undefined;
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
  /** Pages listed under Home, such as Inbox and Board. */
  homeWorkspaces: StudioWorkspaceInfo[];
  /** Additional conversation destinations contributed by plugins. */
  chatWorkspaces: StudioWorkspaceInfo[];
  /** The content types in use, collections among them, most recently opened first. */
  libraryTypes: EntityTypeInfo[];
  /** Library types with no entries yet, still available under their shelf. */
  emptyLibraryTypes: EntityTypeInfo[];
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

const BRAIN_GROUPS = [
  "Identity",
  "Intelligence",
  "Appearance",
  "Access & visitors",
  "Operations",
] as const;
type BrainGroup = (typeof BRAIN_GROUPS)[number];

function brainWorkspaceGroup(id: string): BrainGroup {
  switch (id) {
    case STUDIO_MODELS_ID:
      return "Intelligence";
    case STUDIO_APPEARANCE_ID:
      return "Appearance";
    case "admin:administration":
    case "web-chat:guest-chat":
      return "Access & visitors";
    default:
      return "Operations";
  }
}

function brainTypeGroup(id: string): BrainGroup {
  if (id === "profile") return "Identity";
  if (id === "site-info" || id === "siteInfo" || id === "settings")
    return "Appearance";
  const group = SYSTEM_TYPE_GROUPS.find((item) =>
    item.types.some((type) => type === id),
  );
  return group?.label === "Intelligence" || group?.label === "Identity"
    ? group.label
    : "Operations";
}

/** One destination per type. Keep the most recently used entries at hand and
 * put the rest behind a disclosure, never behind a second navigation. */
export function libraryShelves(model: NavigationModel): {
  quick: EntityTypeInfo[];
  collections: EntityTypeInfo[];
  more: EntityTypeInfo[];
} {
  const types = [...model.libraryTypes, ...model.emptyLibraryTypes];
  const entries = model.libraryTypes.filter((info) => !info.collection);
  const quick = entries.slice(0, model.libraryWorkspaces.length ? 2 : 3);
  return {
    quick,
    collections: types.filter((info) => info.collection),
    more: types.filter((info) => !info.collection && !quick.includes(info)),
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
  const system = types.filter((info) => info.classification === "system");
  // Library lists the types in use, most recently opened first; a type with
  // no entries waits under More types or Collections unless it is open.
  const recent = input.recentTypes ?? [];
  const recency = (info: EntityTypeInfo): number => {
    const at = recent.indexOf(info.entityType);
    return at < 0 ? recent.length : at;
  };
  const inUse = (info: EntityTypeInfo): boolean =>
    info.count > 0 || info.isSingleton || info.entityType === active;
  // Rank once, before splitting into shelves for both navigation layouts.
  const contentTypes = types.filter(
    (info) => studioTypeGroup(info) === "Content",
  );
  const libraryTypes = contentTypes
    .filter(inUse)
    .map((info, index) => ({ info, index }))
    .sort((a, b) => recency(a.info) - recency(b.info) || a.index - b.index)
    .map(({ info }) => info);
  const emptyLibraryTypes = contentTypes.filter((info) => !inUse(info));
  const brainTypeGroups = BRAIN_GROUPS.map((label) => {
    const groupTypes = system.filter(
      (type) => brainTypeGroup(type.entityType) === label,
    );
    const workspaces = brain
      .filter((page) => brainWorkspaceGroup(page.id) === label)
      .map((page) =>
        // Distinguish Dashboard appearance from the website's own settings.
        page.id === STUDIO_APPEARANCE_ID && groupTypes.length
          ? { ...page, label: "Dashboard appearance" }
          : page,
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
  const currentArea = input.groupings?.active
    ? "library"
    : openWorkspace
      ? studioArea(null, openWorkspace)
      : studioArea(
          types.find((type) => type.entityType === active) ?? null,
          null,
        );
  const destination = input.groupings?.active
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
          emptyLibraryTypes.length > 0 ||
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
    emptyLibraryTypes,
    libraryWorkspaces,
    publishWorkspaces,
    brainTypeGroups,
    currentArea,
    destination,
    sections,
  };
}
