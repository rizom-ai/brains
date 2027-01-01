import {
  navigationPageHref,
  navigationPlace,
  navigationTree,
  sectionPages,
  type NavigationItem,
  type NavigationPage,
  type NavigationPlace,
  type NavigationSection,
} from "../../src/navigation-tree";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import type { GroupingNavigation, MediaNavigation } from "./grouping-url-query";
import type { SelectWorkspace } from "./use-studio-navigation-actions";

const PROJECTS_ID = "studio:projects";
const HOME_KEY = "workspace:studio:overview";

/** The page the menu marks: a project's own Tasks or Calendar is in Projects. */
export function menuWorkspace(
  activeWorkspace: string | null,
  query: Readonly<Record<string, unknown>>,
): string | null {
  return activeWorkspace !== null && query["projectScope"] !== undefined
    ? PROJECTS_ID
    : activeWorkspace;
}

/** Where a person is and what they may open: every menu takes this. */
export interface NavigationProps {
  types: EntityTypeInfo[];
  workspaces?: StudioWorkspaceInfo[] | undefined;
  workspaceBadges?: Record<string, number> | undefined;
  groupings?: GroupingNavigation | undefined;
  media?: MediaNavigation | undefined;
  /** The open entity type. */
  active: string | null;
  activeWorkspace?: string | null | undefined;
  onSelect: (entityType: string) => void;
  onSelectWorkspace?: SelectWorkspace | undefined;
}

export interface NavigationModel {
  sections: readonly NavigationSection[];
  /** Where the open page is; none for a page no menu lists. */
  place: NavigationPlace | null;
  /** The open page's key; a change of it is a change of page. */
  current: string | null;
}

export function deriveNavigationModel(
  props: Pick<
    NavigationProps,
    | "types"
    | "workspaces"
    | "groupings"
    | "media"
    | "active"
    | "activeWorkspace"
  >,
): NavigationModel {
  const sections = navigationTree({
    types: props.types,
    workspaces: props.workspaces ?? [],
    groupings: props.groupings?.items ?? [],
    mediaCounts: props.media?.counts ?? {},
  });
  // What lies inside another entry is in that entry's list.
  const type =
    props.types.find((info) => info.entityType === props.active)?.containedIn ??
    props.active;
  const current = props.media?.active
    ? `media:${props.media.active}`
    : props.groupings?.active
      ? `grouping:${props.groupings.active}`
      : props.activeWorkspace
        ? `workspace:${props.activeWorkspace}`
        : type
          ? `type:${type}`
          : null;
  return { sections, place: navigationPlace(sections, current), current };
}

type Badges = Readonly<Record<string, number>> | undefined;

function pagesAttention(
  pages: readonly NavigationPage[],
  badges: Badges,
): number {
  return pages.reduce(
    (sum, { kind, id }) =>
      sum + (kind === "workspace" ? (badges?.[id] ?? 0) : 0),
    0,
  );
}

/** What a line of the menu asks for: its page, its tabs and its settings. */
export function itemAttention(item: NavigationItem, badges: Badges): number {
  return pagesAttention(
    [...(item.parts.length > 0 ? item.parts : [item]), ...item.menu],
    badges,
  );
}

/**
 * The pages of a section that ask for something. Home's own count repeats what
 * the pages under it ask for, so Home is one only where none of them is.
 */
function waitingPages(
  section: NavigationSection,
  badges: Badges,
): NavigationPage[] {
  const waiting = sectionPages(section).filter(
    (page) => pagesAttention([page], badges) > 0,
  );
  const underHome = waiting.filter(({ key }) => key !== HOME_KEY);
  return underHome.length > 0 ? underHome : waiting;
}

/** What a section asks for: the sum of what its pages do. */
export function sectionAttention(
  section: NavigationSection,
  badges: Badges,
): number {
  return pagesAttention(waitingPages(section, badges), badges);
}

export interface WaitingPage {
  page: NavigationPage;
  section: NavigationSection;
  count: number;
}

/** Every page that asks for something, but for the open one, in menu order. */
export function waitingElsewhere(
  { sections, current }: Pick<NavigationModel, "sections" | "current">,
  badges: Badges,
): WaitingPage[] {
  return sections.flatMap((section) =>
    waitingPages(section, badges)
      .filter(({ key }) => key !== current)
      .map((page) => ({
        page,
        section,
        count: pagesAttention([page], badges),
      })),
  );
}

/** Open a page in place, as the router does for its kind. */
export function openNavigationPage(
  { kind, id }: Pick<NavigationPage, "kind" | "id">,
  props: Pick<
    NavigationProps,
    "groupings" | "media" | "onSelect" | "onSelectWorkspace"
  >,
): void {
  switch (kind) {
    case "workspace":
      props.onSelectWorkspace?.(id);
      return;
    case "type":
      props.onSelect(id);
      return;
    case "grouping":
      props.groupings?.onSelect(id);
      return;
    case "media":
      props.media?.onSelect(id === "images" ? "images" : "documents");
  }
}

export { navigationPageHref };
