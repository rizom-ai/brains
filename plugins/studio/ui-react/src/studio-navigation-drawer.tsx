/** @jsxImportSource react */
import {
  Dialog,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import { useId, useRef, useState, type ReactElement } from "react";
import { navigationPageHref } from "../../src/navigation-tree";
import { isPlainLinkClick } from "./link-click";
import { drawerStyles as s } from "./studio-navigation-drawer.styles";
import {
  openNavigationPage,
  sectionAttention,
  waitingElsewhere,
  type NavigationModel,
  type NavigationProps,
} from "./studio-navigation-model";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { usePickerBack } from "./studio-picker-back";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { getStudioRouterBasePath } from "./studio-router";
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
            <WaitingList
              model={model}
              navigation={navigation}
              onPicked={close}
            />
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

/** What waits on other pages, each opened from here, above the sections. */
function WaitingList(props: {
  model: NavigationModel;
  navigation: NavigationProps;
  onPicked: () => void;
}): ReactElement | null {
  const { model, navigation } = props;
  const headingId = useId();
  const waiting = waitingElsewhere(model, navigation.workspaceBadges);
  if (waiting.length === 0) return null;
  return (
    <section
      {...stylex.props(s.waiting)}
      aria-labelledby={headingId}
      data-studio-waiting=""
    >
      <h3 id={headingId} {...stylex.props(s.waitingHead)}>
        Waiting for you
      </h3>
      <ul className={navClass("", nav.list)}>
        {waiting.map(({ page, section, count }) => {
          // Home names both the page and its section.
          const place =
            section.label === page.label ? undefined : section.label;
          const needs = `${count} ${count === 1 ? "needs" : "need"} you`;
          return (
            <li key={page.key}>
              <a
                href={navigationPageHref(getStudioRouterBasePath(), page)}
                className={navClass("", nav.leafLink, nav.leafTouch)}
                aria-label={[page.label, place, needs]
                  .filter((part) => part !== undefined)
                  .join(", ")}
                onClick={(event) => {
                  if (!isPlainLinkClick(event)) return;
                  event.preventDefault();
                  openNavigationPage(page, navigation);
                  props.onPicked();
                }}
              >
                <span className={navClass("", nav.leafText)}>{page.label}</span>
                {place && (
                  <span {...stylex.props(s.waitingSection)}>{place}</span>
                )}
                <span
                  className={navClass(
                    "",
                    nav.count,
                    nav.countTouch,
                    nav.countAttention,
                  )}
                >
                  {count}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
