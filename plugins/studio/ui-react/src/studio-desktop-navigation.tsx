/** @jsxImportSource react */
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import type {
  NavigationModel,
  NavigationProps,
} from "./studio-navigation-model";
import {
  setStudioNavigationCollapsed,
  useStudioNavigationCollapsed,
} from "./studio-navigation-state";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { StudioSectionList } from "./studio-section-list";
import type { NavigationTree } from "./use-navigation-tree";

/** Studio's sidebar, which folds to its icons. */
export function DesktopNavigation(props: {
  model: NavigationModel;
  tree: NavigationTree;
  navigation: NavigationProps;
  toggleHost?: HTMLSpanElement | null | undefined;
  /** An entry is open: fold to the icons unless a section is being browsed. */
  focus?: boolean | undefined;
}): ReactElement {
  const { model, tree } = props;
  const preferred = useStudioNavigationCollapsed();
  // Focus is presentation only: the stored preference is left as it is.
  const collapsed = preferred || (props.focus === true && !tree.browsing);
  // With an entry open the fold control starts and ends a browse; elsewhere
  // it is the stored preference.
  const toggleFold = (): void => {
    if (props.focus === true && !preferred) {
      if (tree.browsing) tree.endBrowsing();
      else if (model.place) tree.showArea(model.place.section.id);
      return;
    }
    setStudioNavigationCollapsed(!collapsed);
  };
  // The header gives the control a place, but the rail owns its state.
  const toggleLabel = collapsed ? "Expand navigation" : "Collapse navigation";
  const toggle = (
    <button
      type="button"
      className={navClass("studio-navigation-collapse", nav.collapseButton)}
      aria-label={toggleLabel}
      title={toggleLabel}
      aria-expanded={!collapsed}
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
      data-collapsed={collapsed}
      aria-label="Studio navigation"
    >
      {props.toggleHost ? createPortal(toggle, props.toggleHost) : toggle}
      <StudioSectionList
        model={model}
        tree={tree}
        navigation={props.navigation}
        collapsed={collapsed}
      />
    </nav>
  );
}
