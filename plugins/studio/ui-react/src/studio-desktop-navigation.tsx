/** @jsxImportSource react */
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import {
  studioCollectionPath,
  studioGroupingPath,
} from "../../src/studio-paths";
import { isPlainLinkClick } from "./link-click";
import { DestinationGroup } from "./studio-destination-group";
import { getStudioRouterBasePath, studioWorkspaceHref } from "./studio-router";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import type { GroupingNavigation, MediaNavigation } from "./grouping-url-query";
import type { StudioArea } from "./studio-areas";
import {
  sectionHasList,
  libraryShelves,
  type NavigationModel,
  type NavigationTypeGroup,
} from "./studio-navigation-model";
import { navigationTypeLabel } from "./studio-navigation-parts";
import {
  setStudioNavigationCollapsed,
  useStudioNavigationCollapsed,
} from "./studio-navigation-state";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { typographyStyles } from "./studio-typography.styles";
import type { NavigationTree } from "./use-navigation-tree";

const areaMarks: Record<StudioArea, string> = {
  home: "M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6",
  library:
    "M12 5v16 M12 5C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 1z",
  publish: "M12 3v12 M7 8l5-5 5 5 M4 15v5h16v-5",
  chat: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 3-2z",
  brain:
    "M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1z M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1",
};

/** An area's icon, which stands in for its index while the rail is collapsed. */
export function StudioAreaMark({ area }: { area: StudioArea }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={areaMarks[area]} />
    </svg>
  );
}

/** One destination in the leaf panel: a type, a workspace or a grouping. */
function LeafLink(props: {
  label: string;
  active: boolean;
  /** Where the destination lives, so it opens in a new tab like any link. */
  href: string;
  onSelect: () => void;
  count?: number | undefined;
  /** The count asks for attention rather than totalling entries. */
  attention?: boolean;
  /** A group's only page, standing where the group would. */
  lone?: boolean;
}): ReactElement {
  return (
    <li>
      <a
        href={props.href}
        className={navClass(
          props.active ? "studio-leaf-link active" : "studio-leaf-link",
          nav.leafLink,
          props.lone && nav.leafLone,
          props.active && nav.leafActive,
        )}
        data-lone-page={props.lone ? "" : undefined}
        aria-current={props.active ? "page" : undefined}
        onClick={(event) => {
          if (!isPlainLinkClick(event)) return;
          event.preventDefault();
          props.onSelect();
        }}
      >
        <span className={navClass("", nav.leafText)}>{props.label}</span>
        {props.count !== undefined && (
          <span
            className={navClass(
              props.attention ? "count count--attention" : "count",
              nav.count,
              props.active && nav.countActive,
            )}
          >
            {props.count}
          </span>
        )}
      </a>
    </li>
  );
}

function LeafGroup(props: {
  /** None where the section holds only this list. */
  label?: string | undefined;
  lone?: boolean;
  children: ReactElement[];
}): ReactElement {
  return (
    <section
      className={navClass("studio-leaf-group", !props.lone && nav.leafGroup)}
    >
      {props.label ? (
        <div
          className={navClass(
            "studio-leaf-label",
            nav.leafLabel,
            typographyStyles.eyebrow,
          )}
        >
          {props.label}
        </div>
      ) : null}
      <ul className={navClass("", nav.list)}>{props.children}</ul>
    </section>
  );
}

/**
 * Studio's sidebar: its five sections, and under the one you are in (or
 * browsing) the destinations it holds. It shares its browsing state with the
 * phone sheet through the navigation tree.
 */
export function DesktopNavigation(props: {
  model: NavigationModel;
  tree: NavigationTree;
  active: string | null;
  onSelect: (entityType: string) => void;
  groupings?: GroupingNavigation | undefined;
  media?: MediaNavigation | undefined;
  activeWorkspace?: string | null | undefined;
  workspaceBadges?: Record<string, number> | undefined;
  onSelectWorkspace?: ((workspaceId: string) => void) | undefined;
  toggleHost?: HTMLSpanElement | null | undefined;
  /** An entry is open: fold to the icons unless a section is being browsed. */
  focus?: boolean | undefined;
}): ReactElement {
  const preferred = useStudioNavigationCollapsed();
  // Focus is presentation only: the stored preference is left as it is.
  const focused = props.focus === true && !props.tree.browsing;
  const collapsed = preferred || focused;
  const model = props.model;
  const { sections } = model;
  const { activeArea, leafOpen, leafId, selectArea, endBrowsing } = props.tree;
  // With an entry open the fold control starts and ends a browse; elsewhere
  // it is the stored preference.
  const toggleFold = (): void => {
    if (props.focus === true && !preferred) {
      if (props.tree.browsing) endBrowsing();
      else if (props.tree.currentArea) selectArea(props.tree.currentArea);
      return;
    }
    setStudioNavigationCollapsed(!collapsed);
  };
  const basePath = getStudioRouterBasePath();

  const shelves = libraryShelves(model);
  const typeGroup = (
    group: NavigationTypeGroup,
    includeGroupings = false,
  ): ReactElement | null => {
    const groupings = includeGroupings ? (props.groupings?.items ?? []) : [];
    const leading = group.workspaces ?? [];
    const trailing = group.trailing ?? [];
    const workspaces = [...leading, ...trailing];
    const lone =
      activeArea === "brain" &&
      model.brainTypeGroups.length > 1 &&
      workspaces.length + group.types.length === 1;
    const links = [
      ...leading.map((page) => workspaceLink(page, lone)),
      ...group.types.map((info: EntityTypeInfo) => (
        <LeafLink
          key={info.entityType}
          label={navigationTypeLabel(info)}
          active={info.entityType === props.active}
          href={studioCollectionPath(basePath, info.entityType)}
          onSelect={() => props.onSelect(info.entityType)}
          count={info.isSingleton ? undefined : info.count}
          lone={lone}
        />
      )),
      ...trailing.map((page) => workspaceLink(page, lone)),
      ...groupings.map((grouping) => (
        <LeafLink
          key={`group:${grouping.key}`}
          label={grouping.label}
          active={grouping.key === props.groupings?.active}
          href={studioGroupingPath(basePath, grouping.key)}
          onSelect={() => props.groupings?.onSelect(grouping.key)}
        />
      )),
    ];
    if (!links.length) return null;
    if (
      !group.label ||
      group.label === "Your content" ||
      (links.length === 1 && group.label !== "More types") ||
      (activeArea === "brain" && model.brainTypeGroups.length === 1)
    )
      return (
        <LeafGroup
          key={group.label}
          label={activeArea === "library" ? group.label : undefined}
          lone={lone}
        >
          {links}
        </LeafGroup>
      );
    const current =
      workspaces.some((page) => page.id === props.activeWorkspace) ||
      group.types.some((item) => item.entityType === props.active) ||
      groupings.some((item) => item.key === props.groupings?.active);
    return (
      <DestinationGroup
        key={group.label}
        name={leafId}
        label={group.label}
        current={current}
        attention={workspaces.reduce(
          (sum, page) => sum + (props.workspaceBadges?.[page.id] ?? 0),
          0,
        )}
      >
        <ul className={navClass("", nav.list)}>{links}</ul>
      </DestinationGroup>
    );
  };
  const workspaceLink = (
    workspace: StudioWorkspaceInfo,
    lone = false,
  ): ReactElement => {
    const badge = props.workspaceBadges?.[workspace.id] ?? 0;
    return (
      <LeafLink
        key={workspace.id}
        label={workspace.label}
        active={workspace.id === props.activeWorkspace}
        href={studioWorkspaceHref(basePath, workspace.id)}
        onSelect={() => props.onSelectWorkspace?.(workspace.id)}
        count={badge > 0 ? badge : undefined}
        attention
        lone={lone}
      />
    );
  };
  const workspaceGroup = (
    label: string | undefined,
    workspaces: StudioWorkspaceInfo[],
  ): ReactElement | null =>
    workspaces.length > 0 ? (
      <LeafGroup key={label ?? "pages"} label={label}>
        {workspaces.map((workspace) => workspaceLink(workspace))}
      </LeafGroup>
    ) : null;

  /** What a section holds, listed under its heading. */
  const sectionList = (area: StudioArea): ReactElement | null => {
    switch (area) {
      case "home":
        return workspaceGroup(undefined, model.homeWorkspaces);
      case "library":
        return (
          <>
            {typeGroup({
              label: "Your content",
              types: shelves.content,
              workspaces: shelves.sharedPages,
              trailing: shelves.contentPages,
            })}
            {model.mediaPages.length > 0 ? (
              <LeafGroup label="Media">
                {model.mediaPages.map((page) => (
                  <LeafLink
                    key={page.key}
                    label={page.label}
                    count={props.media?.counts[page.key]}
                    active={props.media?.active === page.key}
                    href={page.path(basePath)}
                    onSelect={() => props.media?.onSelect(page.key)}
                  />
                ))}
              </LeafGroup>
            ) : null}
            {typeGroup({
              label: "Insights",
              types: shelves.insights,
              trailing: shelves.insightPages,
            })}
            {typeGroup(
              { label: "Collections", types: shelves.collections },
              true,
            )}
            {typeGroup({ label: "More types", types: shelves.more })}
          </>
        );
      case "publish":
        return workspaceGroup(undefined, model.publishWorkspaces);
      case "brain":
        return <>{model.brainTypeGroups.map((group) => typeGroup(group))}</>;
      case "chat":
        return workspaceGroup(undefined, model.chatWorkspaces);
    }
  };

  // The header gives the control a place, but the rail owns its browse state.
  const toggleLabel = collapsed ? "Expand navigation" : "Collapse navigation";
  const toggle = (
    <button
      type="button"
      className={navClass("studio-navigation-collapse", nav.collapseButton)}
      aria-label={toggleLabel}
      title={toggleLabel}
      aria-expanded={!collapsed}
      aria-controls={leafOpen && !collapsed ? leafId : undefined}
      onClick={toggleFold}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="1.75" y="3" width="16.5" height="14" rx="2.5" />
        <path d="M7.5 3v14" />
        <path
          d={collapsed ? "m12 7.5 2.5 2.5-2.5 2.5" : "m14 7.5-2.5 2.5 2.5 2.5"}
        />
      </svg>
    </button>
  );
  return (
    <nav
      className={navClass(
        "types studio-navigation",
        nav.navigation,
        collapsed && nav.navigationCollapsed,
      )}
      data-leaf-open={leafOpen}
      data-collapsed={collapsed}
      aria-label="Studio navigation"
    >
      {props.toggleHost ? createPortal(toggle, props.toggleHost) : toggle}
      <div className={navClass("studio-leaf-scroll", nav.leafScroll)}>
        {sections
          .filter((section) => section.available)
          .map((section) => {
            // Open to look at, versus where you are: browsing another
            // section moves its list, never the current-page mark.
            const current = section.id === activeArea;
            const here = section.id === props.tree.currentArea;
            const listed = current && leafOpen && !collapsed;
            const expandable = sectionHasList(model, section.id);
            // From a secondary page the heading still leads back to the
            // section's own page, which isn't repeated in the list below.
            const primary =
              section.id === "home"
                ? model.overviewWorkspace
                : section.id === "chat"
                  ? model.chatWorkspace
                  : undefined;
            return (
              <section
                key={section.id}
                aria-label={section.label}
                className={navClass("studio-area", nav.section)}
              >
                <button
                  className={navClass(
                    here ? "studio-area-link active" : "studio-area-link",
                    nav.areaLink,
                    listed && nav.areaOpen,
                    here && nav.areaActive,
                    collapsed && nav.collapsedLink,
                  )}
                  type="button"
                  aria-label={section.label}
                  title={collapsed ? section.label : undefined}
                  aria-pressed={current}
                  aria-current={here ? "page" : undefined}
                  aria-description={
                    (section.badge ?? 0) > 0
                      ? `${section.badge} need attention`
                      : undefined
                  }
                  aria-controls={listed ? leafId : undefined}
                  aria-expanded={expandable ? listed : undefined}
                  onClick={() => {
                    if (
                      listed &&
                      (!primary || primary.id === props.activeWorkspace)
                    )
                      props.tree.closeArea();
                    else selectArea(section.id);
                  }}
                >
                  <b
                    className={navClass(
                      "",
                      nav.ordinal,
                      here && nav.ordinalActive,
                    )}
                  >
                    <StudioAreaMark area={section.id} />
                  </b>
                  <span
                    data-area-label={section.label}
                    className={navClass(
                      "",
                      nav.areaLabel,
                      collapsed && nav.collapsedLabel,
                    )}
                  >
                    {section.label}
                    {(section.badge ?? 0) > 0 ? (
                      <small className={navClass("", nav.count)}>
                        {section.badge}
                      </small>
                    ) : null}
                  </span>
                  {expandable && !collapsed && (
                    <svg
                      className={navClass(
                        "",
                        nav.disclosure,
                        listed && nav.disclosureOpen,
                      )}
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      focusable="false"
                      data-studio-navigation-disclosure=""
                    >
                      <path d="m6 4 4 4-4 4" />
                    </svg>
                  )}
                  {collapsed && (section.badge ?? 0) > 0 && (
                    <span
                      className={navClass("", nav.attentionDot)}
                      aria-hidden="true"
                    />
                  )}
                </button>
                {listed ? (
                  <div
                    id={leafId}
                    className={navClass("studio-leaf-rail", nav.leaf)}
                    aria-label={`${section.label} destinations`}
                    role="group"
                  >
                    {sectionList(section.id)}
                  </div>
                ) : null}
              </section>
            );
          })}
      </div>
    </nav>
  );
}
