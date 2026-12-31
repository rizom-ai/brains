/** @jsxImportSource react */
import {
  Dialog,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import { useRef, useState, type ReactElement } from "react";
import { drawerStyles as s } from "./studio-navigation-drawer.styles";
import {
  sectionAttention,
  type NavigationModel,
  type NavigationProps,
} from "./studio-navigation-model";
import { usePickerBack } from "./studio-picker-back";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { StudioSectionList } from "./studio-section-list";
import type { NavigationTree } from "./use-navigation-tree";

/** The menu on a phone or a tablet: the sidebar's own tree, in a drawer. */
export function StudioNavigationDrawer(props: {
  model: NavigationModel;
  tree: NavigationTree;
  navigation: NavigationProps;
  brandName: string;
}): ReactElement {
  const { model, tree, navigation } = props;
  const [open, setOpen] = useState(false);
  const [lastPage, setLastPage] = useState(model.current);
  const content = useRef<HTMLDivElement | null>(null);
  // Back and Forward change the page under the drawer: it goes with it.
  if (model.current !== lastPage) {
    setLastPage(model.current);
    setOpen(false);
  }
  const close = (): void => {
    setOpen(false);
    tree.endBrowsing();
  };
  usePickerBack(open, close);
  // The page you are on says itself what it needs.
  const attention = model.sections
    .filter(({ id }) => id !== model.place?.section.id)
    .reduce(
      (sum, section) =>
        sum + sectionAttention(section, navigation.workspaceBadges),
      0,
    );
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
    >
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          {...stylex.props(s.trigger)}
          data-studio-menu=""
          aria-label={
            attention > 0 ? `Menu, ${attention} waiting elsewhere` : "Menu"
          }
        >
          <StudioPhoneIcon name="menu" />
          {attention > 0 && (
            <span {...stylex.props(s.dot)} aria-hidden="true" />
          )}
        </button>
      </DialogPrimitive.Trigger>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={content}
          {...stylex.props(s.drawer)}
          data-studio-drawer=""
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            const here = content.current?.querySelector<HTMLElement>(
              '[aria-current="page"]',
            );
            if (!here) return;
            event.preventDefault();
            here.focus();
          }}
        >
          <header {...stylex.props(s.head)}>
            <VisuallyHidden.Root asChild>
              <DialogTitle>Menu</DialogTitle>
            </VisuallyHidden.Root>
            <span {...stylex.props(s.brand)} aria-hidden="true">
              {props.brandName}
            </span>
            <DialogPrimitive.Close
              {...stylex.props(s.close)}
              aria-label="Close menu"
            >
              ×
            </DialogPrimitive.Close>
          </header>
          <nav {...stylex.props(s.list)} aria-label="Studio navigation">
            <StudioSectionList
              model={model}
              tree={tree}
              navigation={navigation}
              touch
              onPicked={close}
            />
          </nav>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
