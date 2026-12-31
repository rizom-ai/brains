/** @jsxImportSource react */
import type { ReactElement } from "react";
import { SITE_ENTITY_TYPES, systemTypePresentation } from "./studio-areas";
import { DesktopNavigation } from "./studio-desktop-navigation";
import {
  deriveNavigationModel,
  type NavigationProps,
} from "./studio-navigation-model";
import { useNavigationTree } from "./use-navigation-tree";

export type StudioEditorPresentation = "form" | "document" | "split";

export function studioEditorPresentation(
  entityType: string,
  hasBody: boolean,
): StudioEditorPresentation {
  if (!hasBody || SITE_ENTITY_TYPES.has(entityType)) return "form";
  return systemTypePresentation(entityType) ?? "split";
}

/** Studio's sidebar. The phone's drawer, in the header, draws the same tree. */
export function StudioSidebar(
  props: NavigationProps & {
    toggleHost?: HTMLSpanElement | null;
    /** An entry is open: the sidebar folds unless a section is browsed. */
    focus?: boolean;
  },
): ReactElement {
  const model = deriveNavigationModel(props);
  const tree = useNavigationTree({
    currentArea: model.place?.section.id ?? null,
    current: model.current,
  });
  return (
    <DesktopNavigation
      model={model}
      tree={tree}
      navigation={props}
      toggleHost={props.toggleHost}
      focus={props.focus}
    />
  );
}
